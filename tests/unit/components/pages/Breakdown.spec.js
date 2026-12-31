import { flushPromises, shallowMount } from '@vue/test-utils'
import { vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
// Keys with their parameters, as the $t of the templates below.
vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key)
  })
}))
// The route follows the pushes of the page, as the router would: the page
// watches the search of the URL it writes itself.
const routeHolder = vi.hoisted(() => ({ route: null }))
vi.mock('vue-router', () => ({
  useRoute: () => routeHolder.route,
  useRouter: () => {
    // A named route without a query drops the one of the page.
    const go = location => {
      if (location.query || location.name) {
        routeHolder.route.query = location.query ?? {}
      }
      return Promise.resolve()
    }
    return { push: go, replace: go }
  }
}))
vi.mock('@/lib/preferences', () => ({
  default: {
    getBoolPreference: vi.fn(() => false),
    getPreference: vi.fn(() => null),
    setPreference: vi.fn()
  }
}))

import csv from '@/lib/csv'
import preferences from '@/lib/preferences'

import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import EditLabelModal from '@/components/modals/EditLabelModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import Breakdown from '@/components/pages/Breakdown.vue'
import BreakdownSkeleton from '@/components/pages/breakdown/BreakdownSkeleton.vue'
import ShotLine from '@/components/pages/breakdown/ShotLine.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'
import TableMetadataSelectorMenu from '@/components/widgets/TableMetadataSelectorMenu.vue'

import { BrokenFileReader, GoneFileReader } from '../../fixtures/file-reader'
import { importModalStub } from '../../fixtures/import-modal'
import { buildRefusal } from '../../fixtures/refusal'
import { buildSearchQueryListStub } from '../../fixtures/search-query-list'

const production = { id: 'p1', production_type: 'tvshow' }

// The page is mounted on a store whose scope (production, episode) the tests
// move from inside the load actions, as the topbar does during a real load.
beforeEach(() => {
  routeHolder.route = reactive({ params: {}, query: {}, path: '/' })
})

const mountPage = ({
  state = {},
  actions = {},
  getters = {},
  stubs = {},
  mixins = []
} = {}) => {
  const storeActions = {
    addAssetToCasting: vi.fn(),
    castAsset: vi.fn(() => Promise.resolve()),
    displayMoreAssets: vi.fn(),
    loadAssets: vi.fn(() => Promise.resolve()),
    loadEpisodes: vi.fn(() => Promise.resolve()),
    loadSequences: vi.fn(() => Promise.resolve()),
    loadShots: vi.fn(() => Promise.resolve()),
    removeAssetFromCasting: vi.fn(),
    setCastingAssetType: vi.fn(),
    setCastingAssetTypes: vi.fn(),
    setCastingEpisode: vi.fn(),
    setCastingForProductionEpisodes: vi.fn(),
    setCastingSequence: vi.fn(),
    setLastProductionScreen: vi.fn(),
    ...actions
  }
  const store = createStore({
    state: () => ({
      casting: {},
      currentEpisode: { id: 'ep-a' },
      currentProduction: production,
      isTVShow: true,
      ...state
    }),
    getters: {
      assetMetadataDescriptors: () => [],
      assetTypeMap: () => new Map(),
      assetsByType: () => [],
      breakdownSearchFilterGroups: () => [],
      breakdownSearchQueries: () => [],
      casting: state => state.casting,
      castingAssetTypeAssets: () => [],
      castingAssetTypesOptions: () => [],
      castingByType: () => ({}),
      castingEpisodes: () => [],
      castingSequenceShots: () => [],
      castingSequencesOptions: () => [],
      currentEpisode: state => state.currentEpisode,
      currentProduction: state => state.currentProduction,
      departmentMap: () => new Map(),
      displayedAssets: () => [],
      displayedSequences: () => [],
      episodes: () => [],
      getTaskTypePriority: () => () => 1,
      isAssetsLoading: () => false,
      isCurrentUserProductionManager: () => true,
      isFrameIn: () => false,
      isFrameOut: () => false,
      isFrames: () => false,
      isShowInfosBreakdown: () => false,
      isTVShow: state => state.isTVShow,
      productionShotTaskTypes: () => [],
      sequenceMap: () => new Map(),
      shotMetadataDescriptors: () => [],
      ...getters
    },
    actions: storeActions
  })
  const wrapper = shallowMount(Breakdown, {
    global: {
      plugins: [store],
      config: {
        globalProperties: { $socket: { on: vi.fn(), off: vi.fn() } }
      },
      // Keys with their parameters: the counts of a plural show in the text.
      mocks: {
        $t: (key, params) =>
          params ? `${key} ${JSON.stringify(params)}` : key
      },
      mixins,
      // The page drives its search field through a ref.
      stubs: {
        PanelLayout: false,
        SearchField: {
          name: 'SearchField',
          template: '<div />',
          methods: { getValue: () => '', setValue: () => {} }
        },
        ...stubs
      }
    }
  })
  return { wrapper, store, actions: storeActions }
}

// Moves the scope of the store and lets the page watchers see it, as they
// would between two steps of a real load.
const moveScope = async (store, scope) => {
  Object.assign(store.state, scope)
  await nextTick()
}

describe('Breakdown page, panel layout', () => {
  test('lays its toolbar, its casting and its asset picker out in panels', async () => {
    const { wrapper } = mountPage()
    await flushPromises()

    expect(wrapper.find('.filters-panel .casting-toolbar').exists()).toBe(true)
    expect(wrapper.find('.list-panel .casting-list').exists()).toBe(true)
    expect(wrapper.find('.side-column .assets-column').exists()).toBe(true)
    // a tablet shows and hides the picker with the handle of the layout
    expect(wrapper.find('.breakdown').classes()).toContain('side-drawer')
    expect(wrapper.find('.side-handle').exists()).toBe(true)
    wrapper.unmount()
  })

  // on a phone the casting type, the sequence and a funnel take the first
  // line, the line filter and the view buttons unfold under them
  test('folds its toolbar behind a funnel on a phone', async () => {
    const { wrapper } = mountPage()
    await flushPromises()

    const panel = wrapper.find('.filters-panel')
    expect(panel.classes()).toContain('phone-fold')
    expect(panel.find('.phone-toggle').exists()).toBe(true)
    // a tablet folds it too, and keeps the undo a phone hides
    expect(panel.classes()).toContain('tablet-fold')
    expect(
      panel.findAll('.phone-keep').map(kept => kept.classes('desktop-only'))
    ).toEqual([false, true])
    // with the ready for filter and the three view buttons on its first line
    expect(panel.findAll('.tablet-keep')).toHaveLength(4)
    expect(panel.findAll('.phone-lead')).toHaveLength(1)
    expect(wrapper.findComponent({ name: 'PanelLayout' }).props('phoneFoldCount')).toBe(0)
    wrapper.unmount()
  })

  test('counts the line filter on the funnel of a phone', async () => {
    routeHolder.route.query = { lines: 'empty' }
    const { wrapper } = mountPage()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'PanelLayout' }).props('phoneFoldCount')).toBe(1)
    wrapper.unmount()
  })

  // a tablet folds the asset search too, which a phone does not show
  test('counts the asset search on the funnel of a tablet', async () => {
    const countAt = async queries => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: queries.includes(query),
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      routeHolder.route.query = { asset: 'cat' }
      const { wrapper } = mountPage()
      await flushPromises()
      const count = wrapper
        .findComponent({ name: 'PanelLayout' })
        .props('phoneFoldCount')
      wrapper.unmount()
      vi.unstubAllGlobals()
      return count
    }

    expect(await countAt(['(max-width: 1024px)'])).toBe(1)
    expect(await countAt(['(max-width: 1024px)', '(max-width: 768px)'])).toBe(0)
  })

  test('keeps the asset picker for the managers', async () => {
    const { wrapper } = mountPage({
      getters: { isCurrentUserProductionManager: () => false }
    })
    await flushPromises()

    expect(wrapper.find('.side-column').exists()).toBe(false)
    wrapper.unmount()
  })
})

