import { insertText } from '@/lib/paste'

const INLINE_MARKS = {
  bold: '**',
  code: '`',
  italic: '_',
  strikethrough: '~~'
}

const BLOCKS = {
  bulleted_list: { mark: /^[-*+] /, getPrefix: () => '- ' },
  ordered_list: { mark: /^\d+[.)] /, getPrefix: index => `${index + 1}. ` },
  quote: { mark: /^> ?/, getPrefix: () => '> ' }
}

const LIST_MARK_REGEX = /^(?:[-*+]|\d+[.)]) /

// The list and quote marks of a line, its content, and the spaces after it:
// Markdown reads no mark set against a space.
const LINE_REGEX = /^(\s*(?:(?:[-*+>]|\d+[.)])\s+)*)(.*?)(\s*)$/

const SHORTCUTS = { b: 'bold', i: 'italic' }

const isFilled = line => line.trim() !== ''

// Markdown marks stop at the end of a paragraph or a list item: each line
// gets its own.
const toggleInline = (text, mark) => {
  const lines = text.split('\n').map(line => line.match(LINE_REGEX).slice(1))
  const isMarked = lines
    .filter(([, content]) => content)
    .every(
      ([, content]) =>
        content.length >= mark.length * 2 &&
        content.startsWith(mark) &&
        content.endsWith(mark)
    )
  const toggle = content =>
    isMarked
      ? content.slice(mark.length, -mark.length)
      : `${mark}${content}${mark}`
  return lines
    .map(
      ([before, content, after]) =>
        `${before}${content && toggle(content)}${after}`
    )
    .join('\n')
}

const toggleBlock = (text, { mark, getPrefix }) => {
  const lines = text.split('\n')
  const filledLines = lines.filter(isFilled)
  if (filledLines.length > 0 && filledLines.every(line => mark.test(line))) {
    return lines.map(line => line.replace(mark, '')).join('\n')
  }
  const isList = mark !== BLOCKS.quote.mark
  return lines
    .map((line, index) => {
      if (lines.length > 1 && !isFilled(line)) return line
      const content = isList ? line.replace(LIST_MARK_REGEX, '') : line
      const rank = lines.slice(0, index).filter(isFilled).length
      return `${getPrefix(rank)}${content}`
    })
    .join('\n')
}

const formatInline = (textarea, mark) => {
  const { value } = textarea
  let { selectionStart: start, selectionEnd: end } = textarea
  if (value.slice(0, start).endsWith(mark) && value.startsWith(mark, end)) {
    start -= mark.length
    end += mark.length
  }
  const text = value.slice(start, end)
  textarea.setSelectionRange(start, end)
  if (isFilled(text)) {
    const newText = toggleInline(text, mark)
    insertText(textarea, newText)
    textarea.setSelectionRange(start, start + newText.length)
  } else {
    insertText(textarea, `${mark}${text}${mark}`)
    textarea.setSelectionRange(start + mark.length, end + mark.length)
  }
}

const formatBlock = (textarea, block) => {
  const { value, selectionStart, selectionEnd } = textarea
  const hasSelection = selectionStart !== selectionEnd
  // a selection that ends on a line break leaves the next line out
  const lastIndex =
    hasSelection && value[selectionEnd - 1] === '\n'
      ? selectionEnd - 1
      : selectionEnd
  const start = value.slice(0, selectionStart).lastIndexOf('\n') + 1
  const end = (value + '\n').indexOf('\n', lastIndex)
  const newText = toggleBlock(value.slice(start, end), block)
  // Markdown reads a line right under a quote or a list as a part of it
  const nextLine = value.slice(end + 1).split('\n')[0]
  const isFollowed =
    block.mark.test(newText) && isFilled(nextLine) && !block.mark.test(nextLine)
  textarea.setSelectionRange(start, end)
  insertText(textarea, isFollowed ? `${newText}\n` : newText)
  const newEnd = start + newText.length
  textarea.setSelectionRange(hasSelection ? start : newEnd, newEnd)
}

// Puts the Markdown marks of a format on the selected text of a field, or
// takes them off.
export const formatSelection = (textarea, format) => {
  if (!textarea || textarea.disabled) return
  textarea.focus()
  if (INLINE_MARKS[format]) {
    formatInline(textarea, INLINE_MARKS[format])
  } else {
    formatBlock(textarea, BLOCKS[format])
  }
}

const isWordCharacter = character => /[\p{L}\p{N}]/u.test(character || '')

// Escapes the characters Markdown would read as marks in a typed text, and
// only those: Zou sends the Markdown as written in its notifications. marked
// reads an underscore inside a word, a backslash before a letter, a & or a <
// before a space literally.
export const escapeMarkdownText = text =>
  text
    .replace(/\\(?=[!-/:-@[-`{-~])/g, '\\\\')
    .replace(/[*`~[\]]/g, '\\$&')
    .replace(/_/g, (mark, index, value) =>
      isWordCharacter(value[index - 1]) && isWordCharacter(value[index + 1])
        ? mark
        : '\\_'
    )
    .replace(/<(?=[a-z/!?])/gi, '\\<')
    .replace(/&(?=#?\w+;)/g, '\\&')

// The format of Ctrl+B or Ctrl+I, Cmd on macOS. The letter is read from the
// typed key, or from the physical one on a layout that is not Latin.
export const formatShortcut = event => {
  const isModified = event.ctrlKey || event.metaKey
  if (!isModified || event.altKey || event.shiftKey) return undefined
  const typed = event.key.toLowerCase()
  const letter = /^[a-z]$/.test(typed)
    ? typed
    : event.code.replace('Key', '').toLowerCase()
  return SHORTCUTS[letter]
}
