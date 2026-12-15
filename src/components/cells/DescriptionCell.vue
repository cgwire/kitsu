<template>
  <td
    class="description-cell"
    ref="cellRef"
    role="button"
    tabindex="0"
    @keyup.esc="onClose"
    @keydown.tab="onTab"
    @click="onClick"
    @keydown.enter.prevent="onCellEnter"
  >
    <template v-if="full">
      <div
        class="description-shorten-text"
        v-html="renderMarkdown(entry.description)"
      ></div>
    </template>
    <template v-else>
      <span
        class="description-shorten-text selectable"
        v-html="
          renderMarkdown(entry.description, {
            allowedLinkTag: false
          })
        "
      >
      </span>
      <teleport to="body">
        <template v-if="isOpen">
          <!-- Out of the list, so that it covers the top bar too. A press on
               it leaves the focus in reach of Escape: a drag or a right
               click ends with no click. -->
          <div
            class="c-mask is-active"
            @click="onClose"
            @mousedown.prevent
          ></div>
          <div
            class="tooltip"
            :class="{ dark: isDarkTheme }"
            tabindex="-1"
            @dblclick="onDoubleClick"
            @keyup.esc="onClose"
            @keydown.tab="onTab"
            :style="tooltipStyle"
          >
            <div
              class="tooltip-text"
              ref="tooltipText"
              tabindex="-1"
              @keydown.enter.self="onTextEnter"
              v-html="renderMarkdown(entry.description)"
              v-if="!isEditing"
            ></div>
            <textarea
              class="tooltip-editor"
              ref="text"
              :value="entry.description"
              @dblclick.stop
              @keydown.enter="onEditorEnter"
              v-else
            >
            </textarea>
          </div>
        </template>
      </teleport>
    </template>
  </td>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { useStore } from 'vuex'

import { isSendShortcut } from '@/lib/keyboard'
import { renderMarkdown } from '@/lib/render'

const store = useStore()

const props = defineProps({
  editable: { type: Boolean, default: false },
  entry: { type: Object, default: () => ({}) },
  full: { type: Boolean, default: false }
})

const emit = defineEmits(['description-changed'])

const isDarkTheme = computed(() => store.getters.isDarkTheme)

const isEditing = ref(false)
const isOpen = ref(false)
const cellRef = ref(null)
const text = ref(null)
const tooltipText = ref(null)
const tooltipPosition = ref({ top: 0, left: 0 })

const tooltipStyle = computed(() => ({
  top: tooltipPosition.value.top + 'px',
  left: tooltipPosition.value.left + 'px'
}))

// An entry without a description opens an empty editor, and the editor
// reads every line break as LF.
const sendChangedText = () => {
  const description = text.value.value
  const current = (props.entry.description || '').replace(/\r\n?/g, '\n')
  if (description !== current) {
    emit('description-changed', description)
  }
}

const onClick = event => {
  if (
    event.currentTarget.classList.contains('description-cell') &&
    !event.target.closest('.description-cell .tooltip')
  ) {
    isOpen.value = !isOpen.value
    if (isOpen.value) {
      const td = event.currentTarget
      const rect = td.getBoundingClientRect()
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop
      const scrollLeft =
        window.pageXOffset || document.documentElement.scrollLeft
      tooltipPosition.value = {
        top: rect.top + scrollTop - 105,
        left: rect.left + scrollLeft + rect.width / 2 - 160
      }
    } else if (isEditing.value) {
      isEditing.value = false
      sendChangedText()
    }
  }
}

// A held Enter repeats its keydown, and the cell gets the focus back from
// the Ctrl+Enter that ends an edit: a repeat would close the tooltip, the
// next one would open it again. The keys scroll a long description from
// its text only, which a click can focus but Tab cannot reach.
const onCellEnter = event => {
  if (!event.repeat) {
    onClick(event)
    if (isOpen.value) {
      nextTick(() => tooltipText.value?.focus({ preventScroll: true }))
    }
  }
}

// From its text, Enter closes the tooltip as from the cell. The text gets
// the repeats of the Enter that opened the tooltip, and a link of the text
// keeps its own Enter.
const onTextEnter = event => {
  if (!event.repeat) {
    onClose()
  }
}

// Once the textarea or the tooltip goes, the focus would fall to the page,
// out of reach of Escape and of the next Tab.
const focusCell = () => cellRef.value?.focus({ preventScroll: true })

const onClose = () => {
  if (!isOpen.value) return
  isOpen.value = false
  focusCell()
  if (isEditing.value) {
    isEditing.value = false
    sendChangedText()
  }
}

// Tab leaves the tooltip like a click outside: back on the cell first, the
// focus goes on from there. An input method can pick a candidate with Tab,
// a key of the composition: Chrome flags it with isComposing, Safari with
// the keyCode 229.
const onTab = event => {
  if (event.isComposing || event.keyCode === 229) return
  onClose()
}

const onDoubleClick = () => {
  if (!props.editable) return
  if (isEditing.value) {
    focusCell()
    sendChangedText()
  }
  isEditing.value = !isEditing.value
  if (isEditing.value) {
    nextTick(() => {
      text.value.focus()
    })
  }
}

// Ctrl+Enter, or Cmd+Enter on a Mac, ends the edit like a double click. A
// single listener, so that a press with both keys held sends the text once.
const onEditorEnter = event => {
  if (isSendShortcut(event)) {
    onDoubleClick()
  }
}
</script>

<style lang="scss" scoped>
.dark.tooltip {
  background: $dark-grey-light;
  box-shadow: var(--shadow-sm);

  &::after {
    border-top-color: $dark-grey-light;
  }
}

.description-cell {
  cursor: pointer;
  position: relative;
}

.description-shorten-text {
  min-height: 30px;
  min-width: 100px;
}

span.description-shorten-text {
  contain: inline-size;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  // Flatten Markdown for single-line truncation.
  :deep(*) {
    display: inline;
  }
}

.tooltip {
  background-color: $white;
  border-radius: var(--radius-md);
  display: block;
  font-size: var(--font-size-sm);
  min-height: 100px;
  max-height: 200px;
  padding: var(--space-2);
  position: absolute;
  width: 320px;
  box-shadow: var(--shadow-sm);
  z-index: $z-popover;

  // A click focuses the tooltip, for its Escape, or its text, as Enter
  // does, for the keys to scroll it: a frame around them would only be
  // noise.
  &:focus,
  .tooltip-text:focus {
    outline: none;
  }

  p {
    margin: var(--space-3);
  }

  .tooltip-text {
    padding: var(--space-2);
    overflow-y: auto;
    height: 80px;
  }

  .tooltip-editor {
    background: var(--background);
    box-shadow: inset 0 0 3px 0 $grey;
    padding: var(--space-2);
    color: inherit;
    font-size: var(--font-size-xs);
    height: 100%;
    line-height: 1.7em;
    min-height: 80px;
    width: 100%;

    &:focus {
      outline: none;
    }
  }

  &::after {
    position: absolute;
    top: 100px;
    left: 50%;
    transform: translateX(-50%);
    height: 0;
    width: 0;
    border: 0.5rem solid transparent;
    border-top-color: $white;
    content: '';
  }
}
</style>