// The load races are covered by the spec of useBreakdownLoader.
describe('Breakdown page, loading', () => {
  test('loads on mount, without delay, and fills the page once loaded', async () => {
    const { wrapper, actions } = mountPage()

    await flushPromises()

    expect(actions.loadAssets).toHaveBeenCalledTimes(1)
    expect(actions.setCastingSequence.mock.calls[0][1]).toBe('all')
    expect(wrapper.vm.episodeId).toBe('ep-a')
    expect(wrapper.vm.isLoading).toBe(false)
  })

  // The frame of the casting stays: the lines take the place of the skeleton
  // without moving the page.
  test('draws the casting and the asset picker as skeletons while it loads', async () => {
    let finishLoad
    const { wrapper } = mountPage({
      actions: {
        loadAssets: vi.fn(
          () => new Promise(resolve => (finishLoad = resolve))
        )
      }
    })
    await flushPromises()

    const casting = wrapper
      .find('.list-panel .casting-list')
      .findComponent(BreakdownSkeleton)
    const picker = wrapper
      .find('.side-column .assets-column')
      .findComponent(BreakdownSkeleton)
    expect(casting.props()).toMatchObject({ variant: 'casting', nameWidth: 250 })
    expect(picker.props('variant')).toBe('picker')
    expect(wrapper.find('.shot-lines').exists()).toBe(false)

    finishLoad()
    await flushPromises()

    expect(wrapper.findComponent(BreakdownSkeleton).exists()).toBe(false)
    expect(wrapper.find('.casting-list .shot-lines').exists()).toBe(true)
    wrapper.unmount()
  })

  test('shows an error in place of a casting Zou refuses', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failure = buildRefusal(502)
    const { wrapper } = mountPage({
      actions: { loadSequences: vi.fn(() => Promise.reject(failure)) }
    })
    await flushPromises()

    const info = wrapper.find('.casting-list').findComponent(TableInfo)
    expect(info.props()).toMatchObject({ isError: true, isLoading: false })
    expect(wrapper.find('.shot-lines').exists()).toBe(false)
    expect(console.error.mock.calls).toEqual([[failure]])
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  // The lines are known before their casting: shown at once, they came up
  // empty, then filled.
  test('keeps the lines under their skeleton until their casting is there', async () => {
    let finishCasting
    const { wrapper } = mountPage({
      actions: {
        setCastingSequence: vi.fn(
          () => new Promise(resolve => (finishCasting = resolve))
        )
      }
    })
    await flushPromises()

    const skeletons = wrapper.findAllComponents(BreakdownSkeleton)
    expect(skeletons.map(skeleton => skeleton.props('variant'))).toEqual([
      'casting'
    ])
    expect(wrapper.find('.shot-lines').exists()).toBe(false)

    finishCasting()
    await flushPromises()

    expect(wrapper.findComponent(BreakdownSkeleton).exists()).toBe(false)
    expect(wrapper.find('.casting-list .shot-lines').exists()).toBe(true)
    wrapper.unmount()
  })

  // Coming from the Assets page, the store already holds the assets of its
  // episode: showing them until the production-wide load replaces them looks
  // like a list loading twice.
  test('hides the assets left by another page while it loads', async () => {
    const asset = { id: 'asset-1', name: 'Hero', asset_type_name: 'Characters' }
    const { wrapper } = mountPage({
      actions: { loadSequences: vi.fn(() => new Promise(() => {})) },
      getters: { assetsByType: () => [[asset]] }
    })
    await nextTick()

    expect(
      wrapper.findAllComponents({ name: 'AvailableAssetBlock' })
    ).toHaveLength(0)
  })

  test('reads the column widths of the production it switches to', async () => {
    const { store } = mountPage()
    await flushPromises()
    preferences.getPreference.mockClear()

    await moveScope(store, {
      currentProduction: { id: 'p2', production_type: 'tvshow' }
    })

    expect(preferences.getPreference).toHaveBeenCalled()
  })
})

describe('Breakdown page, visible columns toggle', () => {
  test('tells whether its menu is open', async () => {
    const { wrapper } = mountPage({
      getters: { isShowInfosBreakdown: () => true }
    })
    const toggle = wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('title') === 'main.column_visibility')

    expect(toggle.attributes('aria-haspopup')).toBe('dialog')
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await toggle.vm.$emit('click')

    expect(
      wrapper.findComponent(TableMetadataSelectorMenu).props('isOpen')
    ).toBe(true)
    expect(toggle.attributes('aria-expanded')).toBe('true')
  })
})

describe('Breakdown page, live casting updates', () => {
  const shots = Array.from({ length: 50 }, (_, index) => ({
    id: `shot-${index}`,
    sequence_id: 'seq-1'
  }))

  const mountLivePage = async () => {
    const mounted = mountPage({
      actions: { loadShotCasting: vi.fn() },
      getters: {
        shotMap: () => new Map(shots.map(shot => [shot.id, shot]))
      }
    })
    await flushPromises()
    mounted.wrapper.vm.sequenceId = 'seq-1'
    mounted.actions.setCastingSequence.mockClear()
    vi.useFakeTimers()
    return mounted
  }

  afterEach(() => {
    vi.useRealTimers()
  })

  test('loads the casting of the few shots another user changed', async () => {
    const { wrapper, actions } = await mountLivePage()

    wrapper.vm.onShotCastingUpdate({ shot_id: 'shot-1' })
    wrapper.vm.onShotCastingUpdate({ shot_id: 'shot-2' })
    wrapper.vm.onShotCastingUpdate({ shot_id: 'shot-2' })
    vi.runAllTimers()

    expect(actions.loadShotCasting).toHaveBeenCalledTimes(2)
    expect(actions.setCastingSequence).not.toHaveBeenCalled()
  })

  // "All" is the default view: it shows every sequence, so every shot counts.
  test('follows the shots of every sequence when all of them are displayed', async () => {
    const { wrapper, actions } = await mountLivePage()
    wrapper.vm.sequenceId = 'all'

    wrapper.vm.onShotCastingUpdate({ shot_id: 'shot-1' })
    vi.runAllTimers()

    expect(actions.loadShotCasting).toHaveBeenCalledTimes(1)
  })

  // A casting pasted on 50 shots sends 50 events: one request for the whole
  // scope instead of one per shot.
  test('loads the scope once when many shots change together', async () => {
    const { wrapper, actions } = await mountLivePage()

    shots.forEach(shot => wrapper.vm.onShotCastingUpdate({ shot_id: shot.id }))
    vi.runAllTimers()

    expect(actions.loadShotCasting).not.toHaveBeenCalled()
    expect(actions.setCastingSequence).toHaveBeenCalledTimes(1)
  })

  test('drops the pending loads when the page is left', async () => {
    const { wrapper, actions } = await mountLivePage()

    wrapper.vm.onShotCastingUpdate({ shot_id: 'shot-1' })
    wrapper.unmount()
    vi.runAllTimers()

    expect(actions.loadShotCasting).not.toHaveBeenCalled()
  })
})

