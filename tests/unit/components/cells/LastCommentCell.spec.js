import { mount } from '@vue/test-utils'

import LastCommentCell from '@/components/cells/LastCommentCell.vue'

describe('LastCommentCell', () => {
  const mountCell = text =>
    mount(LastCommentCell, {
      props: { task: { last_comment: { text, person: null } } }
    })

  test('links a long comment to its full URLs', () => {
    const url =
      'https://kitsu.example.com/productions/23635967-42e6-45f9-a2b9-7f29da3eda5c' +
      '/episodes/all/assets/tasks/9b4b1234-5678-4abc-8def-0123456789ab'
    const wrapper = mountCell(`Please check the reference: ${url} thanks`)

    const link = wrapper.find('.last-comment a')
    expect(link.attributes('href')).toBe(url)
    expect(link.text()).toMatch(/\.\.\.$/)
  })

  test('cuts a long comment after 140 characters', () => {
    const text = `${'A long remark on the timing. '.repeat(6)}The end.`
    const wrapper = mountCell(text)

    expect(wrapper.find('.last-comment').text()).toBe(
      `${text.slice(0, 140)}...`
    )
  })

  test('adds no dots to a comment of exactly 140 characters', () => {
    const text = 'x'.repeat(140)
    const wrapper = mountCell(text)

    expect(wrapper.find('.last-comment').text()).toBe(text)
  })

  test('counts the text of a Markdown link, not its address', () => {
    const remark = 'A remark on the walk cycle. '.repeat(4)
    const wrapper = mountCell(
      `${remark}See [the reference](https://example.com/references/walk).`
    )

    const link = wrapper.find('.last-comment a')
    expect(link.attributes('href')).toBe('https://example.com/references/walk')
    expect(link.text()).toBe('the reference')
  })

  test('links a reference defined at the end of a long comment', () => {
    const wrapper = mountCell(
      'See [the doc][1] for details. ' +
        'More words here. '.repeat(130) +
        '\n\n[1]: https://example.com/doc'
    )

    const link = wrapper.find('.last-comment a')
    expect(link.attributes('href')).toBe('https://example.com/doc')
    expect(link.text()).toBe('the doc')
  })

  test('shows the first 7 images of a comment made of images', () => {
    const wrapper = mountCell('![](https://example.com/a.png) '.repeat(30))

    expect(wrapper.findAll('.last-comment img')).toHaveLength(7)
    expect(wrapper.find('.last-comment').text()).toBe('...')
  })

  test('shows the first 6 rows of a long table', () => {
    const rows = '| x | y |\n'.repeat(60)
    const wrapper = mountCell(`| a | b |\n| - | - |\n${rows}`)

    expect(wrapper.findAll('.last-comment tr')).toHaveLength(6)
  })

  test('shows the first 14 items of a long list, as the Markdown cut did', () => {
    const wrapper = mountCell('- fix arm\n'.repeat(60))

    expect(wrapper.findAll('.last-comment li')).toHaveLength(14)
  })

  test('gives the comment text the class its image style uses', () => {
    const wrapper = mountCell('Short note.')

    expect(wrapper.find('.last-comment-text').text()).toBe('Short note.')
  })

  test('shows no text for a comment without text', () => {
    const wrapper = mountCell(null)

    expect(wrapper.find('.last-comment').exists()).toBe(false)
  })

  test('shows the empty comment label for a comment of spaces only', () => {
    const wrapper = mount(LastCommentCell, {
      props: {
        task: { last_comment: { text: '  \n  ', person: { id: 'person-1' } } }
      },
      global: { stubs: { PeopleAvatar: true } }
    })

    expect(wrapper.find('.last-comment').classes()).toContain('no-comment')
  })

  test('shows the empty comment label for a null text with a person', () => {
    const wrapper = mount(LastCommentCell, {
      props: {
        task: { last_comment: { text: null, person: { id: 'person-1' } } }
      },
      global: { stubs: { PeopleAvatar: true } }
    })

    expect(wrapper.find('.last-comment').classes()).toContain('no-comment')
  })
})
