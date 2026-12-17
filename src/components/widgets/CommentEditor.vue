<template>
  <div ref="rootRef" class="comment-editor" :class="{ disabled }">
    <editor-content :editor="editor" />
    <!-- The classes of vue-at: the list looks like the one of the source. -->
    <div
      class="atwho-panel"
      :style="{ left: `${suggestion.left}px`, top: `${suggestion.top}px` }"
      @mousedown.prevent
      v-if="suggestion.items.length"
    >
      <div class="atwho-inner">
        <div class="atwho-view">
          <ul class="atwho-ul">
            <li
              :key="index"
              class="atwho-li"
              :class="{ 'atwho-cur': index === suggestion.index }"
              @click="selectSuggestion(index)"
              @mouseenter="suggestion.index = index"
              v-for="(item, index) in suggestion.items"
            >
              <slot name="item" :item="item" />
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------

import { Extension, Node } from '@tiptap/core'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import { PluginKey } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import Suggestion from '@tiptap/suggestion'
import { EditorContent, VueNodeViewRenderer, useEditor } from '@tiptap/vue-3'
import { computed, reactive, ref, watch } from 'vue'

import { escapeMarkdownText } from '@/lib/formatting'
import { isSendShortcut } from '@/lib/keyboard'
import { isWindowsPath } from '@/lib/paste'
import { renderMarkdown } from '@/lib/render'

import CommentMentionChip from '@/components/widgets/CommentMentionChip.vue'

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  autofocus: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  // Same arguments as the filter-match of vue-at: name, query, char, item.
  filterMatch: { type: Function, default: () => true },
  members: { type: Array, default: () => [] },
  mentionText: {
    type: Function,
    default: (item, char) => `${char}${item.full_name}`
  },
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  readonly: { type: Boolean, default: false }
})

const emit = defineEmits(['submit', 'unsupported', 'update:model-value'])

// State
// --------------------------------------------------------------------------

const FORMAT_COMMANDS = {
  bold: 'toggleBold',
  bulleted_list: 'toggleBulletList',
  code: 'toggleCode',
  italic: 'toggleItalic',
  ordered_list: 'toggleOrderedList',
  quote: 'toggleBlockquote',
  strikethrough: 'toggleStrike'
}

const rootRef = ref(null)
const suggestion = reactive({
  command: null,
  index: 0,
  items: [],
  left: 0,
  top: 0
})

// The Markdown of the content, to tell a value set from outside from the one
// the editor gave.
let markdown = props.modelValue

// Computed
// --------------------------------------------------------------------------

const isEditable = computed(() => !props.disabled && !props.readonly)

// Functions
// --------------------------------------------------------------------------

const hideSuggestion = () => {
  suggestion.items = []
}

const showSuggestion = ({ clientRect, command, items }) => {
  const caret = clientRect?.()
  const root = rootRef.value?.getBoundingClientRect()
  Object.assign(suggestion, {
    command,
    index: 0,
    items,
    left: caret && root ? caret.left - root.left : 0,
    top: caret && root ? caret.bottom - root.top : 0
  })
}

const selectSuggestion = index => {
  suggestion.command?.(suggestion.items[index])
}

const onSuggestionKeyDown = ({ event }) => {
  const count = suggestion.items.length
  if (!count) return false
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const step = event.key === 'ArrowDown' ? 1 : count - 1
    suggestion.index = (suggestion.index + step) % count
  } else if (event.key === 'Enter' || event.key === 'Tab') {
    selectSuggestion(suggestion.index)
  } else if (event.key === 'Escape') {
    hideSuggestion()
  } else {
    return false
  }
  return true
}

// A mention shows as a chip and goes in the Markdown as plain text: Zou and
// the comment list find it in that text. A draft reloads it as text.
const MentionChip = Node.create({
  name: 'mentionChip',
  atom: true,
  group: 'inline',
  inline: true,
  selectable: false,
  addAttributes() {
    return {
      color: { default: null },
      isTaskType: { default: false },
      label: { default: '' },
      person: { default: null }
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-mention]' }]
  },
  renderHTML({ node }) {
    const { color, label } = node.attrs
    const style = color ? `--chip-color: ${color}` : null
    return ['span', { class: 'mention-chip', 'data-mention': '', style }, label]
  },
  addNodeView() {
    return VueNodeViewRenderer(CommentMentionChip)
  },
  renderMarkdown: node => escapeMarkdownText(node.attrs.label),
  renderText: ({ node }) => node.attrs.label
})

const isPerson = item => !item.isDepartment && !item.isTaskType && !item.isTime

const buildSuggestion = (editor, char) =>
  Suggestion({
    allowSpaces: true,
    char,
    editor,
    pluginKey: new PluginKey(`mention${char}`),
    items: ({ query }) =>
      props.members.filter(item =>
        props.filterMatch(item.full_name, query, char, item)
      ),
    command: ({ editor, props: item, range }) => {
      editor
        .chain()
        .focus()
        .insertContentAt(range, [
          {
            type: MentionChip.name,
            attrs: {
              color: item.color ?? null,
              isTaskType: Boolean(item.isTaskType),
              label: props.mentionText(item, char),
              person: isPerson(item) ? item : null
            }
          },
          { type: 'text', text: ' ' }
        ])
        .run()
    },
    render: () => ({
      onExit: hideSuggestion,
      onKeyDown: onSuggestionKeyDown,
      onStart: showSuggestion,
      onUpdate: showSuggestion
    })
  })