describe('Breakdown page, removeOneAssetFromSelection', () => {
  // The casting map only carries the entities the API returned, so an
  // entity without any asset has no key at all: the selection is built
  // from the full entity list and can still include it.
  test('skips a selected entity that has no casting', async () => {
    const { wrapper, actions } = mountPage({
      state: {
        casting: { 'shot-a': [{ asset_id: 'asset-1', nb_occurences: 2 }] }
      }
    })
    wrapper.vm.selection = new Set(['shot-a', 'shot-b'])

    await wrapper.vm.removeOneAssetFromSelection('asset-1')

    expect(actions.removeAssetFromCasting).toHaveBeenCalledTimes(1)
    expect(actions.removeAssetFromCasting.mock.calls[0][1]).toEqual({
      entityId: 'shot-a',
      assetId: 'asset-1',
      nbOccurences: 1
    })
    expect(actions.castAsset.mock.calls[0][1]).toEqual({
      entityIds: ['shot-a'],
      assetId: 'asset-1'
    })
    expect(wrapper.vm.loading.remove).toBe(false)
  })

  test('shows the error of a failed removal in the confirmation modal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = mountPage({
      state: {
        casting: { 'shot-a': [{ asset_id: 'asset-1', nb_occurences: 2 }] }
      },
      actions: { castAsset: vi.fn(() => Promise.reject(new Error('down'))) }
    })
    wrapper.vm.selection = new Set(['shot-a'])

    await wrapper.vm.removeOneAssetFromSelection('asset-1')
    await nextTick()

    expect(wrapper.findComponent(DeleteModal).props('isError')).toBe(true)
    expect(wrapper.vm.saveErrors).toEqual({ 'shot-a': true })
    vi.restoreAllMocks()
  })

  // Close keeps the error of a refused removal: the next confirmation opens
  // without it.
  test('opens the confirmation without the error of a past removal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = mountPage({
      state: {
        currentEpisode: { id: 'all' },
        casting: { 'episode-a': [{ asset_id: 'asset-1', nb_occurences: 1 }] }
      },
      actions: { castAsset: vi.fn(() => Promise.reject(new Error('down'))) }
    })
    // The end of the load resets the selection.
    await flushPromises()
    const modal = wrapper.findComponent(DeleteModal)
    wrapper.vm.selection = new Set(['episode-a'])

    await wrapper.vm.removeOneAssetFromSelection('asset-1')
    modal.vm.$emit('confirm')
    await flushPromises()
    expect(modal.props('isError')).toBe(true)

    modal.vm.$emit('cancel')
    await wrapper.vm.removeOneAssetFromSelection('asset-1')
    await nextTick()

    expect(modal.props('active')).toBe(true)
    expect(modal.props('isError')).toBe(false)
    // Its undo step would answer the ctrl + z of a later test.
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  // A removal that needs no confirmation fails with the modal closed: the
  // next confirmation opens without its error.
  test('opens the confirmation without the error of an unconfirmed removal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const castAsset = vi
      .fn(() => Promise.resolve())
      .mockImplementationOnce(() => Promise.reject(new Error('down')))
    const { wrapper } = mountPage({
      state: {
        currentEpisode: { id: 'all' },
        casting: {
          'episode-a': [{ asset_id: 'asset-1', nb_occurences: 2 }],
          'episode-b': [{ asset_id: 'asset-1', nb_occurences: 1 }]
        }
      },
      actions: { castAsset }
    })
    // The end of the load resets the selection.
    await flushPromises()
    const modal = wrapper.findComponent(DeleteModal)

    wrapper.vm.selection = new Set(['episode-a'])
    await wrapper.vm.removeOneAssetFromSelection('asset-1')
    expect(wrapper.vm.saveErrors).toEqual({ 'episode-a': true })
    expect(modal.props('active')).toBe(false)
    wrapper.vm.selection = new Set(['episode-b'])
    await wrapper.vm.removeOneAssetFromSelection('asset-1')
    await nextTick()

    expect(modal.props('active')).toBe(true)
    expect(modal.props('isError')).toBe(false)
    wrapper.unmount()
    vi.restoreAllMocks()
  })
})

describe('Breakdown page, CSV import', () => {
  // A shot name comes back from one sequence to the next: without the parent,
  // the preview would take their lines for the same one. Zou refuses a file
  // without it.
  test.each([
    ['a TV show', true, ['Episode', 'Parent', 'Name', 'Asset Type', 'Asset']],
    ['a film', false, ['Parent', 'Name', 'Asset Type', 'Asset']]
  ])('matches the lines of %s on their parent too', async (label, isTVShow, expected) => {
    const { wrapper } = mountPage({ state: { isTVShow } })
    await flushPromises()

    expect(wrapper.findComponent(ImportRenderModal).props('dataMatchers')).toEqual(
      expected
    )
  })

  // Zou refuses a file without the occurrences.
  test('previews the missing columns as the import asks for them', async () => {
    const { wrapper } = mountPage({
      stubs: { BaseModal: false, ImportRenderModal: false }
    })
    await flushPromises()
    const headers = type =>
      wrapper.findAll(`th.${type}-header`).map(header => header.text())

    wrapper
      .findComponent(ImportModal)
      .vm.$emit('confirm', 'Episode;Parent;Name\nE01;SQ01;SH01', 'text')
    await flushPromises()

    expect(headers('required')).toEqual(['Asset Type', 'Asset', 'Occurences'])
    expect(headers('optional')).toEqual(['Label'])
  })

  // Close keeps the error of a failed upload: the next import opens without
  // it.
  // The import modal opens on them to edit them; a new import starts empty.
  test('takes pasted data back from their preview', async () => {
    const { wrapper } = mountPage({ stubs: { ImportModal: importModalStub } })
    await flushPromises()
    const importButton = wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.props('icon') === 'import')
    const importModal = wrapper.findComponent(ImportModal)
    const preview = wrapper.findComponent(ImportRenderModal)

    importButton.vm.$emit('click')
    importModal.vm.$emit('confirm', 'Name\nHero', 'text')
    await flushPromises()
    expect(preview.props('isPasted')).toBe(true)

    preview.vm.$emit('reupload')
    await nextTick()
    expect(importModal.props()).toMatchObject({
      active: true,
      pastedData: 'Name\nHero'
    })

    importModal.vm.$emit('cancel')
    importButton.vm.$emit('click')
    await nextTick()
    expect(importModal.props('pastedData')).toBe('')
    wrapper.unmount()
  })

  test('opens the import without the error of a past upload', async () => {
    const { wrapper } = mountPage({
      actions: {
        uploadCastingFile: vi.fn(() => Promise.reject(new Error('down')))
      }
    })
    await flushPromises()
    const importButton = wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.props('icon') === 'import')
    const importModal = wrapper.findComponent(ImportModal)
    const renderModal = wrapper.findComponent(ImportRenderModal)

    importButton.vm.$emit('click')
    importModal.vm.$emit('confirm', 'Name\nHero', 'text')
    await flushPromises()
    renderModal.vm.$emit('confirm', [['Name'], ['Hero']])
    await flushPromises()
    expect(renderModal.props('isError')).toBe(true)

    renderModal.vm.$emit('cancel')
    importButton.vm.$emit('click')
    await nextTick()

    expect(importModal.props('active')).toBe(true)
    expect(importModal.props('isError')).toBe(false)
    wrapper.unmount()
  })

  describe('of a file', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    const confirmFile = async wrapper => {
      await flushPromises()
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.props('icon') === 'import')
        .vm.$emit('click')
      const formData = new FormData()
      formData.append('file', new File(['Name'], 'import.csv'))
      wrapper.findComponent(ImportModal).vm.$emit('confirm', formData, 'file')
      await flushPromises()
      return wrapper.findComponent(ImportModal)
    }

    test('shows the error of a file the browser cannot read', async () => {
      vi.stubGlobal('FileReader', GoneFileReader)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper } = mountPage()

      const importModal = await confirmFile(wrapper)

      expect(importModal.props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
      wrapper.unmount()
    })

    test('releases the modal on a bug, left to the error handler', async () => {
      vi.stubGlobal('FileReader', BrokenFileReader)
      const { wrapper } = mountPage()
      const errorHandler = vi.fn()
      wrapper.vm.$.appContext.config.errorHandler = errorHandler

      const importModal = await confirmFile(wrapper)

      expect(importModal.props()).toMatchObject({
        isError: true,
        isLoading: false
      })
      expect(errorHandler).toHaveBeenCalledWith(
        expect.any(TypeError),
        expect.anything(),
        expect.anything()
      )
      wrapper.unmount()
    })
  })
})

