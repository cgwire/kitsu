import { shallowMount } from '@vue/test-utils'

import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import RevisionTabs from '@/components/widgets/RevisionTabs.vue'

describe('RevisionTabs', () => {
  const mountTabs = (revisions, modelValue) =>
    shallowMount(RevisionTabs, {
      props: {
        modelValue,
        options: revisions.map(revision => ({
          label: `v${revision}`,
          value: `preview-${revision}`,
          validation_status: revision === 2 ? 'validated' : 'neutral'
        }))
      },
      global: { mocks: { $t: key => key } }
    })

  const labels = (wrapper, selector = '.revision-tab') =>
    wrapper.findAll(selector).map(tab => tab.text())

  const menu = wrapper => wrapper.findComponent(ComboboxStyled)

  it('shows a tab for each of a few revisions, without a menu', () => {
    const wrapper = mountTabs([4, 3, 2, 1], 'preview-3')
    expect(labels(wrapper)).toEqual(['v4', 'v3', 'v2', 'v1'])
    expect(labels(wrapper, '[aria-pressed="true"]')).toEqual(['v3'])
    expect(menu(wrapper).exists()).toBe(false)
  })

  it('marks the validated revisions', () => {
    const wrapper = mountTabs([3, 2, 1], 'preview-3')
    const marked = wrapper
      .findAll('.revision-tab')
      .filter(tab => tab.find('.validated-mark').exists())
    expect(marked.map(tab => tab.text())).toEqual(['v2'])
  })

  it('picks a revision from its tab', async () => {
    const wrapper = mountTabs([2, 1], 'preview-2')
    await wrapper.findAll('.revision-tab')[1].trigger('click')
    expect(wrapper.emitted('update:model-value')).toEqual([['preview-1']])
  })

  it('lists every revision in the menu beyond four', () => {
    const wrapper = mountTabs([6, 5, 4, 3, 2, 1], 'preview-6')
    expect(labels(wrapper)).toEqual(['v6', 'v5', 'v4', 'v3'])
    expect(menu(wrapper).props('options')).toHaveLength(6)

    menu(wrapper).vm.$emit('update:model-value', 'preview-1')
    expect(wrapper.emitted('update:model-value')).toEqual([['preview-1']])
  })

  it('gives the last tab to the older revision it shows', () => {
    const wrapper = mountTabs([6, 5, 4, 3, 2, 1], 'preview-1')
    expect(labels(wrapper)).toEqual(['v6', 'v5', 'v4', 'v1'])
    expect(labels(wrapper, '[aria-pressed="true"]')).toEqual(['v1'])
  })
})
