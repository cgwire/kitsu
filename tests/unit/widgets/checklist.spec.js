import { shallowMount } from '@vue/test-utils'

import Checklist from '@/components/widgets/Checklist.vue'

const makeChecklist = () => [
  { text: 'Fix eyes', checked: false, frame: -1, revision: -1 },
  { text: 'Adjust timing', checked: true, frame: 10, revision: 2 },
  { text: 'Add blur', checked: false, frame: -1, revision: -1 }
]

const mountChecklist = (props = {}) => {
  return shallowMount(Checklist, {
    props: { checklist: makeChecklist(), ...props },
    global: {
      directives: { autosize: () => {} }
    }
  })
}

describe('Checklist', () => {
  let wrapper

  beforeEach(() => {
    wrapper = mountChecklist()
  })

  describe('order of the entries', () => {
    const dataTransfer = () => ({ setData: vi.fn(), setDragImage: vi.fn() })

    it('shows a handle where the entries are written and can move', () => {
      const handles = props =>
        mountChecklist(props).findAll('.checklist-handle').length
      expect(handles({ sortable: true })).toBe(3)
      expect(handles()).toBe(0)
      expect(handles({ sortable: true, disabled: true })).toBe(0)
    })

    it('moves the entry dragged to the place it is dropped on', async () => {
      const list = mountChecklist({ sortable: true })
      const entries = list.findAll('.checklist-entry')
      await entries[0]
        .find('.checklist-handle')
        .trigger('dragstart', { dataTransfer: dataTransfer() })
      await entries[2].trigger('dragover')
      expect(entries[2].classes()).toContain('is-drop-target')
      await entries[2].trigger('drop')

      expect(list.emitted('move-item')).toEqual([[{ from: 0, to: 2 }]])
      expect(entries[2].classes()).not.toContain('is-drop-target')
    })

    // The comment form cancels every drag event it sees, to take the files
    // dropped on it: a drag canceled at its start never begins.
    it('keeps the drag of an entry from its parents', async () => {
      const list = mountChecklist({ sortable: true })
      const seen = vi.fn()
      list.element.addEventListener('dragstart', seen)
      list.element.addEventListener('drag', seen)
      const handle = list.find('.checklist-handle')

      await handle.trigger('dragstart', { dataTransfer: dataTransfer() })
      await handle.trigger('drag')

      expect(seen).not.toHaveBeenCalled()
    })

    // The comment form around the list takes the files dropped on it.
    it('leaves the drop of anything else to its parents', async () => {
      const list = mountChecklist({ sortable: true })
      const onDrop = vi.fn()
      list.element.addEventListener('drop', onDrop)
      await list.findAll('.checklist-entry')[1].trigger('drop')
      expect(list.emitted('move-item')).toBeUndefined()
      expect(onDrop).toHaveBeenCalledTimes(1)
    })

    it('moves an entry with Alt and an arrow', async () => {
      const list = mountChecklist({ sortable: true })
      const fields = list.findAll('.checklist-text')
      await fields[1].trigger('keydown', { key: 'ArrowUp', altKey: true })
      await fields[1].trigger('keydown', { key: 'ArrowDown', altKey: true })
      await fields[1].trigger('keydown', { key: 'ArrowDown' })

      expect(list.emitted('move-item')).toEqual([
        [{ from: 1, to: 0 }],
        [{ from: 1, to: 2 }]
      ])
    })

    it('keeps the arrows for the writing where the entries stay put', async () => {
      const fields = wrapper.findAll('.checklist-text')
      await fields[1].trigger('keydown', { key: 'ArrowUp', altKey: true })
      expect(wrapper.emitted('move-item')).toBeUndefined()
    })
  })

  it('renders all checklist entries', () => {
    const entries = wrapper.findAll('.checklist-entry')
    expect(entries).toHaveLength(3)
  })

  // A screen reader announced a bare "button", without the entry or its state.
  it('names each box after its entry and tells whether it is ticked', () => {
    const boxes = wrapper
      .findAll('.checklist-checkbox')
      .map(box => [
        box.attributes('role'),
        box.attributes('aria-label'),
        box.attributes('aria-checked')
      ])

    expect(boxes).toEqual([
      ['checkbox', 'Fix eyes', 'false'],
      ['checkbox', 'Adjust timing', 'true'],
      ['checkbox', 'Add blur', 'false']
    ])
  })

  // Space does nothing there: the box says so instead of promising a toggle.
  it('disables the boxes where the entries cannot be ticked', () => {
    const readOnly = mountChecklist({ isEditable: false })
    const disabled = list =>
      list
        .findAll('.checklist-checkbox')
        .map(box => box.attributes('aria-disabled'))

    expect(disabled(readOnly)).toEqual(['true', 'true', 'true'])
    expect(disabled(wrapper)).toEqual([undefined, undefined, undefined])
  })

  it('names the box of an entry still without text', () => {
    const empty = mountChecklist({
      checklist: [{ text: '', checked: false, frame: -1, revision: -1 }]
    })

    expect(empty.find('.checklist-checkbox').attributes('aria-label')).toBe(
      'comments.checklist'
    )
  })

  it('filters out falsy entries', () => {
    const w = shallowMount(Checklist, {
      props: {
        checklist: [
          { text: 'Task 1', checked: false, frame: -1, revision: -1 },
          null,
          { text: 'Task 2', checked: false, frame: -1, revision: -1 }
        ]
      },
      global: {
        directives: { autosize: () => {} }
      }
    })
    expect(w.findAll('.checklist-entry')).toHaveLength(2)
  })

  it('renders checked icon for checked entries', () => {
    const entries = wrapper.findAll('.checklist-entry')
    expect(entries[1].classes()).toContain('checked')
  })

  it('renders unchecked icon for unchecked entries', () => {
    const entries = wrapper.findAll('.checklist-entry')
    expect(entries[0].classes()).not.toContain('checked')
  })

  it('toggles entry checked state on checkbox click when editable', async () => {
    const checkboxes = wrapper.findAll('.checklist-checkbox')
    await checkboxes[0].trigger('click')
    expect(wrapper.emitted('emit-change')).toBeTruthy()
  })

  it('does not toggle checked when not editable', async () => {
    const checklist = makeChecklist()
    const w = shallowMount(Checklist, {
      props: { checklist, isEditable: false },
      global: {
        directives: { autosize: () => {} }
      }
    })
    const originalChecked = checklist[0].checked
    const checkboxes = w.findAll('.checklist-checkbox')
    await checkboxes[0].trigger('click')
    expect(checklist[0].checked).toBe(originalChecked)
    expect(w.emitted('emit-change')).toBeFalsy()
  })

  it('applies disabled class when not editable', () => {
    const w = mountChecklist({ isEditable: false })
    const entries = w.findAll('.checklist-entry')
    expect(entries[0].classes()).toContain('disabled')
  })

  it('renders textareas for each entry', () => {
    const textareas = wrapper.findAll('.checklist-text')
    expect(textareas).toHaveLength(3)
    expect(textareas[0].element.value).toBe('Fix eyes')
  })

  it('emits add-item on Enter at last entry', async () => {
    const textareas = wrapper.findAll('.checklist-text')
    await textareas[2].trigger('keydown.enter')
    expect(wrapper.emitted('add-item')).toBeTruthy()
    expect(wrapper.emitted('add-item')[0][0]).toMatchObject({
      text: '',
      checked: false,
      frame: -1,
      revision: -1
    })
  })

  it('emits insert-item on Enter at middle entry', async () => {
    const textareas = wrapper.findAll('.checklist-text')
    await textareas[0].trigger('keydown.enter')
    expect(wrapper.emitted('insert-item')).toBeTruthy()
    expect(wrapper.emitted('insert-item')[0][0].index).toBe(1)
  })

  it('emits remove-task on Backspace when entry text is empty', async () => {
    const checklist = [
      { text: '', checked: false, frame: -1, revision: -1 },
      { text: 'Adjust timing', checked: true, frame: 10, revision: 2 }
    ]
    const w = shallowMount(Checklist, {
      props: { checklist },
      global: {
        directives: { autosize: () => {} }
      }
    })
    const textareas = w.findAll('.checklist-text')
    await textareas[0].trigger('keyup.backspace')
    expect(w.emitted('remove-task')).toBeTruthy()
    expect(w.emitted('remove-task')[0][0]).toStrictEqual(checklist[0])
  })

  it('does not emit remove-task on Backspace when entry has text', async () => {
    const textareas = wrapper.findAll('.checklist-text')
    await textareas[0].trigger('keyup.backspace')
    expect(wrapper.emitted('remove-task')).toBeFalsy()
  })

  it('shows frame info when entry has a frame', () => {
    const frames = wrapper.findAll('.frame')
    expect(frames).toHaveLength(1)
    expect(frames[0].text()).toContain('v2')
  })

  it('emits time-code-clicked when frame span is clicked', async () => {
    const frame = wrapper.find('.frame')
    await frame.trigger('click')
    expect(wrapper.emitted('time-code-clicked')).toBeTruthy()
    expect(wrapper.emitted('time-code-clicked')[0][0]).toMatchObject({
      frame: 10,
      revision: 2
    })
  })

  it('does not show clock icon when isMoviePreview is false', () => {
    const clocks = wrapper.findAll('.clock')
    expect(clocks).toHaveLength(0)
  })

  it('shows clock icons when isMoviePreview is true', () => {
    const w = mountChecklist({ isMoviePreview: true })
    const clocks = w.findAll('.clock')
    expect(clocks).toHaveLength(3)
  })
})