describe('Breakdown page, getEntityName', () => {
  const entity = { name: 'SH01', sequence_name: 'SEQ01' }

  test('prefixes the sequence on a TV show before the episode resolves', () => {
    const { wrapper } = mountPage({ state: { currentEpisode: null } })

    expect(wrapper.vm.getEntityName(entity)).toBe('SEQ01 / SH01')
  })

  test('keeps the bare name on the episode casting', () => {
    const { wrapper } = mountPage({ state: { currentEpisode: { id: 'all' } } })

    expect(wrapper.vm.getEntityName(entity)).toBe('SH01')
  })
})

describe('Breakdown page, selection', () => {
  // A click must cost the lines it selects and unselects, not a render of the
  // whole page: the page lists every entity and every available asset.
  test('renders only the lines whose selection changed', async () => {
    const shots = ['shot-a', 'shot-b', 'shot-c'].map(id => ({
      id,
      name: id,
      sequence_name: 'SEQ01',
      data: {}
    }))
    const updates = {}
    const { wrapper } = mountPage({
      state: { isTVShow: false, currentEpisode: null },
      getters: {
        castingByType: () => ({}),
        castingSequenceShots: () => shots,
        isCurrentUserProductionSupervisor: () => false,
        user: () => ({ departments: [] })
      },
      stubs: { ShotLine: false },
      mixins: [
        {
          updated() {
            const name = this.$options.__name
            updates[name] = (updates[name] || 0) + 1
          }
        }
      ]
    })
    await flushPromises()
    const lines = wrapper.findAll('.shot')
    // The first selection also enables the available assets column.
    await lines[0].trigger('click')
    await nextTick()
    Object.keys(updates).forEach(name => delete updates[name])

    await lines[1].trigger('click')
    await nextTick()

    expect(lines[0].classes()).not.toContain('selected')
    expect(lines[1].classes()).toContain('selected')
    expect(updates).toEqual({ ShotLine: 2 })
  })

  test('selects the lines between two shift clicks, in list order', async () => {
    const shots = ['shot-a', 'shot-b', 'shot-c', 'shot-d'].map(id => ({
      id,
      name: id,
      sequence_name: 'SEQ01',
      data: {}
    }))
    const { wrapper } = mountPage({
      state: { isTVShow: false, currentEpisode: null },
      getters: { castingSequenceShots: () => shots }
    })
    await flushPromises()

    wrapper.vm.selectEntity('shot-c', {})
    wrapper.vm.selectEntity('shot-a', { shiftKey: true })

    expect(wrapper.vm.selectedEntityIds.sort()).toEqual([
      'shot-a',
      'shot-b',
      'shot-c'
    ])
  })

  // Casting an asset rewrites the casting of its entity only: the asset type
  // columns are unchanged, so the other lines have nothing to render.
  test('renders only the line whose casting changed', async () => {
    const shots = ['shot-a', 'shot-b', 'shot-c'].map(id => ({
      id,
      name: id,
      sequence_name: 'SEQ01',
      data: {}
    }))
    const castAsset = nbOccurences => [
      [
        {
          id: 'link-1',
          asset_id: 'asset-1',
          asset_name: 'Hero',
          name: 'Hero',
          asset_type_name: 'Characters',
          nb_occurences: nbOccurences
        }
      ]
    ]
    const updates = {}
    const { store } = mountPage({
      state: {
        isTVShow: false,
        currentEpisode: null,
        castingByType: {
          'shot-a': castAsset(1),
          'shot-b': castAsset(1),
          'shot-c': castAsset(1)
        }
      },
      getters: {
        castingByType: state => state.castingByType,
        castingSequenceShots: () => shots,
        isCurrentUserProductionSupervisor: () => false,
        user: () => ({ departments: [] })
      },
      stubs: { ShotLine: false },
      mixins: [
        {
          updated() {
            // Stubs have no __name: the stubbed asset block of the line is
            // expected to update along with it.
            const name = this.$options.__name
            if (name) updates[name] = (updates[name] || 0) + 1
          }
        }
      ]
    })
    await flushPromises()
    Object.keys(updates).forEach(name => delete updates[name])

    store.state.castingByType['shot-b'] = castAsset(2)
    await nextTick()

    expect(updates).toEqual({ ShotLine: 1 })
  })
})

