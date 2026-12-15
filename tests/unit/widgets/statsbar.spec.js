import { shallowMount } from '@vue/test-utils'

import StatsBar from '@/components/widgets/StatsBar.vue'

const data = [
  ['done', 3, 'green', true],
  ['todo', 0, 'grey', false],
  ['wip', 1, 'blue', false]
]

const mountBar = (props = {}) => shallowMount(StatsBar, { props: { data, ...props } })

describe('StatsBar', () => {
  it('draws one segment per status holding a value, sized by that value', () => {
    const segments = mountBar().findAll('.segment')
    expect(segments.map(segment => segment.element.style.flexGrow)).toEqual([
      '3',
      '1'
    ])
    expect(
      segments.map(segment => segment.element.style.backgroundColor)
    ).toEqual(['green', 'blue'])
  })

  it('draws the done statuses first and the default status last, left as empty track', () => {
    const segments = mountBar({
      data: [
        ['ready', 1, 'orange', false],
        ['todo', 4, '#6F727A', false],
        ['wip', 2, 'blue', false],
        ['zdone', 3, 'green', true]
      ]
    }).findAll('.segment')
    expect(segments.map(segment => segment.attributes('title'))).toEqual([
      'zdone: 3 (30%)',
      'ready: 1 (10%)',
      'wip: 2 (20%)',
      'todo: 4 (40%)'
    ])
    expect(segments.map(segment => segment.classes('empty'))).toEqual([
      false,
      false,
      false,
      true
    ])
    expect(segments[3].element.style.backgroundColor).toBe('')
  })

  it('details each segment on hover', () => {
    const segments = mountBar().findAll('.segment')
    expect(segments.map(segment => segment.attributes('title'))).toEqual([
      'done: 3 (75%)',
      'wip: 1 (25%)'
    ])
  })

  it('describes the whole split to assistive technologies', () => {
    expect(mountBar().find('[role="img"]').attributes('aria-label')).toBe(
      'done: 3 (75%), wip: 1 (25%)'
    )
  })

  // In the header of a group of a list, a column wide: the bar alone.
  it('leaves the share out of a compact bar', () => {
    const wrapper = mountBar({ compact: true })
    expect(wrapper.findAll('.segment')).toHaveLength(2)
    expect(wrapper.find('.done-share').exists()).toBe(false)
  })

  it('writes the share of done statuses under the bar, as validated', () => {
    const share = mountBar().find('.done-share')
    expect(share.find('.done-value').text()).toBe('75%')
    expect(share.text()).toBe('75% statistics.validated')
  })

  it('reads 100% and 0% only for a full and an empty share', () => {
    const wrapper = mountBar({
      data: [
        ['done', 249, 'green', true],
        ['retake', 1, 'red', false]
      ]
    })
    expect(wrapper.find('.done-value').text()).toBe('99%')
    expect(
      wrapper.findAll('.segment').map(segment => segment.attributes('title'))
    ).toEqual(['done: 249 (99%)', 'retake: 1 (1%)'])
  })

  it('draws nothing when there is no value', () => {
    const wrapper = mountBar({ data: [['todo', 0, 'grey', false]] })
    expect(wrapper.find('.bar').exists()).toBe(false)
  })
})
