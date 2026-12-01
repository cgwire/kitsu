import { mount } from '@vue/test-utils'

import PlayerComparisonBar from '@/components/players/bars/PlayerComparisonBar.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'

const mountBar = (props = {}) =>
  mount(PlayerComparisonBar, {
    props: {
      isComparing: true,
      isComparisonEnabled: true,
      taskTypeOptions: [{ label: 'Animation', value: 'tt-anim' }],
      ...props
    },
    global: {
      stubs: { Combobox: true }
    }
  })

describe('players/PlayerComparisonBar', () => {
  describe('compare toggle', () => {
    const hasToggle = wrapper =>
      wrapper
        .findAllComponents(ButtonSimple)
        .some(button => button.props('icon') === 'compare')

    it('shows with something to compare', () => {
      const wrapper = mountBar({ isComparing: false })
      expect(hasToggle(wrapper)).toBe(true)
    })

    it('is hidden with nothing to compare', () => {
      const wrapper = mountBar({ isComparing: false, taskTypeOptions: [] })
      expect(hasToggle(wrapper)).toBe(false)
    })

    // The revisions of another shot or asset may still load, or fail to.
    it('stays while comparing with nothing to compare', () => {
      const wrapper = mountBar({ isComparing: true, taskTypeOptions: [] })
      expect(hasToggle(wrapper)).toBe(true)
    })
  })

  // Opt-in pickers: a consumer that does not bind them gets the task type
  // alone.
  describe('revision and mode pickers', () => {
    const combos = wrapper =>
      wrapper.findAll('combobox-stub').map(combo => combo.classes().join(' '))

    it('shows them to the consumer binding them', () => {
      const wrapper = mountBar({ comparisonMode: 'sidebyside', previewToCompareId: null })
      expect(combos(wrapper)).toHaveLength(3)
    })

    it('keeps them from a consumer not binding them', () => {
      const wrapper = mountBar()
      expect(combos(wrapper)).toHaveLength(1)
    })
  })

  describe('comparison picture picker', () => {
    // The players send 0 when the compared revision has no previews array.
    it.each([0, 1])(
      'is hidden when the compared revision has %s picture',
      comparisonPreviewLength => {
        const wrapper = mountBar({ comparisonPreviewLength })
        expect(wrapper.find('.comparison-list').exists()).toBe(false)
      }
    )

    it('is hidden when not comparing', () => {
      const wrapper = mountBar({
        isComparing: false,
        comparisonPreviewLength: 3
      })
      expect(wrapper.find('.comparison-list').exists()).toBe(false)
    })

    it('shows the position when the compared revision has several pictures', () => {
      const wrapper = mountBar({
        comparisonPreviewIndex: 1,
        comparisonPreviewLength: 3
      })
      const index = wrapper.find('.comparison-index')
      expect(index.exists()).toBe(true)
      expect(index.text().replace(/\s+/g, ' ')).toBe('2 / 3')
    })

    // Split on two lines, the position would not overflow the bar of the
    // playlist player, which would then keep its time shown.
    it('keeps the position on one line', () => {
      const wrapper = mountBar({ comparisonPreviewLength: 3 })
      expect(wrapper.get('.comparison-index').classes()).toContain('nowrap')
    })

    it('emits previous/next comparison events on arrow clicks', async () => {
      const wrapper = mountBar({ comparisonPreviewLength: 3 })
      const buttons = wrapper.findAll('.comparison-list button')
      expect(buttons).toHaveLength(2)
      await buttons[0].trigger('click')
      await buttons[1].trigger('click')
      expect(wrapper.emitted('previous-comparison-clicked')).toHaveLength(1)
      expect(wrapper.emitted('next-comparison-clicked')).toHaveLength(1)
    })
  })
})