describe('Breakdown page, casting helpers', () => {
  const link = (assetId, name, type, nbOccurences) => ({
    id: `link-${assetId}`,
    asset_id: assetId,
    asset_name: name,
    name,
    asset_type_name: type,
    nb_occurences: nbOccurences
  })
  const shots = [
    { id: 'shot-a', name: 'SH01', sequence_name: 'SEQ01', data: {} },
    { id: 'shot-b', name: 'SH02', sequence_name: 'SEQ01', data: {} },
    {
      id: 'shot-c',
      name: 'SH03',
      sequence_name: 'SEQ01',
      data: {},
      is_casting_standby: true
    }
  ]
  const hero = link('asset-1', 'Hero', 'Characters', 2)
  const villain = link('asset-2', 'Villain', 'Characters', 3)
  const forest = link('asset-3', 'Forest', 'Environments', 1)

  const mountCasting = async (actions = {}, getters = {}) => {
    const mounted = mountPage({
      state: {
        isTVShow: false,
        currentEpisode: null,
        casting: { 'shot-a': [hero, forest], 'shot-c': [hero, villain] }
      },
      actions: { setEntityCasting: vi.fn(), saveCastings: vi.fn(), ...actions },
      getters: {
        castingByType: () => ({
          'shot-a': [[hero], [forest]],
          'shot-c': [[hero, villain]]
        }),
        castingSequenceShots: () => shots,
        getTaskTypePriority: () => taskTypeId =>
          ({ layout: 1, animation: 2 })[taskTypeId],
        productionShotTaskTypes: () => [
          { id: 'animation', name: 'Animation' },
          { id: 'layout', name: 'Layout' }
        ],
        ...getters
      },
      stubs: { CastingTypeTotal: false }
    })
    await flushPromises()
    return mounted
  }

  const typeTotals = wrapper =>
    Object.fromEntries(
      wrapper
        .findAllComponents({ name: 'CastingTypeTotal' })
        .map(total => [
          total.props('assetType'),
          total.findAll('span').map(part => part.text())
        ])
    )

  const displayedIds = wrapper =>
    wrapper
      .findAllComponents({ name: 'ShotLine' })
      .map(line => line.props('entity').id)

  test('totals the distinct assets and the occurrences of each type', async () => {
    const { wrapper } = await mountCasting()

    expect(typeTotals(wrapper)).toEqual({
      Characters: [
        'breakdown.nb_assets {"count":2}',
        'breakdown.nb_occurrences {"count":7}'
      ],
      Environments: [
        'breakdown.nb_assets {"count":1}',
        'breakdown.nb_occurrences {"count":1}'
      ]
    })
  })

  // A column named "Constructor" has the field name of a property every
  // object inherits.
  test('exports an empty Constructor cell for a shot without a value', async () => {
    const { wrapper } = await mountCasting(
      {},
      {
        shotMetadataDescriptors: () => [
          {
            id: 'descriptor-c',
            name: 'Constructor',
            field_name: 'constructor',
            data_type: 'string'
          }
        ]
      }
    )

    const buildCsvFile = vi
      .spyOn(csv, 'buildCsvFile')
      .mockImplementation(() => {})
    try {
      wrapper.vm.exportViewToCsv()

      const [headers, ...lines] = buildCsvFile.mock.calls[0][1]
      const column = headers.indexOf('Constructor')
      expect(column).toBeGreaterThan(-1)
      expect(lines.map(line => line[column])).toEqual(['', '', ''])
    } finally {
      buildCsvFile.mockRestore()
    }
  })

  test('displays the lines without casting only', async () => {
    const { wrapper } = await mountCasting()

    wrapper.vm.lineFilter = 'empty'
    await nextTick()

    expect(displayedIds(wrapper)).toEqual(['shot-b'])
  })

  test('displays the standby lines only', async () => {
    const { wrapper } = await mountCasting()

    wrapper.vm.lineFilter = 'standby'
    await nextTick()

    expect(displayedIds(wrapper)).toEqual(['shot-c'])
  })

  test('displays the lines that cast a given asset', async () => {
    const { wrapper } = await mountCasting()

    wrapper.vm.castedAssetSearch = 'vill'
    await nextTick()

    expect(displayedIds(wrapper)).toEqual(['shot-c'])
    // The totals follow the lines displayed.
    expect(typeTotals(wrapper).Characters[1]).toBe(
      'breakdown.nb_occurrences {"count":5}'
    )
  })

  test('hands the step chosen for the ready indicator to the lines', async () => {
    const { wrapper } = await mountCasting()

    // Pipeline order, not alphabetical: the first option is "no indicator".
    expect(wrapper.vm.readyForTaskTypes.map(taskType => taskType.id)).toEqual([
      '',
      'layout',
      'animation'
    ])
    wrapper.vm.readyTaskTypeId = 'animation'
    await nextTick()

    const line = wrapper.findComponent({ name: 'ShotLine' })
    expect(line.props('readyTaskTypeId')).toBe('animation')
    expect(preferences.setPreference).toHaveBeenCalledWith(
      'breakdown:ready-for-p1',
      'animation'
    )
  })

  test('casts a dropped asset on the line it lands on', async () => {
    const { wrapper, actions } = await mountCasting()
    wrapper.vm.selection = new Set(['shot-a'])

    wrapper
      .findAllComponents({ name: 'ShotLine' })[1]
      .vm.$emit('drop-asset', 'shot-b', 'asset-2')
    await flushPromises()

    expect(actions.addAssetToCasting).toHaveBeenCalledTimes(1)
    expect(actions.addAssetToCasting.mock.calls[0][1]).toMatchObject({
      entityId: 'shot-b',
      assetId: 'asset-2',
      nbOccurences: 1
    })
    expect(actions.castAsset.mock.calls[0][1]).toEqual({
      entityIds: ['shot-b'],
      assetId: 'asset-2'
    })
  })

  // Dropping on one of the selected lines works like "+1": all of them.
  test('casts a dropped asset on the whole selection it lands in', async () => {
    const { wrapper, actions } = await mountCasting()
    wrapper.vm.selection = new Set(['shot-a', 'shot-b'])

    wrapper
      .findAllComponents({ name: 'ShotLine' })[1]
      .vm.$emit('drop-asset', 'shot-b', 'asset-2')
    await flushPromises()

    expect(actions.castAsset.mock.calls[0][1]).toEqual({
      entityIds: ['shot-a', 'shot-b'],
      assetId: 'asset-2'
    })
  })

  test('copies the casting of a line to paste it on the selection', async () => {
    const { wrapper, actions } = await mountCasting()
    const lines = wrapper.findAllComponents({ name: 'ShotLine' })

    lines[0].vm.$emit('copy-casting', 'shot-a')
    wrapper.vm.selection = new Set(['shot-b'])
    await wrapper.vm.pasteCasting()

    expect(actions.setEntityCasting.mock.calls[0][1]).toEqual({
      entityId: 'shot-b',
      casting: [hero, forest]
    })
    expect(actions.saveCastings.mock.calls[0][1]).toEqual(['shot-b'])
  })
})

