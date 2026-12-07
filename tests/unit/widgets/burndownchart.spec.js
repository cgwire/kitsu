import { Chart } from 'chart.js'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import i18n from '@/lib/i18n'
import { localeCode } from '@/lib/lang'

import BurndownChart from '@/components/widgets/BurndownChart.vue'
import ToggleButton from '@/components/widgets/ToggleButton.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

// The real line-chart is registered globally by main.js.
const LineChart = {
  name: 'LineChart',
  props: { data: Array, library: Object },
  template: '<div />'
}

const store = createStore({
  getters: {
    isDarkTheme: () => false,
    organisation: () => ({ hours_by_day: 7 })
  }
})

const mountChart = burndown =>
  shallowMountWithI18n(BurndownChart, {
    props: { burndown },
    global: {
      plugins: [store],
      components: { LineChart },
      stubs: { LineChart }
    }
  })

const projection = wrapper =>
  wrapper
    .findComponent(LineChart)
    .props('data')
    .find(series => series.name === i18n.global.t('burndown.projection')).data

// 20 tasks done over the 100 days up to today, 2 left, deadline in 9 days:
// at 0.2 task a day, 0.2 task is still open at the deadline.
const lateBurndown = {
  start_date: '2026-06-28',
  end_date: '2026-10-15',
  total: 22,
  total_estimation: 0,
  done_by_day: [
    { date: '2026-06-28', done: 10, done_estimation: 0 },
    { date: '2026-10-01', done: 10, done_estimation: 0 }
  ]
}

