import { createStore } from 'vuex'

import TimesheetChart from '@/components/widgets/TimesheetChart.vue'

import { mountWithI18n } from '../fixtures/i18n'

// The real column-chart is registered globally by main.js.
const ColumnChart = {
  name: 'ColumnChart',
  props: { data: Array, library: Object },
  template: '<div />'
}

const mountChart = props => {
  const store = createStore({
    state: { isDarkTheme: false },
    getters: {
      firstTimesheetYear: () => 2023,
      isDarkTheme: state => state.isDarkTheme,
      organisation: () => ({ hours_by_day: 8 }),
      use12HourClock: () => false
    },
    mutations: {
      TOGGLE_DARK_THEME: state => (state.isDarkTheme = !state.isDarkTheme)
    }
  })
  const wrapper = mountWithI18n(TimesheetChart, {
    props: { people: [{ id: 'person-1' }], ...props },
    global: {
      plugins: [store],
      components: { ColumnChart },
      stubs: { ColumnChart }
    }
  })
  return { store, wrapper }
}

// The labels of the columns, and of the ones drawn in green
const labels = wrapper => {
  const { data, library } = wrapper.findComponent(ColumnChart).props()
  const shown = data[0].data.map(([label]) => label)
  const { color } = library.scales.x.ticks
  return {
    shown,
    current: shown.filter((label, index) => color({ index }) === '#00b242')
  }
}

describe('TimesheetChart', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2025, 2, 14, 23, 50))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test.each([
    ['day', { year: 2025, month: 3 }, 14, ['14']],
    ['week', { year: 2025, month: 3 }, 11, ['11']],
    ['month', { year: 2025, month: 3 }, 3, ['Mar']],
    ['year', { year: 2025, month: 3 }, 3, ['2025']],
    ['day', { year: 2025, month: 2 }, 28, []],
    ['month', { year: 2024, month: 3 }, 12, []]
  ])('marks the current %s of %o', (detailLevel, period, count, current) => {
    const { wrapper } = mountChart({ detailLevel, ...period })
    const { shown, current: marked } = labels(wrapper)
    expect(shown).toHaveLength(count)
    expect(marked).toEqual(current)
  })

  // A tab can stay open past midnight, and the chart is drawn again at each
  // change of theme or size
  it('keeps its mark on its last column past midnight', async () => {
    const { store, wrapper } = mountChart({ year: 2025, month: 3 })
    expect(labels(wrapper).current).toEqual(['14'])

    vi.setSystemTime(new Date(2025, 2, 15, 0, 10))
    store.commit('TOGGLE_DARK_THEME')
    await wrapper.vm.$nextTick()
    const { shown, current } = labels(wrapper)
    expect(shown.at(-1)).toBe('14')
    expect(current).toEqual(['14'])
  })
})