describe('Breakdown page, paste and undo', () => {
  const link = (assetId, nbOccurences) => ({
    asset_id: assetId,
    asset_name: assetId,
    asset_type_name: 'Characters',
    nb_occurences: nbOccurences
  })

  // The store of the page for real: the casting actions write in the state.
  const mountUndo = async () => {
    const mounted = mountPage({
      state: {
        isTVShow: false,
        currentEpisode: null,
        casting: { 'shot-a': [link('hero', 2)], 'shot-b': [] }
      },
      actions: {
        addAssetToCasting: ({ state }, { entityId, assetId, nbOccurences }) => {
          const casted = state.casting[entityId].find(
            ({ asset_id }) => asset_id === assetId
          )
          // In place, as the store does.
          if (casted) casted.nb_occurences += nbOccurences
          else state.casting[entityId].push(link(assetId, nbOccurences))
        },
        saveCastings: vi.fn(() => Promise.resolve()),
        setEntityCasting: ({ state }, { entityId, casting }) => {
          state.casting[entityId] = casting
        }
      },
      getters: {
        castingSequenceShots: () => [
          { id: 'shot-a', name: 'SH01', data: {} },
          { id: 'shot-b', name: 'SH02', data: {} }
        ]
      }
    })
    await flushPromises()
    return mounted
  }

  // The store adds occurrences in place: lines sharing one pasted array, and
  // the clipboard with them, would all change along with the line edited.
  test('pastes a casting of its own on each line', async () => {
    const { wrapper, store } = await mountUndo()
    store.state.casting['shot-c'] = []
    wrapper.vm.copyEntityCasting('shot-a')
    wrapper.vm.selection = new Set(['shot-b', 'shot-c'])
    await wrapper.vm.pasteCasting()

    wrapper.vm.selection = new Set(['shot-b'])
    await wrapper.vm.addOneAsset('hero')

    expect(store.state.casting['shot-b']).toEqual([link('hero', 3)])
    expect(store.state.casting['shot-c']).toEqual([link('hero', 2)])
    expect(store.state.casting['shot-a']).toEqual([link('hero', 2)])
  })

  test('pastes the casting as it was when copied', async () => {
    const { wrapper, store } = await mountUndo()
    wrapper.vm.copyEntityCasting('shot-a')
    wrapper.vm.selection = new Set(['shot-a'])
    await wrapper.vm.addOneAsset('hero')

    wrapper.vm.selection = new Set(['shot-b'])
    await wrapper.vm.pasteCasting()

    expect(store.state.casting['shot-b']).toEqual([link('hero', 2)])
  })

  test('has nothing to undo before a change', async () => {
    const { wrapper, actions } = await mountUndo()

    expect(wrapper.vm.canUndo).toBe(false)
    await wrapper.vm.undoCasting()

    expect(actions.saveCastings).not.toHaveBeenCalled()
  })

  test('puts back the castings a paste replaced', async () => {
    const { wrapper, store, actions } = await mountUndo()
    wrapper.vm.copyEntityCasting('shot-a')
    wrapper.vm.selection = new Set(['shot-b'])
    await wrapper.vm.pasteCasting()
    expect(store.state.casting['shot-b']).toHaveLength(1)

    await wrapper.vm.undoCasting()

    expect(store.state.casting['shot-b']).toEqual([])
    expect(actions.saveCastings.mock.calls.at(-1)[1]).toEqual(['shot-b'])
    expect(wrapper.vm.canUndo).toBe(false)
  })

  // The store adds occurrences in place: the snapshot must be a copy.
  test('undoes the changes one by one, the last first', async () => {
    const { wrapper, store } = await mountUndo()
    wrapper.vm.selection = new Set(['shot-a'])
    await wrapper.vm.addOneAsset('hero')
    await wrapper.vm.addOneAsset('villain')
    expect(store.state.casting['shot-a']).toEqual([
      link('hero', 3),
      link('villain', 1)
    ])

    await wrapper.vm.undoCasting()
    expect(store.state.casting['shot-a']).toEqual([link('hero', 3)])
    await wrapper.vm.undoCasting()
    expect(store.state.casting['shot-a']).toEqual([link('hero', 2)])
  })

  test('undoes on ctrl + z, outside text fields', async () => {
    const { wrapper, store } = await mountUndo()
    wrapper.vm.selection = new Set(['shot-a'])
    await wrapper.vm.addOneAsset('hero')

    window.dispatchEvent(
      new KeyboardEvent('keydown', { keyCode: 90, ctrlKey: true })
    )
    await flushPromises()

    expect(store.state.casting['shot-a']).toEqual([link('hero', 2)])
  })

  // The lines of another sequence are not displayed: undoing them blind
  // would rewrite castings nobody is looking at.
  test('forgets the changes when the scope moves', async () => {
    const { wrapper } = await mountUndo()
    wrapper.vm.selection = new Set(['shot-a'])
    await wrapper.vm.addOneAsset('hero')
    expect(wrapper.vm.canUndo).toBe(true)

    wrapper.vm.resetSelection()

    expect(wrapper.vm.canUndo).toBe(false)
  })
})

describe('Breakdown page, saved searches', () => {
  test('opens the search filter modal on Save', async () => {
    const SearchQueryList = buildSearchQueryListStub()
    const { wrapper } = mountPage({ stubs: { SearchQueryList } })

    wrapper.findComponent({ name: 'SearchField' }).vm.$emit('save', 'hero')

    expect(SearchQueryList.methods.addSearch).toHaveBeenCalledWith('hero')
  })
})

describe('Breakdown page, saved line filters', () => {
  test('lists the searches of its line filters above the casting', async () => {
    const queries = [
      { id: 'search-1', name: 'Empty', search_query: 'lines=empty' }
    ]
    const { wrapper } = mountPage({
      getters: { breakdownFiltersSearchQueries: () => queries }
    })
    await flushPromises()

    const list = wrapper
      .find('.list-panel')
      .findComponent({ name: 'SearchQueryList' })
    expect(list.props()).toMatchObject({
      // the search of the asset picker has its own list
      keptQueryKeys: ['search'],
      productionId: 'p1',
      queries,
      type: 'breakdownFilters',
      withRouteQuery: true
    })
    wrapper.unmount()
  })

  test('writes its line filters in the URL, and nothing at their default', async () => {
    // the search of the URL is the one of the asset picker, which applies it
    const { wrapper } = mountPage({ actions: { setAssetSearch: vi.fn() } })
    await flushPromises()
    routeHolder.route.query = { search: 'hero' }

    wrapper.vm.lineFilter = 'empty'
    wrapper.vm.castedAssetSearch = 'vill'
    await nextTick()

    expect(routeHolder.route.query).toEqual({
      search: 'hero',
      lines: 'empty',
      asset: 'vill'
    })

    wrapper.vm.lineFilter = 'all'
    wrapper.vm.castedAssetSearch = ''
    await nextTick()

    expect(routeHolder.route.query).toEqual({ search: 'hero' })
    wrapper.unmount()
  })

  test('keeps its line filters in the URL when the sequence changes', async () => {
    routeHolder.route.query = { lines: 'empty' }
    const { wrapper } = mountPage({
      getters: { displayedSequences: () => [{ id: 'seq-1' }, { id: 'seq-2' }] }
    })
    await flushPromises()

    wrapper.vm.sequenceId = 'seq-2'
    await nextTick()

    expect(routeHolder.route.query).toEqual({ lines: 'empty' })
    wrapper.unmount()
  })

  test('takes the line filters of the URL, at first and when a search sets them', async () => {
    routeHolder.route.query = { lines: 'standby', asset: 'hero' }
    const { wrapper } = mountPage()
    await flushPromises()

    expect(wrapper.vm.lineFilter).toBe('standby')
    expect(wrapper.vm.castedAssetSearch).toBe('hero')

    routeHolder.route.query = { lines: 'empty' }
    await nextTick()

    expect(wrapper.vm.lineFilter).toBe('empty')
    expect(wrapper.vm.castedAssetSearch).toBe('')
    wrapper.unmount()
  })
})

describe('Breakdown page, asset search', () => {
  // The page writes the search in the URL and watches that same URL for the
  // searches coming from elsewhere (saved queries, back button).
  const search = async (wrapper, query) => {
    wrapper.findComponent({ name: 'SearchField' }).vm.$emit('change', query)
    await nextTick()
    await nextTick()
  }

  test('runs a typed search once', async () => {
    const setAssetSearch = vi.fn()
    const { wrapper } = mountPage({ actions: { setAssetSearch } })

    await search(wrapper, 'hero')

    expect(setAssetSearch).toHaveBeenCalledTimes(1)
    // One page only: after a long scroll, every keystroke would render all
    // the tiles loaded so far.
    expect(setAssetSearch.mock.calls[0][1]).toEqual({
      assetSearch: 'hero',
      isPageReset: true
    })
  })

  test('still applies a search coming from the URL', async () => {
    const setAssetSearch = vi.fn()
    mountPage({ actions: { setAssetSearch } })

    routeHolder.route.query = { search: 'saved' }
    await nextTick()

    expect(setAssetSearch).toHaveBeenCalledTimes(1)
    expect(setAssetSearch.mock.calls[0][1].assetSearch).toBe('saved')
  })

  // The store keeps the number of assets displayed across searches: asking
  // for one more page on each of them made the list grow with every keystroke.
  test('does not display more assets on each search', async () => {
    // jsdom has no layout: an overflowing column keeps fillAssetList quiet.
    const overflow = { configurable: true, get: () => 1000 }
    const fit = { configurable: true, get: () => 500 }
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', overflow)
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', fit)
    const displayMoreAssets = vi.fn()
    const { wrapper } = mountPage({
      actions: { setAssetSearch: vi.fn(), displayMoreAssets }
    })
    // The load of the page displays the first page of assets.
    await flushPromises()
    displayMoreAssets.mockClear()

    await search(wrapper, 'hero')

    expect(displayMoreAssets).not.toHaveBeenCalled()
  })

  afterEach(() => {
    delete HTMLElement.prototype.scrollHeight
    delete HTMLElement.prototype.clientHeight
  })
})

