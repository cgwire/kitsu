import { flushPromises, RouterLinkStub, shallowMount } from '@vue/test-utils'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
vi.mock('@/composables/tours/productions', () => ({
  useOpenProductionsTour: vi.fn()
}))

import OpenProductions from '@/components/pages/OpenProductions.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ProductionOverview from '@/components/widgets/ProductionOverview.vue'
import SearchField from '@/components/widgets/SearchField.vue'

const page = { template: '<div />' }
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: page },
    { name: 'new-production', path: '/productions/new', component: page },
    { name: 'playlists', path: '/productions/:production_id/playlists', component: page },
    { name: 'assets', path: '/productions/:production_id/assets', component: page }
  ]
})

const productions = [
  { id: 'production-1', name: 'Wing It', production_type: 'featurefilm' },
  { id: 'production-2', name: 'Agent 327', production_type: 'featurefilm' }
]

const mountPage = async ({
  isAdmin = false,
  isClient = false,
  isVendor = false,
  lastProductionRoute = { name: 'open-productions' },
  lastProductionViewed = null,
  storeProductionViewed = null,
  mainConfig = ref({ is_self_hosted: false }),
  openProductions = ref(productions),
  accessError = ref(null),
  dateFormat = 'YYYY-MM-DD',
  failing = []
} = {}) => {
  const store = createStore({
    getters: {
      dateFormat: () => dateFormat,
      isCurrentUserAdmin: () => isAdmin,
      isCurrentUserClient: () => isClient,
      isCurrentUserManager: () => !isClient,
      isCurrentUserVendor: () => isVendor,
      lastProductionRoute: () => lastProductionRoute,
      lastProductionScreen: () => 'assets',
      lastProductionViewed: () => storeProductionViewed,
      mainConfig: () => mainConfig.value,
      openProductions: () => openProductions.value,
      organisation: () => ({ name: 'Doudou Corp' }),
      productionAccessError: () => accessError.value
    }
  })
  store.dispatch = vi.fn((type, payload) => {
    if (type === 'setProductionAccessError') {
      accessError.value = payload
      return Promise.resolve()
    }
    return failing.includes(payload.id)
      ? Promise.reject(new Error('down'))
      : Promise.resolve({
          entities: [{ id: `shot-of-${payload.id}` }],
          playlists: [{ id: `playlist-of-${payload.id}` }]
        })
  })
  if (lastProductionViewed) {
    localStorage.setItem('open-productions:last-viewed', lastProductionViewed)
  }
  const wrapper = shallowMount(OpenProductions, {
    global: {
      plugins: [router, store],
      directives: { focus: () => {} },
      stubs: { RouterLink: RouterLinkStub }
    }
  })
  await flushPromises()
  return { store, wrapper }
}

