import {
  escapeMarkdownText,
  formatSelection,
  formatShortcut
} from '@/lib/formatting'
import { renderMarkdown } from '@/lib/render'

// '|' marks the ends of the selection, or the caret when alone.
const format = (marked, name) => {
  const start = marked.indexOf('|')
  const end = marked.lastIndexOf('|')
  const textarea = document.createElement('textarea')
  document.body.appendChild(textarea)
  textarea.value = marked.replaceAll('|', '')
  textarea.setSelectionRange(start, end > start ? end - 1 : start)
  formatSelection(textarea, name)
  return textarea
}

const read = ({ value, selectionStart, selectionEnd }) =>
  selectionStart === selectionEnd
    ? `${value.slice(0, selectionStart)}|${value.slice(selectionStart)}`
    : `${value.slice(0, selectionStart)}|${value.slice(selectionStart, selectionEnd)}|${value.slice(selectionEnd)}`

describe('lib/formatting', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  describe('formatSelection', () => {
    test.each([
      ['bold', 'a |word| here', 'a |**word**| here'],
      ['italic', 'a |word| here', 'a |_word_| here'],
      ['strikethrough', 'a |word| here', 'a |~~word~~| here'],
      ['code', 'a |word| here', 'a |`word`| here'],
      ['quote', 'a |word| here', '|> a word here|'],
      ['bulleted_list', 'a\nb|c', 'a\n- bc|'],
      ['ordered_list', '|a\n\nb|', '|1. a\n\n2. b|']
    ])('applies %s', (name, before, after) => {
      expect(read(format(before, name))).toBe(after)
    })

    test.each([
      ['bold', '|**word**|', '|word|'],
      ['bold', '**|word|**', '|word|'],
      ['bold', '**|**', '|'],
      ['quote', '|> a\n> b|', '|a\nb|'],
      ['bulleted_list', '|- a\n- b|', '|a\nb|'],
      ['ordered_list', '|1. a\n2. b|', '|a\nb|']
    ])('takes %s off %s', (name, before, after) => {
      expect(read(format(before, name))).toBe(after)
    })

    test('puts the caret between the marks without a selection', () => {
      expect(read(format('a | b', 'bold'))).toBe('a **|** b')
    })

    test('leaves the caret after the mark of an empty line', () => {
      expect(read(format('|', 'bulleted_list'))).toBe('- |')
    })

    test('formats an empty first line, not the one under it', () => {
      expect(read(format('|\na', 'quote'))).toBe('> |\n\na')
    })

    test('keeps the spaces around a word out of the marks', () => {
      expect(read(format('a| word |b', 'bold'))).toBe('a| **word** |b')
    })

    test('marks each line, after its list mark', () => {
      expect(read(format('|- a\n\n- b|', 'bold'))).toBe(
        '|- **a**\n\n- **b**|'
      )
    })

    test('turns a list into the other kind', () => {
      expect(read(format('|- a\n- b|', 'ordered_list'))).toBe('|1. a\n2. b|')
    })

    test('keeps the line after a quote out of it', () => {
      const { value } = format('|said|\nanswer', 'quote')
      expect(value).toBe('> said\n\nanswer')
      expect(renderMarkdown(value)).toContain('</blockquote>\n<p>answer</p>')
    })

    test('tells v-model about the new text', () => {
      const textarea = document.createElement('textarea')
      textarea.value = 'a'
      const onInput = vi.fn()
      textarea.addEventListener('input', onInput)
      formatSelection(textarea, 'quote')
      expect(onInput).toHaveBeenCalledTimes(1)
    })

    test('leaves a disabled field alone', () => {
      const textarea = document.createElement('textarea')
      textarea.value = 'a'
      textarea.disabled = true
      formatSelection(textarea, 'quote')
      expect(textarea.value).toBe('a')
    })
  })

  describe('formatShortcut', () => {
    const press = options =>
      formatShortcut(new KeyboardEvent('keydown', options))

    test.each([
      [{ key: 'b', ctrlKey: true }, 'bold'],
      [{ key: 'i', metaKey: true }, 'italic'],
      [{ key: 'B', ctrlKey: true }, 'bold'],
      [{ key: 'и', code: 'KeyB', ctrlKey: true }, 'bold'],
      [{ key: 'b' }, undefined],
      [{ key: 'b', ctrlKey: true, altKey: true }, undefined],
      [{ key: 'i', ctrlKey: true, shiftKey: true }, undefined],
      [{ key: 'x', code: 'KeyB', ctrlKey: true }, undefined]
    ])('reads %o as %s', (options, name) => {
      expect(press(options)).toBe(name)
    })
  })
})

describe('escapeMarkdownText', () => {
  const renderedText = text => {
    const element = document.createElement('div')
    element.innerHTML = renderMarkdown(escapeMarkdownText(text))
    return element.textContent.trim()
  }

  it.each([
    'R&D said a < b > c',
    'file_name_v2 and _start and end_',
    'C:\\work\\8_anim\\_lib',
    'a * b, `tick`, ~tilde~, [box]',
    'a \\*b and &amp; and <b>bold</b>',
    '@John Doe #Modeling v2 00:00:01.04 (29)'
  ])('keeps %s as typed once rendered', text => {
    expect(renderedText(text)).toBe(text)
  })

  // The notifications of Zou show the Markdown as written.
  it.each([
    ['R&D a < b', 'R&D a < b'],
    ['file_name_v2', 'file_name_v2'],
    ['C:\\work\\8_anim', 'C:\\work\\8_anim'],
    ['@John Doe', '@John Doe']
  ])('leaves %s alone', (text, expected) => {
    expect(escapeMarkdownText(text)).toBe(expected)
  })
})