describe('Breakdown page, asset creation', () => {
  // The real modal: the page resets its form by handing it a new asset.
  const mountCreation = async (newAsset = vi.fn(() => Promise.resolve())) => {
    const mounted = mountPage({
      actions: { newAsset },
      getters: {
        assetCreated: () => '',
        openProductions: () => [production],
        productionAssetTypeOptions: () => [
          { label: 'Characters', value: 'type-1' }
        ]
      },
      stubs: { EditAssetModal: false }
    })
    await flushPromises()
    mounted.wrapper.vm.modals.isNewDisplayed = true
    await nextTick()
    const modal = mounted.wrapper.findComponent(EditAssetModal)
    modal.vm.form.name = 'Hero'
    modal.vm.form.description = 'The main character'
    modal.vm.form.data = { resolution: '4K' }
    return { ...mounted, modal }
  }

  // The modal stays open for the next asset: it must not start from the
  // name, description and metadata of the one just created.
  test('clears the asset form after a confirm and stay', async () => {
    const { actions, modal } = await mountCreation()

    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()

    expect(actions.newAsset).toHaveBeenCalledTimes(1)
    expect(modal.props('isSuccess')).toBe(true)
    expect(modal.vm.form.name).toBe('')
    expect(modal.vm.form.description).toBe('')
    expect(modal.vm.form.data).toEqual({})
  })

  // A failed creation keeps what was typed, to fix and send again.
  test('keeps the asset form when the creation fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { modal } = await mountCreation(
      vi.fn(() => Promise.reject(new Error('down')))
    )

    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()

    expect(modal.props('isError')).toBe(true)
    expect(modal.vm.form.name).toBe('Hero')
    vi.restoreAllMocks()
  })

  // A creation sent again after a failure shows its success alone.
  test('clears a past error on a new confirm and stay', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const newAsset = vi
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce()
    const { modal } = await mountCreation(newAsset)

    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()
    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()

    expect(modal.props('isSuccess')).toBe(true)
    expect(modal.props('isError')).toBe(false)
    vi.restoreAllMocks()
  })

  // A plain confirm that fails after a confirm and stay shows its error alone.
  test('clears a past success when a plain confirm fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const newAsset = vi
      .fn()
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(new Error('down'))
    const { modal } = await mountCreation(newAsset)

    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()
    modal.vm.$emit('confirm', { name: 'Villain' })
    await flushPromises()

    expect(modal.props('isError')).toBe(true)
    expect(modal.props('isSuccess')).toBe(false)
    vi.restoreAllMocks()
  })

  // The + button of the asset column is the only way to open the modal.
  const clickNewAsset = wrapper =>
    wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.props('icon') === 'plus')
      .vm.$emit('click')

  // Close keeps the messages of the last creation: opening drops them.
  test('opens without the error of a past failed creation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, modal } = await mountCreation(
      vi.fn(() => Promise.reject(new Error('down')))
    )

    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()
    expect(modal.props('isError')).toBe(true)

    modal.vm.$emit('cancel')
    await nextTick()
    clickNewAsset(wrapper)
    await nextTick()

    expect(modal.props('active')).toBe(true)
    expect(modal.props('isError')).toBe(false)
    vi.restoreAllMocks()
  })

  test('opens without the success of a past confirm and stay', async () => {
    const { wrapper, modal } = await mountCreation()

    modal.vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()
    expect(modal.props('isSuccess')).toBe(true)

    modal.vm.$emit('cancel')
    await nextTick()
    clickNewAsset(wrapper)
    await nextTick()

    expect(modal.props('active')).toBe(true)
    expect(modal.props('isSuccess')).toBe(false)
  })
})

describe('Breakdown page, asset label', () => {
  const hero = { asset_id: 'asset-1', name: 'Hero' }
  const tree = { asset_id: 'asset-2', name: 'Tree' }

  test('opens the form on the asset clicked, without a former error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const setAssetLinkLabel = vi.fn(() => Promise.reject(buildRefusal()))
    const { wrapper } = mountPage({
      state: { isTVShow: false, currentEpisode: null },
      actions: { setAssetLinkLabel },
      getters: {
        castingSequenceShots: () => [{ id: 'shot-a', name: 'SH01', data: {} }]
      }
    })
    await flushPromises()
    const modal = wrapper.findComponent(EditLabelModal)
    const open = async (...link) => {
      wrapper.findComponent(ShotLine).vm.$emit('edit-label', ...link)
      await nextTick()
    }

    await open(hero, 'animate', 'shot-a')
    expect(modal.props()).toMatchObject({ active: true, label: 'animate' })
    modal.vm.$emit('confirm', { label: 'fixed' })
    await flushPromises()
    expect(setAssetLinkLabel.mock.lastCall[1]).toEqual({
      label: 'fixed',
      asset: hero,
      targetEntityId: 'shot-a'
    })
    expect(modal.props()).toMatchObject({ active: true, isError: true })

    modal.vm.$emit('cancel')
    await open(tree, 'fixed', 'shot-a')
    expect(modal.props()).toMatchObject({
      active: true,
      isError: false,
      label: 'fixed'
    })
  })
})

describe('Breakdown page, asset column scroll', () => {
  // The browser still delivers a scroll queued before the unmount, once the
  // template refs are null.
  test('ignores a scroll that reaches the detached asset column', async () => {
    const displayMoreAssets = vi.fn()
    const { wrapper } = mountPage({ actions: { displayMoreAssets } })
    await flushPromises()
    const errorHandler = vi.fn()
    wrapper.vm.$.appContext.config.errorHandler = errorHandler
    const column = wrapper.find('.assets-column').element
    displayMoreAssets.mockClear()
    // jsdom has no layout: the column reads as scrolled to its bottom.
    column.dispatchEvent(new Event('scroll'))
    expect(displayMoreAssets).toHaveBeenCalledTimes(1)
    displayMoreAssets.mockClear()
    wrapper.unmount()

    column.dispatchEvent(new Event('scroll'))

    expect(errorHandler).not.toHaveBeenCalled()
    expect(displayMoreAssets).not.toHaveBeenCalled()
  })
})

