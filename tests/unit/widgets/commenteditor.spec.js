import { RouterLinkStub, flushPromises, mount } from '@vue/test-utils'

import CommentEditor from '@/components/widgets/CommentEditor.vue'

const members = [
  { full_name: 'John Doe', id: 'person-1' },
  { full_name: 'Jane Roe', id: 'person-2', initials: 'JR' },
  {
    color: '#f00',
    full_name: 'Modeling',
    id: 'task-type-1',
    isTaskType: true
  }
]

const filterMatch = (name, chunk, at, item) =>
  at === (item.isTaskType ? '#' : '@') &&
  name.toLowerCase().includes(chunk.toLowerCase())

describe('CommentEditor', () => {
  let wrapper

  const mountEditor = async (props = {}) => {
    wrapper = mount(CommentEditor, {
      attachTo: document.body,
      global: { stubs: { RouterLink: RouterLinkStub } },
      props: { filterMatch, members, ...props },
      slots: { item: '<span class="item">{{ params.item.full_name }}</span>' }
    })
    await flushPromises()
  }

  const field = () => wrapper.find('.ProseMirror')
  const lastValue = () => wrapper.emitted('update:model-value')?.at(-1)[0]
  const press = (key, options = {}) =>
    field().trigger('keydown', { key, ...options })

  // A frame after it takes the focus, the editor scrolls to its caret: jsdom
  // has no scroll, and prints it.
  beforeEach(() => {
    vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  it('shows its Markdown as rich text', async () => {
    await mountEditor({ modelValue: 'A **bold** move\n\n- one\n- two' })
    expect(field().find('strong').text()).toBe('bold')
    expect(field().findAll('li')).toHaveLength(2)
  })

  it('gives back Markdown as the text changes', async () => {
    await mountEditor()
    wrapper.vm.insertText('Hello')
    wrapper.vm.format('bold')
    wrapper.vm.insertText('world')
    expect(lastValue()).toBe('Hello**world**')
  })

  it('formats the text typed in an empty field', async () => {
    await mountEditor()
    wrapper.vm.format('italic')
    wrapper.vm.insertText('Great')
    expect(lastValue()).toBe('*Great*')
  })

  it('formats the selected text', async () => {
    await mountEditor({ modelValue: 'Hello' })
    await press('a', { ctrlKey: true })
    wrapper.vm.format('italic')
    expect(lastValue()).toBe('*Hello*')
  })

  // Zou sends the text as written in its notifications.
  it('escapes no character Markdown reads literally', async () => {
    await mountEditor()
    wrapper.vm.insertText('R&D: file_name_v2 < 3')
    expect(lastValue()).toBe('R&D: file_name_v2 < 3')
  })

  it('follows a value set from outside', async () => {
    await mountEditor({ modelValue: 'Draft' })
    await wrapper.setProps({ modelValue: '' })
    expect(field().text()).toBe('')
    expect(wrapper.emitted('update:model-value')).toBeUndefined()
  })

  it('asks for the source of a text it cannot show', async () => {
    await mountEditor({ modelValue: 'Text' })
    await wrapper.setProps({ modelValue: '| a | b |\n|---|---|\n| 1 | 2 |' })
    expect(wrapper.emitted('unsupported')).toHaveLength(1)
    expect(field().text()).toBe('Text')
  })

  it('sends on Ctrl+Enter, without a line break', async () => {
    await mountEditor({ modelValue: 'Ready' })
    await press('Enter', { ctrlKey: true })
    expect(wrapper.emitted('submit')).toHaveLength(1)
    expect(wrapper.emitted('update:model-value')).toBeUndefined()
  })

  it('takes no input while disabled', async () => {
    await mountEditor({ disabled: true })
    expect(field().attributes('contenteditable')).toBe('false')
  })

  describe('suggestions', () => {
    const items = () => wrapper.findAll('.atwho-li')

    it('lists the people of an @ and inserts the chosen one', async () => {
      await mountEditor()
      wrapper.vm.insertText('Hi @j')
      await flushPromises()
      expect(items().map(item => item.text())).toEqual([
        'John Doe',
        'Jane Roe'
      ])
      await press('ArrowDown')
      await press('Enter')
      expect(lastValue()).toBe('Hi @Jane Roe')
      expect(items()).toHaveLength(0)
      expect(field().find('[data-mention] .avatar').text()).toBe('JR')
    })

    // Above the caret, the list leaves the task panel at the top.
    it('opens the list under the caret', async () => {
      const rect = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockImplementation(function () {
          return this.classList.contains('comment-editor')
            ? { bottom: 150, left: 100, top: 50 }
            : { bottom: 78, left: 130, top: 60 }
        })
      await mountEditor()
      wrapper.vm.insertText('@j')
      await flushPromises()
      const style = wrapper.find('.atwho-panel').attributes('style')
      rect.mockRestore()
      expect(style).toContain('left: 30px')
      expect(style).toContain('top: 28px')
    })

    it('shows the chosen mention as a chip, in the Markdown as text', async () => {
      await mountEditor()
      wrapper.vm.insertText('#mod')
      await flushPromises()
      await press('Enter')
      wrapper.vm.insertText('done')
      const chip = field().find('[data-mention]')
      expect(chip.text()).toBe('#Modeling')
      expect(chip.attributes('style')).toContain('--chip-color: #f00')
      expect(chip.classes()).toContain('task-type')
      expect(chip.find('.dot').exists()).toBe(false)
      expect(lastValue()).toBe('#Modeling done')
    })

    it('flags the chip of a bot', async () => {
      const bot = { full_name: 'Robo', id: 'bot-1', initials: 'R', is_bot: true }
      await mountEditor({ members: [bot] })
      wrapper.vm.insertText('@robo')
      await flushPromises()
      await press('Enter')
      expect(field().find('[data-mention]').classes()).toContain('bot')
    })

    it('lists the task types of a #', async () => {
      await mountEditor()
      wrapper.vm.insertText('#mod')
      await flushPromises()
      expect(items().map(item => item.text())).toEqual(['Modeling'])
    })

    it('inserts the text its parent gives for an item', async () => {
      await mountEditor({ mentionText: () => 'v1 00:00:00.00 (1)' })
      wrapper.vm.insertText('@john')
      await flushPromises()
      await items()[0].trigger('click')
      expect(lastValue()).toBe('v1 00:00:00.00 (1)')
    })

    // A player that takes the focus leaves no list over the form.
    it('closes once the field loses the focus', async () => {
      await mountEditor()
      wrapper.vm.insertText('@j')
      await flushPromises()
      field().element.dispatchEvent(new FocusEvent('blur'))
      await flushPromises()
      expect(items()).toHaveLength(0)
    })

    it('closes on Escape', async () => {
      await mountEditor()
      wrapper.vm.insertText('@j')
      await flushPromises()
      await press('Escape')
      expect(items()).toHaveLength(0)
    })
  })

  it('pastes a Windows path as code', async () => {
    await mountEditor()
    const event = new Event('paste', { bubbles: true, cancelable: true })
    event.clipboardData = {
      files: [],
      getData: type => (type === 'text/plain' ? 'C:\\work\\8_anim' : '')
    }
    field().element.dispatchEvent(event)
    expect(lastValue()).toBe('`C:\\work\\8_anim`')
  })
})