const Mentions = Extension.create({
  name: 'commentMentions',
  addProseMirrorPlugins() {
    return ['@', '#'].map(char => buildSuggestion(this.editor, char))
  }
})

// shortcut: replaces a method of @tiptap/markdown, whose escaping encodes
// & and < and every underscore, check it at each upgrade (the spec does).
const useLightEscaping = manager => {
  manager.encodeTextForMarkdown = (text, node, parent) => {
    const isCode =
      manager.codeTypes.has(parent?.type) ||
      (node.marks || []).some(mark => manager.codeTypes.has(mark.type ?? mark))
    return isCode ? text : escapeMarkdownText(text)
  }
}

const isSameRendering = (a, b) =>
  renderMarkdown(a).replace(/\s/g, '') === renderMarkdown(b).replace(/\s/g, '')

// A text the editor would change, like a table it has no node for, stays
// out of it: the parent shows it in the source.
// null for a text the editor cannot show. An empty text gives no node, and a
// document without one selects all: no mark applies to that selection.
const parseMarkdown = (manager, value = '') => {
  const content = manager.parse(value)
  if (!isSameRendering(value, manager.serialize(content))) {
    emit('unsupported')
    return null
  }
  markdown = value
  return content.content?.length ? content : ''
}

const pasteWindowsPath = event => {
  const { clipboardData } = event
  if (!clipboardData || clipboardData.files.length > 0) return false
  const text = clipboardData.getData('text/plain').trim()
  const isInCode =
    editor.value.isActive('code') || editor.value.isActive('codeBlock')
  if (!isWindowsPath(text) || isInCode) return false
  editor.value
    .chain()
    .insertContent([
      { type: 'text', text, marks: [{ type: 'code' }] },
      { type: 'text', text: ' ' }
    ])
    .run()
  return true
}

const editor = useEditor({
  autofocus: props.autofocus ? 'end' : false,
  editable: isEditable.value,
  editorProps: {
    attributes: { class: 'content' },
    handleKeyDown: (view, event) => {
      if (!isSendShortcut(event)) return false
      emit('submit')
      return true
    },
    handlePaste: (view, event) => pasteWindowsPath(event)
  },
  extensions: [
    StarterKit.configure({
      link: { autolink: false, openOnClick: false },
      underline: false
    }),
    Markdown,
    MentionChip,
    Mentions,
    Placeholder.configure({ placeholder: () => props.placeholder })
  ],
  // The Markdown extension sets editor.markdown before this hook, and the
  // editor reads its content after it.
  onBeforeCreate: ({ editor }) => {
    useLightEscaping(editor.markdown)
    editor.options.content =
      parseMarkdown(editor.markdown, props.modelValue) ?? ''
  },
  // Tiptap keeps its suggestion open without the focus.
  onBlur: hideSuggestion,
  onUpdate: ({ editor }) => {
    markdown = editor.getMarkdown().trimEnd()
    emit('update:model-value', markdown)
  }
})

const focus = () => {
  editor.value?.commands.focus('end')
}

const format = name => {
  editor.value?.chain().focus()[FORMAT_COMMANDS[name]]().run()
}

const insertText = text => {
  editor.value?.chain().focus().insertContent({ type: 'text', text }).run()
}

// Watchers
// --------------------------------------------------------------------------

watch(
  () => props.modelValue,
  value => {
    if (!editor.value || value === markdown) return
    const content = parseMarkdown(editor.value.markdown, value)
    if (content !== null) {
      editor.value.commands.setContent(content, { emitUpdate: false })
    }
  }
)

watch(isEditable, value => {
  editor.value?.setEditable(value, false)
})

defineExpose({ focus, format, insertText })
</script>

<style lang="scss" scoped>
.comment-editor {
  margin: 0 var(--space-2);
  position: relative;

  &.disabled {
    opacity: 0.5;
  }

  // vue-at opens its list above the caret (bottom: 0): out of the task panel
  .atwho-view {
    bottom: auto;
    top: var(--space-1);
  }

  :deep(.ProseMirror) {
    border: 1px solid var(--border-alt);
    border-radius: var(--radius-md);
    color: var(--text);
    max-height: 300px;
    min-height: 57px;
    overflow-y: auto;
    padding: var(--space-2);
    transition: border-color var(--duration-fast) ease;
    white-space: pre-wrap;
    word-break: break-word;

    &:focus {
      border-color: var(--focus-color, #{$green});
      outline: none;
    }

    p,
    ul,
    ol,
    blockquote,
    pre {
      // only the vertical margins: the global rules indent the lists, and
      // their markers sit in that margin
      margin-bottom: var(--space-2);
      margin-top: 0;

      &:last-child {
        margin-bottom: 0;
      }
    }

    // app.scss resets the margins of .content ul: give back the indent of
    // the posted comments (.comment-text ul), where the markers sit
    ul {
      margin-left: var(--space-4);
    }

    li p {
      margin: 0;
    }

    p.is-editor-empty:first-child::before {
      color: var(--text-placeholder);
      content: attr(data-placeholder);
      float: left;
      height: 0;
      pointer-events: none;
    }
  }
}
</style>