// A cell of a line saves its entity at once, without a modal to tell a
// failure.
describe('Breakdown page, cell save', () => {
  const shot = { id: 'shot-a', name: 'SH01', sequence_name: 'SEQ01', data: {} }
  const otherShot = {
    id: 'shot-b',
    name: 'SH02',
    sequence_name: 'SEQ01',
    data: {}
  }

  const mountShots = editShot =>
    mountPage({
      state: { isTVShow: false, currentEpisode: null },
      getters: { castingSequenceShots: () => [shot, otherShot] },
      actions: { editShot }
    })
  const line = (wrapper, index = 0) =>
    wrapper.findAllComponents(ShotLine)[index]
  const changeField = (wrapper, index = 0) =>
    line(wrapper, index).vm.$emit('field-changed', {
      entry: [shot, otherShot][index],
      fieldName: 'description',
      value: 'Wide'
    })
  const message = wrapper => wrapper.findComponent(ErrorText)

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('tells a cell save Zou refuses', async () => {
    const { wrapper } = mountShots(() => Promise.reject(buildRefusal()))
    await flushPromises()

    changeField(wrapper)
    await flushPromises()

    expect(message(wrapper).props('text')).toBe(
      'main.cell_save_error {"name":"SEQ01 / SH01"}'
    )
    expect(console.error).toHaveBeenCalledWith(buildRefusal())
  })

  test('tells a metadata cell save Zou refuses', async () => {
    const { wrapper } = mountShots(() => Promise.reject(buildRefusal()))
    await flushPromises()

    line(wrapper).vm.$emit('metadata-changed', {
      entry: shot,
      descriptor: { field_name: 'mood' },
      value: 'calm'
    })
    await flushPromises()

    expect(message(wrapper).props('text')).toBe(
      'main.cell_save_error {"name":"SEQ01 / SH01"}'
    )
  })

  test('tells a cell save on an entity deleted meanwhile', async () => {
    const { wrapper } = mountShots(() => Promise.reject(buildRefusal(404)))
    await flushPromises()

    changeField(wrapper)
    await flushPromises()

    expect(message(wrapper).props('text')).toBe(
      'main.edit_deleted_error {"name":"SEQ01 / SH01"}'
    )
  })

  test('tells the refusal of several lines at once', async () => {
    const { wrapper } = mountShots(() => Promise.reject(buildRefusal()))
    await flushPromises()

    changeField(wrapper, 0)
    changeField(wrapper, 1)
    await flushPromises()

    expect(message(wrapper).props('text')).toBe('main.cells_save_error')
  })

  test('clears the message once a cell save goes through', async () => {
    let isRefused = true
    const { wrapper } = mountShots(() =>
      isRefused ? Promise.reject(buildRefusal()) : Promise.resolve({})
    )
    await flushPromises()
    changeField(wrapper)
    await flushPromises()
    expect(message(wrapper).exists()).toBe(true)

    isRefused = false
    changeField(wrapper)
    await flushPromises()

    expect(message(wrapper).exists()).toBe(false)
  })

  test('tells the refusal of an asset line, with its asset type', async () => {
    const asset = { id: 'asset-a', name: 'Rock', full_name: 'Props / Rock' }
    const editAsset = vi.fn(() => Promise.reject(buildRefusal()))
    const { wrapper } = mountPage({
      state: {
        currentProduction: { id: 'p1', production_type: 'assets' },
        currentEpisode: null,
        isTVShow: false
      },
      getters: { castingAssetTypeAssets: () => [asset] },
      actions: { editAsset }
    })
    await flushPromises()

    line(wrapper).vm.$emit('field-changed', {
      entry: asset,
      fieldName: 'description',
      value: 'Big'
    })
    await flushPromises()

    expect(editAsset).toHaveBeenCalledWith(expect.anything(), {
      id: 'asset-a',
      description: 'Big'
    })
    expect(message(wrapper).props('text')).toBe(
      'main.cell_save_error {"name":"Props / Rock"}'
    )
  })

  test('tells the refusal of an episode line', async () => {
    const episode = { id: 'ep-1', name: 'E01', data: {} }
    const editEpisode = vi.fn(() => Promise.reject(buildRefusal()))
    const { wrapper } = mountPage({
      state: { currentEpisode: { id: 'all' } },
      getters: { castingEpisodes: () => [episode] },
      actions: { editEpisode }
    })
    await flushPromises()

    line(wrapper).vm.$emit('field-changed', {
      entry: episode,
      fieldName: 'description',
      value: 'Pilot'
    })
    await flushPromises()

    expect(editEpisode).toHaveBeenCalledWith(expect.anything(), {
      id: 'ep-1',
      description: 'Pilot'
    })
    expect(message(wrapper).props('text')).toBe(
      'main.cell_save_error {"name":"E01"}'
    )
  })

  describe('of a line drawn by the page', () => {
    // The store writes the edit into its cached shot, and puts the former
    // value back on a refusal, both out of sight of Vue.
    const mountLine = isRefused => {
      const standbyShot = { ...shot, is_casting_standby: false }
      return mountPage({
        state: { isTVShow: false, currentEpisode: null },
        getters: {
          castingSequenceShots: () => [standbyShot],
          isCurrentUserProductionSupervisor: () => false,
          isShowInfosBreakdown: () => true,
          user: () => ({ departments: [] })
        },
        actions: {
          editShot: (context, data) => {
            standbyShot.is_casting_standby = data.is_casting_standby
            if (!isRefused) return Promise.resolve({})
            standbyShot.is_casting_standby = false
            return Promise.reject(buildRefusal())
          }
        },
        stubs: { ShotLine: false }
      })
    }
    const checkbox = wrapper => wrapper.find('.standby-column input')
    const check = async wrapper => {
      checkbox(wrapper).element.checked = true
      await checkbox(wrapper).trigger('input')
      await flushPromises()
    }

    test('shows the value the store put back', async () => {
      const { wrapper } = mountLine(true)
      await flushPromises()

      await check(wrapper)

      expect(checkbox(wrapper).element.checked).toBe(false)
    })

    // Drawn again, the line would lose the focus of the cell typed in.
    test('keeps the line of a save that goes through', async () => {
      const { wrapper } = mountLine(false)
      await flushPromises()
      const input = checkbox(wrapper).element

      await check(wrapper)

      expect(checkbox(wrapper).element).toBe(input)
      expect(input.checked).toBe(true)
    })

    // Saved at each keystroke, a field can lose a save while typed in: the
    // rest of the typing would go nowhere.
    test('gives the field typed in its focus back', async () => {
      const { wrapper } = mountPage({
        state: { isTVShow: false, currentEpisode: null },
        getters: {
          castingSequenceShots: () => [{ ...shot, description: 'Wide' }],
          isCurrentUserProductionSupervisor: () => false,
          isShowInfosBreakdown: () => true,
          user: () => ({ departments: [] })
        },
        actions: { editShot: () => Promise.reject(buildRefusal()) },
        stubs: { ShotLine: false }
      })
      await flushPromises()
      // Only a field of the document takes the focus.
      document.body.appendChild(wrapper.element)
      const field = () => wrapper.find('.description-column textarea')
      field().element.focus()
      field().element.value = 'Wider'
      field().element.setSelectionRange(3, 3)

      await field().trigger('input')
      await flushPromises()

      expect(document.activeElement).toBe(field().element)
      expect(field().element.selectionStart).toBe(3)
      expect(console.error).toHaveBeenCalledWith(buildRefusal())
      wrapper.unmount()
    })

    // It holds no text: only its focus comes back.
    test('gives a check box its focus back', async () => {
      const { wrapper } = mountLine(true)
      await flushPromises()
      document.body.appendChild(wrapper.element)
      checkbox(wrapper).element.focus()

      await check(wrapper)

      expect(document.activeElement).toBe(checkbox(wrapper).element)
      expect(console.error).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })
  })
})
