import { shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'

import EventLogs from '@/components/pages/logs/EventLogs.vue'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

const routing = vi.hoisted(() => ({ query: {}, push: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: routing.query }),
  useRouter: () => ({ push: routing.push })
}))

const mountPage = (query = {}) => {
  routing.query = query
  routing.push.mockClear()
  const store = createStore({
    getters: {
      dateFormat: () => 'YYYY-MM-DD',
      eventLogsSearchFilterGroups: () => [],
      eventLogsSearchQueries: () => [],
      people: () => [],
      personMap: () => new Map(),
      productionMap: () => new Map(),
      productions: () => [],
      use12HourClock: () => false,
      user: () => ({ timezone: 'UTC' })
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve([]))
  return shallowMount(EventLogs, {
    global: { plugins: [store], stubs: { PanelLayout: false } },
    slots: { default: '<nav class="my-tabs" />' }
  })
}

describe('pages/logs/EventLogs', () => {
  const findToggle = wrapper => wrapper.findComponent({ name: 'FiltersToggle' })

  test('marks the export button for the read-only phone layout', () => {
    const wrapper = mountPage()
    const exportButton = wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.props('icon') === 'download')
    expect(exportButton.classes()).toContain('export-button')
  })

  describe('panel layout', () => {
    test('shows the tabs of the page above its panels', () => {
      const wrapper = mountPage()
      const filters = wrapper.find('.filters-panel')

      expect(wrapper.find('.page-tabs .my-tabs').exists()).toBe(true)
      expect(filters.find('.my-tabs').exists()).toBe(false)
      expect(filters.findComponent({ name: 'DateField' }).exists()).toBe(true)
    })

    test('saves the filters of the URL, whatever the tab', () => {
      const wrapper = mountPage()

      expect(
        wrapper
          .find('.list-panel')
          .findComponent({ name: 'SearchQueryList' })
          .props()
      ).toMatchObject({
        keptQueryKeys: ['tab'],
        type: 'eventLogs',
        withRouteQuery: true
      })
    })

    test('folds the objects, the actions and the files in a second row', () => {
      const wrapper = mountPage()
      const secondRow = wrapper.find('.filters.collapsible')

      expect(
        secondRow.findAllComponents({ name: 'MultiselectField' })
      ).toHaveLength(2)
      expect(secondRow.findComponent({ name: 'Checkbox' }).exists()).toBe(true)
    })

    test('counts the folded filters that are set', () => {
      const wrapper = mountPage({ objects: ['task'], only_files: 'true' })

      expect(findToggle(wrapper).props()).toMatchObject({
        count: 2,
        resettable: true
      })
    })

    // a phone folds the users and the production too
    test('counts the filters a phone folds on its toggle', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const wrapper = mountPage({
        objects: ['task'],
        person_ids: ['person-1'],
        project_id: 'production-1'
      })

      expect(findToggle(wrapper).props('count')).toBe(3)
      vi.unstubAllGlobals()
    })

    // a tablet takes the header of a phone
    test('counts the filters a tablet folds on its toggle', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: query === '(max-width: 1024px)',
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const wrapper = mountPage({
        objects: ['task'],
        person_ids: ['person-1'],
        project_id: 'production-1'
      })

      expect(findToggle(wrapper).props('count')).toBe(3)
      vi.unstubAllGlobals()
    })

    test('offers no reset without a filter', () => {
      const wrapper = mountPage({ tab: 'events' })

      expect(findToggle(wrapper).props()).toMatchObject({
        count: 0,
        resettable: false
      })
    })

    test('clears the filters and keeps the tab', async () => {
      const wrapper = mountPage({ tab: 'events', project_id: 'production-1' })

      await findToggle(wrapper).vm.$emit('reset')

      expect(routing.push).toHaveBeenCalledWith({ query: { tab: 'events' } })
    })
  })

  describe('phone header', () => {
    test('keeps the date range out of the fold', () => {
      const wrapper = mountPage()
      // the fold of the layout, on phones and tablets
      const panel = wrapper.find('.filters-panel')
      expect(panel.classes()).toContain('phone-fold')
      expect(panel.classes()).toContain('tablet-fold')
      expect(wrapper.findComponent({ name: 'DateField' }).classes()).toContain(
        'phone-lead'
      )
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      // with the reload and the export beside it
      expect(panel.findAll('.phone-keep')).toHaveLength(2)
    })

    test('folds the other filters behind the toggle', async () => {
      const wrapper = mountPage()
      const panel = wrapper.find('.filters-panel')
      expect(panel.classes()).not.toContain('phone-unfolded')
      // its own toggle, which also clears the filters: not the layout one
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      // a desktop folds the second row only
      expect(wrapper.classes()).toContain('collapsed')

      await findToggle(wrapper).vm.$emit('update:modelValue', true)
      expect(panel.classes()).toContain('phone-unfolded')
      expect(wrapper.classes()).not.toContain('collapsed')
    })
  })
})
