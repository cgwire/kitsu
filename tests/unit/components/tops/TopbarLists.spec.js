import {
  BoxesIcon,
  CalendarIcon,
  HandCoinsIcon,
  ImageIcon,
  InfoIcon,
  SettingsIcon,
  UsersIcon
} from '@lucide/vue'
import { RouterLinkStub, shallowMount } from '@vue/test-utils'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import '@/lib/auth'

import TopbarEpisodeList from '@/components/tops/TopbarEpisodeList.vue'
import TopbarProductionList from '@/components/tops/TopbarProductionList.vue'
import TopbarSectionList from '@/components/tops/TopbarSectionList.vue'
import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

// useRoute reads this object, so each mount sets the query it needs.
const route = vi.hoisted(() => ({ params: {}, query: {} }))

vi.mock('vue-router', async importOriginal => ({
  ...(await importOriginal()),
  useRoute: () => route
}))

const production = { id: 'production-1', production_type: 'tvshow' }

describe('TopbarEpisodeList', () => {
  const episodeGroups = [
    {
      name: '',
      episodeList: [
        { label: 'All assets', value: 'all' },
        { label: 'All shots', value: 'all', query: { for_entity: 'shot' } },
        {
          label: 'All episodes',
          value: 'all',
          query: { for_entity: 'episode' }
        },
        { label: 'Main pack', value: 'main' }
      ]
    }
  ]

  const mountWith = query => {
    route.query = query
    return shallowMount(TopbarEpisodeList, {
      global: {
        plugins: [createStore({ getters: { currentProduction: () => production } })],
        // The episode dropdown stays closed, so router-link never renders,
        // yet Vue still resolves it at the top of the render fn.
        stubs: { RouterLink: true }
      },
      props: { episodeGroups, episodeId: 'all', section: 'playlists' }
    })
  }

  it('labels the all pseudo-episode from the route query', () => {
    expect(mountWith({}).vm.episodeLabel).toBe('All assets')
    expect(mountWith({ for_entity: 'shot' }).vm.episodeLabel).toBe('All shots')
    expect(mountWith({ for_entity: 'episode' }).vm.episodeLabel).toBe(
      'All episodes'
    )
  })

  it('carries the option query into the episode path', () => {
    const wrapper = mountWith({})
    const [allAssets, allShots, allEpisodes] = episodeGroups[0].episodeList
    expect(wrapper.vm.getEpisodePath(allAssets).query).toBeUndefined()
    expect(wrapper.vm.getEpisodePath(allShots)).toMatchObject({
      params: { production_id: 'production-1', episode_id: 'all' },
      query: { for_entity: 'shot' }
    })
    expect(wrapper.vm.getEpisodePath(allEpisodes)).toMatchObject({
      params: { production_id: 'production-1', episode_id: 'all' },
      query: { for_entity: 'episode' }
    })
  })
})

describe('TopbarProductionList', () => {
  const otherProduction = { id: 'production-2', production_type: 'short' }

  const linkTo = (section, query) => {
    route.query = query
    const wrapper = shallowMount(TopbarProductionList, {
      global: {
        plugins: [createStore({ getters: { currentProduction: () => production } })],
        stubs: { RouterLink: RouterLinkStub }
      },
      props: { productionList: [production, otherProduction], section }
    })
    return wrapper.findAllComponents(RouterLinkStub)[1].props('to')
  }

  it('keeps the tab of the settings from one production to another', () => {
    const query = { tab: 'taskTypes', section: 'shots' }

    expect(linkTo('production-settings', query)).toEqual({
      name: 'production-settings',
      params: { production_id: 'production-2' },
      query
    })
  })

  it('drops the query of the other pages, about the production left', () => {
    const query = { search: 'bob', task_id: 'task-1' }

    expect(linkTo('assets', query).query).toEqual({ search: '' })
    expect(linkTo('team', query).query).toBeUndefined()
  })
})

describe('TopbarSectionList', () => {
  const playlists = { value: 'playlists', label: 'Playlists' }

  const mountWith = (section, query = {}, sectionList = [playlists]) => {
    route.query = query
    return shallowMount(TopbarSectionList, {
      global: {
        plugins: [
          createStore({
            getters: {
              currentProduction: () => production
            },
            actions: {
              setCurrentSection: () => {},
              setLastProductionScreen: () => {}
            }
          })
        ],
        // The section dropdown stays closed, so router-link never renders,
        // yet Vue still resolves it at the top of the render fn.
        stubs: { RouterLink: true }
      },
      props: { sectionList, section, episodeId: 'all' }
    })
  }

  it('keeps the shot side when going from all shots to the playlists', () => {
    expect(mountWith('shots').vm.getSectionPath(playlists)).toMatchObject({
      params: { episode_id: 'all' },
      query: { for_entity: 'shot' }
    })
    expect(
      mountWith('playlists', { for_entity: 'shot' }).vm.getSectionPath(
        playlists
      ).query
    ).toEqual({ for_entity: 'shot' })
  })

  it('keeps the episode side when going from all episodes back to the playlists', () => {
    expect(
      mountWith('playlists', { for_entity: 'episode' }).vm.getSectionPath(
        playlists
      ).query
    ).toEqual({ for_entity: 'episode' })
  })

  it('lands on all assets from the asset side', () => {
    expect(mountWith('assets').vm.getSectionPath(playlists).query).toBeUndefined()
  })

  it.each([
    ['assets', BoxesIcon],
    ['brief', InfoIcon],
    ['budget', HandCoinsIcon],
    ['concepts', ImageIcon],
    ['production-settings', SettingsIcon],
    ['schedule', CalendarIcon],
    ['team', UsersIcon]
  ])('draws the %s section with its Lucide icon', async (value, icon) => {
    const wrapper = mountWith(value, {}, [{ value, label: value }])
    await nextTick()

    expect(wrapper.findComponent(icon).exists()).toBe(true)
    expect(wrapper.findComponent(KitsuIcon).exists()).toBe(false)
  })

  it('draws the shots section with its Kitsu icon', async () => {
    const wrapper = mountWith('shots', {}, [{ value: 'shots', label: 'Shots' }])
    await nextTick()

    expect(wrapper.findComponent(KitsuIcon).props('name')).toBe('shots')
  })
})
