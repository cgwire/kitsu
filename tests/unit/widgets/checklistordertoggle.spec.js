import { shallowMount } from '@vue/test-utils'

import { useChecklistOrder } from '@/composables/checklistOrder'

import ChecklistOrderToggle from '@/components/widgets/ChecklistOrderToggle.vue'

const note = (text, frame = -1) => ({ text, frame, revision: 1 })

const mountToggle = checklist =>
  shallowMount(ChecklistOrderToggle, { props: { checklist } })

describe('ChecklistOrderToggle', () => {
  const { isFrameOrder } = useChecklistOrder()

  afterEach(() => {
    isFrameOrder.value = false
    localStorage.removeItem('comments:checklist-frame-order')
  })

  it('hides on a checklist with no notes to sort by frame', () => {
    expect(mountToggle([note('Pose'), note('Blink')]).find('button').exists()).toBe(
      false
    )
    expect(mountToggle([note('Pose', 12), note('Blink')]).find('button').exists()).toBe(
      true
    )
  })

  // One choice for every checklist on screen, kept for the next visit.
  it('turns the order by frame on and off, and remembers it', async () => {
    const button = mountToggle([note('Pose', 12), note('Blink')]).find('button')
    expect(button.attributes('aria-pressed')).toBe('false')

    await button.trigger('click')

    expect(isFrameOrder.value).toBe(true)
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(localStorage.getItem('comments:checklist-frame-order')).toBe('true')

    await button.trigger('click')

    expect(isFrameOrder.value).toBe(false)
    expect(localStorage.getItem('comments:checklist-frame-order')).toBe('false')
  })
})