describe('OpenProductions', () => {
  afterEach(() => {
    localStorage.removeItem('open-productions:favorites')
    localStorage.removeItem('open-productions:last-viewed')
  })

  it('gives a client one overview per production, with its data', async () => {
    const { store, wrapper } = await mountPage({ isClient: true })

    expect(store.dispatch.mock.calls).toEqual([
      ['loadProductionOverview', productions[0]],
      ['loadProductionOverview', productions[1]]
    ])
    const overviews = wrapper.findAllComponents(ProductionOverview)
    expect(overviews).toHaveLength(2)
    expect(overviews[1].props()).toMatchObject({
      production: productions[1],
      entities: [{ id: 'shot-of-production-2' }],
      playlists: [{ id: 'playlist-of-production-2' }],
      isLoading: false
    })
    expect(wrapper.find('.open-productions-list').exists()).toBe(false)
  })

  it('shows an empty overview when its load fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountPage({
      isClient: true,
      failing: ['production-2']
    })
    expect(consoleError).toHaveBeenCalledWith(new Error('down'))
    consoleError.mockRestore()
    const overviews = wrapper.findAllComponents(ProductionOverview)
    expect(overviews[0].props('isLoading')).toBe(false)
    expect(overviews[1].props()).toMatchObject({
      entities: [],
      playlists: [],
      isLoading: false
    })
  })

  it('loads an overview once per production and drops the gone ones', async () => {
    const openProductions = ref(productions)
    const { store, wrapper } = await mountPage({ isClient: true, openProductions })
    const added = { id: 'production-3', name: 'Caminandes', production_type: 'shots' }
    openProductions.value = [productions[1], added]
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledTimes(3)
    expect(store.dispatch).toHaveBeenLastCalledWith('loadProductionOverview', added)
    expect(
      wrapper.findAllComponents(ProductionOverview).map(overview => overview.props('production').id)
    ).toEqual(['production-2', 'production-3'])
    expect(wrapper.vm.overviews).toEqual({
      'production-2': expect.objectContaining({ entities: [{ id: 'shot-of-production-2' }] }),
      'production-3': expect.objectContaining({ entities: [{ id: 'shot-of-production-3' }] })
    })
  })

  it('welcomes a client until the message is closed', async () => {
    localStorage.removeItem('open-productions:client-welcome')
    const { wrapper } = await mountPage({ isClient: true })
    const welcome = wrapper.find('.client-welcome')
    expect(welcome.text()).toContain('productions.home.welcome_text')
    await welcome.find('.close-welcome').trigger('click')
    expect(wrapper.find('.client-welcome').exists()).toBe(false)
    const again = await mountPage({ isClient: true })
    expect(again.wrapper.find('.client-welcome').exists()).toBe(false)
    const studio = await mountPage()
    expect(studio.wrapper.find('.client-welcome').exists()).toBe(false)
  })

  // A production page whose production cannot be loaded sends the user
  // here: the page tells why.
  describe('production access error', () => {
    const path = '/productions/production-3/playlists'
    const accessError = reason => ref({ reason, path })

    it.each([
      ['forbidden', 'productions.home.access_forbidden'],
      ['missing', 'productions.home.access_missing']
    ])('tells why a production page sent the user home, %s', async (reason, text) => {
      const { store, wrapper } = await mountPage({
        accessError: accessError(reason)
      })

      expect(wrapper.find('[role="alert"]').text()).toBe(text)
      expect(wrapper.find('.access-error a').exists()).toBe(false)
      expect(store.dispatch).toHaveBeenCalledWith('setProductionAccessError', null)
    })

    // The way home replaced the production page in the history: Back does
    // not lead there any more.
    it('offers the page again after a failed load', async () => {
      const { wrapper } = await mountPage({
        openProductions: ref([]),
        accessError: accessError('failed')
      })

      const alert = wrapper.find('[role="alert"]')
      expect(alert.text()).toContain('productions.home.access_failed')
      const reload = wrapper.findComponent(RouterLinkStub)
      expect(reload.element.closest('[role="alert"]')).toBe(alert.element)
      expect(reload.props('to')).toBe(path)
      expect(reload.text()).toBe('main.reload')
    })

    // A screen reader announces the message alone, not the close control.
    it('keeps the close control out of the announced message', async () => {
      const { wrapper } = await mountPage({ accessError: accessError('forbidden') })

      expect(wrapper.find('.access-error .close-access-error').exists()).toBe(true)
      expect(wrapper.find('[role="alert"] .close-access-error').exists()).toBe(false)
    })

    it('tells it to a client too', async () => {
      const { wrapper } = await mountPage({
        isClient: true,
        accessError: accessError('forbidden')
      })

      expect(wrapper.find('[role="alert"]').text()).toBe(
        'productions.home.access_forbidden'
      )
    })

    it('tells it once', async () => {
      const error = accessError('forbidden')
      await mountPage({ accessError: error })

      const again = await mountPage({ accessError: error })

      expect(again.wrapper.find('.access-error').exists()).toBe(false)
    })

    it.each([
      ['Enter', 'Enter'],
      ['Space', ' ']
    ])('hides the message once closed with %s', async (name, key) => {
      const { wrapper } = await mountPage({ accessError: accessError('missing') })

      await wrapper.find('.close-access-error').trigger('keydown', { key })

      expect(wrapper.find('.access-error').exists()).toBe(false)
    })

    it('hides the message once closed', async () => {
      const { wrapper } = await mountPage({ accessError: accessError('missing') })

      await wrapper.find('.close-access-error').trigger('click')

      expect(wrapper.find('.access-error').exists()).toBe(false)
    })

    it('tells nothing on a plain visit', async () => {
      const { wrapper } = await mountPage()

      expect(wrapper.find('.access-error').exists()).toBe(false)
    })
  })

  describe('contributions', () => {
    const selfHosted = () => ref({ is_self_hosted: true })

    afterEach(() => {
      localStorage.removeItem('open-productions:contributions')
    })

    it('leaves them out of the hosted version', async () => {
      const { wrapper } = await mountPage()

      expect(wrapper.find('.social-contributions').exists()).toBe(false)
    })

    it('shows them on a self-hosted instance', async () => {
      const { wrapper } = await mountPage({ mainConfig: selfHosted() })

      expect(wrapper.find('.social-contributions').exists()).toBe(true)
    })

    it('shows them when the config comes after the page', async () => {
      const mainConfig = ref({})
      const { wrapper } = await mountPage({ mainConfig })
      expect(wrapper.find('.social-contributions').exists()).toBe(false)

      mainConfig.value = { is_self_hosted: true }
      await flushPromises()

      expect(wrapper.find('.social-contributions').exists()).toBe(true)
    })

    it('hides them for good once closed', async () => {
      const { wrapper } = await mountPage({ mainConfig: selfHosted() })

      await wrapper.find('.close-contributions').trigger('click')

      expect(wrapper.find('.social-contributions').exists()).toBe(false)
      const again = await mountPage({ mainConfig: selfHosted() })
      expect(again.wrapper.find('.social-contributions').exists()).toBe(false)
    })
  })

  it('keeps the production grid for the studio', async () => {
    const { store, wrapper } = await mountPage()

    expect(store.dispatch).not.toHaveBeenCalled()
    expect(wrapper.findAllComponents(ProductionOverview)).toHaveLength(0)
    expect(wrapper.findAll('.open-production')).toHaveLength(2)
  })

  it('names the page for screen readers only', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.find('h1').text()).toBe('productions.home.title')
    expect(wrapper.find('h1').classes()).toContain('visuallyhidden')
  })

  describe('toolbar', () => {
    const many = ref(
      [...Array(7).keys()].map(index => ({
        id: `production-${index}`,
        name: `Production ${index}`,
        production_type: 'featurefilm'
      }))
    )

    it('holds the search and the creation button, in the box', async () => {
      const { wrapper } = await mountPage({
        isAdmin: true,
        openProductions: many
      })
      const toolbar = wrapper.find('.open-productions-box .toolbar')

      expect(toolbar.findComponent(SearchField).exists()).toBe(true)
      expect(toolbar.findComponent(ButtonSimple).props('text')).toBe(
        'productions.home.create_new'
      )
    })

    it('gives the search an example', async () => {
      const { wrapper } = await mountPage({ openProductions: many })

      expect(wrapper.findComponent(SearchField).props('placeholder')).toBe(
        'main.search_example'
      )
    })

    it('keeps the search alone for who cannot create', async () => {
      const { wrapper } = await mountPage({ openProductions: many })
      const toolbar = wrapper.find('.toolbar')

      expect(toolbar.findComponent(SearchField).exists()).toBe(true)
      expect(toolbar.findComponent(ButtonSimple).exists()).toBe(false)
    })

    it('is left out when it has nothing to hold', async () => {
      const { wrapper } = await mountPage()

      expect(wrapper.find('.toolbar').exists()).toBe(false)
    })
  })

  describe('last production', () => {
    const names = wrapper =>
      wrapper.findAll('.open-production .production-name').map(name => name.text())
    const links = wrapper =>
      wrapper
        .find('.last-production')
        .findAllComponents(RouterLinkStub)
        .filter(link => link.classes('shortcut'))
        .map(link => [link.text(), link.props('to')])
    const titleLink = wrapper =>
      wrapper.find('.last-production h2').findComponent(RouterLinkStub)

    it('puts the production opened last first, out of the list', async () => {
      const { wrapper } = await mountPage({ lastProductionViewed: 'production-2' })

      expect(wrapper.find('.last-production h2').text()).toBe('Agent 327')
      expect(names(wrapper)).toEqual(['Wing It'])
    })

    it('puts the only production first, opened or not', async () => {
      const { wrapper } = await mountPage({
        openProductions: ref([productions[0]])
      })

      expect(wrapper.find('.last-production h2').text()).toBe('Wing It')
      expect(wrapper.find('.open-productions-list').exists()).toBe(false)
    })

    it('leaves the list alone when no production was opened', async () => {
      const { wrapper } = await mountPage()

      expect(wrapper.find('.last-production').exists()).toBe(false)
      expect(names(wrapper)).toEqual(['Wing It', 'Agent 327'])
    })

    it('leaves out a production that is not open any more', async () => {
      const { wrapper } = await mountPage({ lastProductionViewed: 'closed' })

      expect(wrapper.find('.last-production').exists()).toBe(false)
    })

    // The store takes the first production for the current one when the
    // app starts.
    it('leaves out the production the store selects by default', async () => {
      const { wrapper } = await mountPage({
        storeProductionViewed: 'production-1'
      })

      expect(wrapper.find('.last-production').exists()).toBe(false)
    })

    it('keeps it for the studio', async () => {
      const { wrapper } = await mountPage({
        isClient: true,
        lastProductionViewed: 'production-2'
      })

      expect(wrapper.find('.last-production').exists()).toBe(false)
    })

    it('tells what the production is made of', async () => {
      const { wrapper } = await mountPage({
        openProductions: ref([
          {
            ...productions[0],
            end_date: '2027-03-01',
            fps: '24',
            production_style: '2d',
            resolution: '1920x1080'
          }
        ])
      })

      expect(
        wrapper.findAll('.last-production dl > div').map(fact => fact.text())
      ).toEqual([
        'productions.fields.typeproductions.type.featurefilm',
        'productions.fields.styleproductions.style.2d',
        'productions.fields.fps24',
        'productions.fields.resolution1920x1080',
        'productions.fields.end_date2027-03-01'
      ])
    })

    it('writes the end date the way the user chose for dates', async () => {
      const { wrapper } = await mountPage({
        dateFormat: 'DD/MM/YYYY',
        openProductions: ref([{ ...productions[0], end_date: '2027-03-01' }])
      })

      expect(wrapper.findAll('.last-production dd').at(-1).text()).toBe(
        '01/03/2027'
      )
    })

    it('opens the production on the page left last, from its name, and on its sections', async () => {
      const lastProductionRoute = {
        name: 'breakdown',
        params: { production_id: 'production-2' }
      }
      const { wrapper } = await mountPage({
        lastProductionRoute,
        lastProductionViewed: 'production-2'
      })
      const section = name => ({
        name,
        params: { production_id: 'production-2' }
      })

      expect(titleLink(wrapper).props('to')).toEqual(lastProductionRoute)
      expect(links(wrapper)).toEqual([
        ['assets.title', { ...section('assets'), query: { search: '' } }],
        ['shots.title', { ...section('shots'), query: { search: '' } }],
        ['playlists.title', section('playlists')],
        ['schedule.title', section('schedule')],
        ['news.title', section('news-feed')]
      ])
    })

    it('opens the production from its picture too', async () => {
      const lastProductionRoute = {
        name: 'breakdown',
        params: { production_id: 'production-2' }
      }
      const { wrapper } = await mountPage({
        lastProductionRoute,
        lastProductionViewed: 'production-2'
      })
      const cover = wrapper
        .findAllComponents(RouterLinkStub)
        .find(link => link.classes('cover'))

      expect(cover.props('to')).toEqual(lastProductionRoute)
      expect(cover.attributes('title')).toBe(
        'productions.creation.open_production'
      )
    })

    it('gives the shadow of the initial the color of the production, not the one of a picture', async () => {
      const panelStyle = async production => {
        const { wrapper } = await mountPage({
          openProductions: ref([production])
        })
        return wrapper.find('.last-production').attributes('style') || ''
      }

      expect(await panelStyle(productions[0])).toContain('--production-color')
      expect(
        await panelStyle({ ...productions[0], has_avatar: true })
      ).not.toContain('--production-color')
    })

    it('opens it on its home page when the page left last is of another one', async () => {
      const { wrapper } = await mountPage({
        lastProductionRoute: {
          name: 'breakdown',
          params: { production_id: 'production-1' }
        },
        lastProductionViewed: 'production-2'
      })

      expect(titleLink(wrapper).props('to')).toMatchObject({
        name: 'assets',
        params: { production_id: 'production-2' }
      })
    })

    it('offers the sections its type and the role of the user allow', async () => {
      const { wrapper } = await mountPage({
        isVendor: true,
        openProductions: ref([
          { id: 'production-3', name: 'Props', production_type: 'assets' }
        ])
      })

      expect(links(wrapper).map(([text]) => text)).toEqual(['assets.title'])
    })

    it('opens the sections of a TV show on its first episode', async () => {
      const { wrapper } = await mountPage({
        openProductions: ref([
          {
            id: 'production-4',
            name: 'Caminandes',
            production_type: 'tvshow',
            first_episode_id: 'episode-1'
          }
        ])
      })

      expect(links(wrapper)[1]).toEqual([
        'shots.title',
        {
          name: 'episode-shots',
          params: { production_id: 'production-4', episode_id: 'episode-1' },
          query: { search: '' }
        }
      ])
    })
  })

  describe('favorites', () => {
    const names = wrapper =>
      wrapper.findAll('.open-production .production-name').map(name => name.text())
    const three = () =>
      ref([
        ...productions,
        { id: 'production-3', name: 'Caminandes', production_type: 'shots' }
      ])

    it('lists a favorite first, and keeps it over a reload', async () => {
      const { wrapper } = await mountPage({ openProductions: three() })
      const favorite = wrapper.findAll('.open-production .favorite')[2]
      expect(favorite.attributes('aria-pressed')).toBe('false')
      expect(favorite.attributes('title')).toBe('productions.home.favorite')

      await favorite.trigger('click')

      expect(names(wrapper)).toEqual(['Caminandes', 'Wing It', 'Agent 327'])
      expect(
        wrapper.find('.open-production .favorite').attributes('aria-pressed')
      ).toBe('true')
      const again = await mountPage({ openProductions: three() })
      expect(names(again.wrapper)).toEqual(['Caminandes', 'Wing It', 'Agent 327'])
    })

    // Above the search, which filters the productions of both panels.
    describe('panel', () => {
      const many = () =>
        ref(
          [...Array(7).keys()].map(index => ({
            id: `production-${index}`,
            name: `Production ${index}`,
            production_type: 'featurefilm'
          }))
        )
      const panelNames = (wrapper, panel) =>
        wrapper.findAll(`${panel} .production-name`).map(name => name.text())
      const mountWithFavorite = () => {
        localStorage.setItem(
          'open-productions:favorites',
          JSON.stringify(['production-3'])
        )
        return mountPage({ openProductions: many() })
      }

      it('holds the favorites, above the search and the other productions', async () => {
        const { wrapper } = await mountWithFavorite()
        const favorites = wrapper.find('.open-productions-list.is-favorites')

        expect(panelNames(wrapper, '.is-favorites')).toEqual(['Production 3'])
        expect(panelNames(wrapper, '.is-others')).toHaveLength(6)
        expect(favorites.element.nextElementSibling.classList).toContain('toolbar')
      })

      it('is left out when there is no favorite', async () => {
        const { wrapper } = await mountPage({ openProductions: many() })

        expect(wrapper.find('.is-favorites').exists()).toBe(false)
        expect(panelNames(wrapper, '.is-others')).toHaveLength(7)
      })

      it('follows the search, which tells when it finds nothing at all', async () => {
        const { wrapper } = await mountWithFavorite()
        const search = wrapper.findComponent(SearchField)
        expect(wrapper.find('.no-result').exists()).toBe(false)

        await search.vm.$emit('change', '3')
        expect(panelNames(wrapper, '.is-favorites')).toEqual(['Production 3'])
        expect(wrapper.find('.is-others').exists()).toBe(false)

        await search.vm.$emit('change', '4')
        expect(wrapper.find('.is-favorites').exists()).toBe(false)
        expect(panelNames(wrapper, '.is-others')).toEqual(['Production 4'])

        await search.vm.$emit('change', 'zzz')
        expect(wrapper.find('.is-favorites').exists()).toBe(false)
        expect(wrapper.find('.is-others .no-result').exists()).toBe(true)
      })
    })

    it('gives the production back its place once it is one no more', async () => {
      localStorage.setItem(
        'open-productions:favorites',
        JSON.stringify(['production-3'])
      )
      const { wrapper } = await mountPage({ openProductions: three() })

      await wrapper.find('.open-production .favorite').trigger('click')

      expect(names(wrapper)).toEqual(['Wing It', 'Agent 327', 'Caminandes'])
      expect(localStorage.getItem('open-productions:favorites')).toBe('[]')
    })

    it('marks the production put first too', async () => {
      const { wrapper } = await mountPage({ lastProductionViewed: 'production-2' })
      const favorite = wrapper.find('.last-production .favorite')

      await favorite.trigger('click')

      expect(favorite.attributes('aria-pressed')).toBe('true')
      expect(localStorage.getItem('open-productions:favorites')).toBe(
        '["production-2"]'
      )
    })

    it('reads a storage that holds something else as no favorite', async () => {
      localStorage.setItem('open-productions:favorites', '{"a":1}')

      const { wrapper } = await mountPage()

      expect(names(wrapper)).toEqual(['Wing It', 'Agent 327'])
    })
  })
})
