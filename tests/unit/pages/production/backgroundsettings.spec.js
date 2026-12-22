import { RouterLinkStub, shallowMount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createStore } from 'vuex'

import BackgroundSettings from '@/components/pages/production/BackgroundSettings.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'

describe('BackgroundSettings', () => {
  const background = { id: 'background-1', name: 'Studio grey' }

  const mountSettings = (props, isAdmin = false) =>
    shallowMount(BackgroundSettings, {
      global: {
        plugins: [
          createStore({ getters: { isCurrentUserAdmin: () => isAdmin } })
        ],
        stubs: { EmptySection: false, RouterLink: RouterLinkStub }
      },
      props
    })

  // The settings block no longer scrolls, so that it does not cut the
  // combobox lists: a table wider than the block scrolls on its own.
  it('puts the table in a scroll wrapper', () => {
    const wrapper = mountSettings({
      backgrounds: [background],
      allBackgrounds: [background]
    })

    expect(wrapper.find('.datatable-wrapper > table.datatable').exists()).toBe(
      true
    )
  })

  it('points at the list above when no background is linked', () => {
    const wrapper = mountSettings({ allBackgrounds: [background] }, true)
    const empty = wrapper.findComponent(EmptySection)

    expect(empty.props('text')).toBe('settings.production.empty_backgrounds')
    expect(empty.findComponent(RouterLinkStub).exists()).toBe(false)
  })

  describe('when the studio has no background', () => {
    it('says so, with no list to point at', () => {
      const wrapper = mountSettings({})
      const empty = wrapper.findComponent(EmptySection)

      expect(wrapper.findComponent({ name: 'Combobox' }).exists()).toBe(false)
      expect(empty.props('text')).toBe('backgrounds.no_background')
      expect(empty.findComponent(RouterLinkStub).exists()).toBe(false)
    })

    it('sends an admin to the page that adds them', () => {
      const link = mountSettings({}, true).findComponent(RouterLinkStub)

      expect(link.props('to')).toEqual({ name: 'backgrounds' })
      expect(link.text()).toBe('backgrounds.title')
    })
  })
})
