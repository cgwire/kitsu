import { truncateHtml } from '@/lib/render'

describe('truncateHtml', () => {
  test('keeps a text that fits', () => {
    const html = '<p>Short <strong>note</strong>.</p>'

    expect(truncateHtml(html, 140)).toBe(html)
  })

  test('cuts the text after the given number of characters', () => {
    expect(truncateHtml('<p>abcdefghij</p>', 4)).toBe('<p>abcd...</p>')
  })

  test('keeps the address of a link cut in its text', () => {
    const url = 'https://kitsu.example.com/tasks/9b4b1234-5678'
    const html = `<p>See <a href="${url}">${url}</a> now</p>`

    expect(truncateHtml(html, 20)).toBe(
      `<p>See <a href="${url}">https://kitsu.ex...</a></p>`
    )
  })

  test('drops what follows the cut', () => {
    const html =
      '<p>one two</p>\n<ul>\n<li>three</li>\n<li>four</li>\n</ul>\n' +
      '<p><img src="https://example.com/a.png"></p>'

    expect(truncateHtml(html, 13)).toBe(
      '<p>one two</p>\n<ul>\n<li>thr...</li></ul>'
    )
  })

  test('does not count the white space between tags', () => {
    const html = '<p>abc</p>\n\n<p>def</p>'

    expect(truncateHtml(html, 9)).toBe(html)
  })

  test('counts a new line as 3 characters, except the first', () => {
    const html = '<ul>\n<li>ab</li>\n<li>cd</li>\n<li>ef</li>\n</ul>'

    expect(truncateHtml(html, 12)).toBe(html)
    expect(truncateHtml(html, 11)).toBe(
      '<ul>\n<li>ab</li>\n<li>cd</li>\n<li>e...</li></ul>'
    )
  })

  test('counts a line break as a new line', () => {
    const html = '<p>a<br>b<br>c</p>'

    expect(truncateHtml(html, 9)).toBe(html)
    expect(truncateHtml(html, 8)).toBe('<p>a<br>b...</p>')
  })

  test('counts every heading and every block as a new line', () => {
    const tags = [
      ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
      ['address', 'article', 'aside', 'blockquote', 'div', 'figure'],
      ['figcaption', 'footer', 'header', 'hgroup', 'main', 'nav', 'section'],
      ['dt', 'dd']
    ].flat()
    tags.forEach(tag => {
      const html = `<p>a</p><${tag}>b</${tag}>`

      expect(truncateHtml(html, 5)).toBe(html)
      expect(truncateHtml(html, 4)).toBe('<p>a...</p>')
    })
  })

  test('counts a table caption as a new line', () => {
    const html = '<p>a</p><table><caption>b</caption></table>'

    expect(truncateHtml(html, 5)).toBe(html)
    expect(truncateHtml(html, 4)).toBe('<p>a...</p>')
  })

  test('counts each blank line of a code block as a new line', () => {
    const html = '<p>abc</p><pre><code>\n\n\n</code></pre>'

    expect(truncateHtml(html, 15)).toBe(html)
    expect(truncateHtml(html, 14)).toBe('<p>abc...</p>')
  })

  test('bounds a code block of blank lines', () => {
    const html = `<pre><code>${'\n'.repeat(300)}</code></pre>`

    expect(truncateHtml(html, 140)).toBe('...')
  })

  test('counts the non-breaking spaces of a text', () => {
    const html = `<p>${'\u00a0'.repeat(400)}</p>`

    expect(truncateHtml(html, 140)).toBe('<p>...</p>')
  })

  test('counts a non-breaking space between inline tags', () => {
    const html = '<p><strong>abc</strong>\u00a0<em>def</em></p>'

    expect(truncateHtml(html, 7)).toBe(html)
    expect(truncateHtml(html, 6)).toBe(
      '<p><strong>abc</strong>&nbsp;<em>de...</em></p>'
    )
  })

  test('puts the dots after the last text, not after a spacer', () => {
    const html = '<p>abc</p><p>\u00a0</p><p>def</p>'

    expect(truncateHtml(html, 8)).toBe('<p>abc...</p>')
    expect(truncateHtml(html, 10)).toBe('<p>abc...</p>')
  })

  test('puts the dots in a spacer when no text comes before it', () => {
    expect(truncateHtml('<p>\u00a0</p><p>def</p>', 3)).toBe('<p>...</p>')
    expect(truncateHtml('<p>\u00a0</p><p>abcdef</p>', 4)).toBe('<p>...</p>')
  })

  test('bounds a comment of empty lines', () => {
    expect(truncateHtml('<hr>'.repeat(100), 140)).toBe(
      `${'<hr>'.repeat(47)}...`
    )
  })

  test('keeps the space before a text cut after it', () => {
    expect(truncateHtml('<p>abc <strong>def</strong> ghi jkl</p>', 9)).toBe(
      '<p>abc <strong>def</strong> g...</p>'
    )
  })

  test('puts the dots after the last text when the cut falls between tags', () => {
    expect(truncateHtml('<p>abc</p>\n<p>def</p>', 3)).toBe('<p>abc...</p>')
  })

  test('puts the dots after the last word, not after a space', () => {
    expect(truncateHtml('<p>hello world foo</p>', 6)).toBe('<p>hello...</p>')
    expect(truncateHtml('<p>abc <strong>def</strong></p>', 4)).toBe(
      '<p>abc...</p>'
    )
  })

  test('puts the dots after the last image that fits', () => {
    const html = '<p>ab<img src="a.png"><img src="b.png">cd</p>'

    expect(truncateHtml(html, 22)).toBe('<p>ab<img src="a.png">...</p>')
  })

  test('puts the dots in place of a first image that does not fit', () => {
    expect(truncateHtml('<p><img src="a.png"></p>', 10)).toBe('<p>...</p>')
  })

  test('puts the dots in the last row that fits', () => {
    const head = '<table><thead><tr><th>a</th></tr></thead>'
    const html = `${head}<tbody><tr><td>b</td></tr><tr><td>c</td></tr></tbody></table>`

    expect(truncateHtml(html, 42)).toBe(
      `${head}<tbody><tr><td>b...</td></tr></tbody></table>`
    )
  })

  test('puts the dots after the text before a table that does not fit', () => {
    const html = '<p>See</p><table><tbody><tr><td>a</td></tr></tbody></table>'

    expect(truncateHtml(html, 10)).toBe('<p>See...</p>')
  })

  test('puts the dots in place of a first table that does not fit', () => {
    const html = '<table><tbody><tr><td>a</td></tr></tbody></table>'

    expect(truncateHtml(html, 10)).toBe('...')
  })

  test('counts an image as exactly 20 characters', () => {
    const images = '<img src="a.png">'.repeat(6)
    const fits = `<p>${images}${'x'.repeat(20)}</p>`

    expect(truncateHtml(fits, 140)).toBe(fits)
    expect(truncateHtml(`<p>${images}${'x'.repeat(21)}</p>`, 140)).toBe(
      `<p>${images}${'x'.repeat(20)}...</p>`
    )
  })

  test('counts a table row as exactly 20 characters', () => {
    const table = text => `<table><tbody><tr><td>${text}</td></tr></tbody></table>`
    const fits = table('x'.repeat(120))

    expect(truncateHtml(fits, 140)).toBe(fits)
    expect(truncateHtml(table('x'.repeat(121)), 140)).toBe(
      table(`${'x'.repeat(120)}...`)
    )
  })

  test('puts the dots after an image in a cell when the next row does not fit', () => {
    const rows = '<tr><td><img src="a.png"></td></tr><tr><td>b</td></tr>'

    expect(
      truncateHtml(`<table><tbody>${rows}</tbody></table>`, 45)
    ).toBe(
      '<table><tbody><tr><td><img src="a.png">...</td></tr></tbody></table>'
    )
  })

  test('never puts the dots right inside a table', () => {
    const rows = '<tr><td></td></tr>'.repeat(3)
    const html = `<p>See</p><table><tbody>${rows}</tbody></table>`

    expect(truncateHtml(html, 45)).toBe('<p>See...</p>')
  })

  test('puts the dots after the last text when the cut falls in white space', () => {
    const html = '<p>abc</p>\n<pre><code>    indented code\n</code></pre>'

    expect(truncateHtml(html, 8)).toBe('<p>abc...</p>')
  })

  test('counts an emoji of one code point as one character', () => {
    expect(truncateHtml('<p>ab😀cd</p>', 3)).toBe('<p>ab😀...</p>')
  })

  test('keeps only the dots for a length of 0', () => {
    expect(truncateHtml('<p>abc</p>\n<p>def</p>', 0)).toBe('<p>...</p>')
  })
})