describe('BurndownChart', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-06T12:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('projects the remaining tasks from today at the observed velocity', () => {
    const wrapper = mountChart(lateBurndown)
    expect(projection(wrapper)['2026-10-06']).toBe(2)
  })

  it('keeps a fraction of a task left at the deadline as a task left', () => {
    const wrapper = mountChart(lateBurndown)
    expect(projection(wrapper)['2026-10-15']).toBe(1)
  })

  it('keeps a fraction of a tenth of a day left at the deadline', async () => {
    // 10,600 minutes done over 100 days, 960 left: 6 minutes are still open
    // at the deadline, under a twentieth of a 7-hour day.
    const wrapper = mountChart({
      ...lateBurndown,
      total_estimation: 11560,
      done_by_day: [
        { date: '2026-06-28', done: 10, done_estimation: 5300 },
        { date: '2026-10-01', done: 10, done_estimation: 5300 }
      ]
    })
    await wrapper.findComponent(ToggleButton).vm.$emit('update:modelValue', true)
    expect(projection(wrapper)['2026-10-15']).toBe(0.1)
  })

  it('rounds a tenth of a day left at the deadline to itself', async () => {
    // 294 minutes left at the deadline: 0.7 of a 7-hour day.
    const wrapper = mountChart({
      ...lateBurndown,
      total_estimation: 10758,
      done_by_day: [
        { date: '2026-06-28', done: 10, done_estimation: 4800 },
        { date: '2026-10-01', done: 10, done_estimation: 4800 }
      ]
    })
    await wrapper.findComponent(ToggleButton).vm.$emit('update:modelValue', true)
    expect(projection(wrapper)['2026-10-15']).toBe(0.7)
  })

  it('never draws the projection going up', async () => {
    // 860 minutes left today read 2 days, the 846 left at the deadline
    // tomorrow would round up to 2.1.
    const wrapper = mountChart({
      start_date: '2026-06-28',
      end_date: '2026-10-07',
      total: 5,
      total_estimation: 2260,
      done_by_day: [{ date: '2026-06-28', done: 4, done_estimation: 1400 }]
    })
    await wrapper.findComponent(ToggleButton).vm.$emit('update:modelValue', true)
    expect(projection(wrapper)).toEqual({ '2026-10-06': 2, '2026-10-07': 2 })
  })

  it('reaches zero on the day the work ends with estimations in hours', async () => {
    // Four tasks of 1.33 hours, 79.80000000000001 minutes each, one done 9
    // days ago: the other three end in 27 days.
    const wrapper = mountChart({
      start_date: '2026-09-27',
      end_date: '2026-12-31',
      total: 4,
      total_estimation: 319.20000000000005,
      done_by_day: [
        { date: '2026-09-27', done: 1, done_estimation: 79.80000000000001 }
      ]
    })
    await wrapper.findComponent(ToggleButton).vm.$emit('update:modelValue', true)
    expect(projection(wrapper)).toEqual({ '2026-10-06': 0.6, '2026-11-02': 0 })
  })

  it('keeps a forecast past the year 9999 at the deadline', () => {
    // 1 task done in 588 days, 5000 left: the work would end in the year
    // 10076, a date that sorts before 2026 as a string.
    const wrapper = mountChart({
      start_date: '2025-02-25',
      end_date: '2026-12-31',
      total: 5001,
      total_estimation: 0,
      done_by_day: [{ date: '2025-02-25', done: 1, done_estimation: 0 }]
    })
    expect(projection(wrapper)).toEqual({
      '2026-10-06': 5000,
      '2026-12-31': 5000
    })
  })

  it('reaches zero on the day the work ends', () => {
    // 1 task done over the 49 days up to today, 1 left: it ends in 49 days,
    // before the deadline.
    const wrapper = mountChart({
      start_date: '2026-08-18',
      end_date: '2026-12-05',
      total: 2,
      total_estimation: 0,
      done_by_day: [{ date: '2026-08-18', done: 1, done_estimation: 0 }]
    })
    expect(projection(wrapper)).toEqual({ '2026-10-06': 1, '2026-11-24': 0 })
  })

  it('keeps a whole task left at the deadline as one task', () => {
    // 7 tasks done over the 5 days up to today, 64 left, deadline in 45
    // days: 1 task is left at the deadline.
    const wrapper = mountChart({
      start_date: '2026-10-01',
      end_date: '2026-11-20',
      total: 71,
      total_estimation: 0,
      done_by_day: [
        { date: '2026-10-01', done: 3, done_estimation: 0 },
        { date: '2026-10-03', done: 4, done_estimation: 0 }
      ]
    })
    expect(projection(wrapper)).toEqual({ '2026-10-06': 64, '2026-11-20': 1 })
  })

  describe('dates', () => {
    // Chart.js calls the tick callback on the x scale, whose time unit
    // chartkick picks from the span of the chart
    const scaleIn = unit => ({ options: { time: { unit } } })
    const libraryIn = locale => {
      localeCode.value = locale
      return mountChart(lateBurndown).findComponent(LineChart).props('library')
    }

    afterEach(() => {
      localeCode.value = 'en'
    })

    it.each([
      ['en', 'Nov 8', 'Nov 11, 2026'],
      ['fr', '8 nov.', '11 nov. 2026'],
      ['ja', '11月8日', '2026年11月11日']
    ])(
      'writes the dates of the axis and the tooltip in the %s order',
      (locale, tick, title) => {
        const library = libraryIn(locale)

        // the chart places its days at midnight in the zone of the browser
        const nov8 = new Date(2026, 10, 8).getTime()
        const nov11 = new Date(2026, 10, 11).getTime()
        expect(library.scales.x.ticks.callback.call(scaleIn('day'), nov8)).toBe(
          tick
        )
        expect(
          library.plugins.tooltip.callbacks.title([{ parsed: { x: nov11 } }])
        ).toBe(title)
      }
    )

    // past 300 days chartkick puts a tick on the first day of each month,
    // past ten years on the first day of each year
    it.each([
      ['en', 'Mar 2026'],
      ['fr', 'mars 2026'],
      ['ja', '2026年3月']
    ])('writes the month and the year of a month tick in %s', (locale, tick) => {
      const march = new Date(2026, 2, 1).getTime()
      expect(
        libraryIn(locale).scales.x.ticks.callback.call(scaleIn('month'), march)
      ).toBe(tick)
    })

    it('follows a change of language on a mounted chart', async () => {
      const chart = mountChart(lateBurndown).findComponent(LineChart)
      const previousLibrary = chart.props('library')
      localeCode.value = 'fr'
      await nextTick()

      // vue-chartkick redraws the chart when it gets a new library
      const library = chart.props('library')
      expect(library).not.toBe(previousLibrary)
      const nov8 = new Date(2026, 10, 8).getTime()
      const nov11 = new Date(2026, 10, 11).getTime()
      expect(library.scales.x.ticks.callback.call(scaleIn('day'), nov8)).toBe(
        '8 nov.'
      )
      expect(
        library.plugins.tooltip.callbacks.title([{ parsed: { x: nov11 } }])
      ).toBe('11 nov. 2026')
    })

    it('writes the year alone on a year tick', () => {
      const year = new Date(2026, 0, 1).getTime()
      expect(
        libraryIn('ja').scales.x.ticks.callback.call(scaleIn('year'), year)
      ).toBe('2026年')
    })

    // the chart places its days at midnight in the zone of the browser, which
    // is midnight UTC only in UTC
    it('draws the today line and its wash on the day of the axis', () => {
      const options = libraryIn('en').plugins.todayLine
      const ctx = Object.fromEntries(
        [
          'beginPath',
          'fillRect',
          'fillText',
          'lineTo',
          'moveTo',
          'restore',
          'save',
          'setLineDash',
          'stroke'
        ].map(name => [name, vi.fn()])
      )
      const chart = {
        ctx,
        scales: {
          x: { getPixelForValue: value => value, left: 0, right: Infinity },
          y: { top: 0, bottom: 100 }
        }
      }
      const todayLine = Chart.registry.getPlugin('todayLine')

      todayLine.beforeDatasetsDraw(chart, {}, options)
      todayLine.afterDatasetsDraw(chart, {}, options)

      const today = new Date(2026, 9, 6).getTime()
      expect(ctx.fillRect).toHaveBeenCalledWith(today, 0, Infinity, 100)
      expect(ctx.moveTo).toHaveBeenCalledWith(today, 0)
    })
  })
})
