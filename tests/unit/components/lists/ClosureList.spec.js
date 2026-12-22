import { enableAutoUnmount } from '@vue/test-utils'
import { createStore } from 'vuex'

import i18n, { loadLocaleMessages } from '@/lib/i18n'
import { localeCode } from '@/lib/lang'
import { setClosures } from '@/lib/time'

import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import ClosureList from '@/components/lists/ClosureList.vue'

import { shallowMountWithI18n } from '../../fixtures/i18n'

enableAutoUnmount(afterEach)

// Friday 25 December 2026
const christmas = {
  id: 'closure-1',
  date: '2026-12-25',
  end_date: '2026-12-25',
  description: 'Christmas'
}

// From Monday 3 to Friday 21 August 2026, over two weekends
const summer = {
  id: 'closure-2',
  date: '2026-08-03',
  end_date: '2026-08-21',
  description: 'Summer closure'
}

// Saturday 15 August 2026
const assumption = {
  id: 'closure-3',
  date: '2026-08-15',
  end_date: '2026-08-15',
  description: 'Assumption'
}

const mountList = (props, dateFormat = 'DD/MM/YYYY') =>
  shallowMountWithI18n(ClosureList, {
    props: { entries: [christmas], ...props },
    global: {
      plugins: [createStore({ getters: { dateFormat: () => dateFormat } })],
      stubs: { EmptySection: false }
    }
  })

const column = (wrapper, name) =>
  wrapper.findAll(`.datatable-body td.${name}`).map(cell => cell.text())

describe('ClosureList', () => {
  afterEach(() => {
    setClosures([])
  })

  it('writes the weekday and the day in the date format of the user', () => {
    const wrapper = mountList({ entries: [christmas, summer] })

    expect(column(wrapper, 'dates')).toEqual([
      'Fri 25/12/2026',
      'Mon 03/08/2026 → Fri 21/08/2026'
    ])
  })

  it('writes the weekday in the language of the user', () => {
    localeCode.value = 'fr'
    try {
      const wrapper = mountList({}, 'YYYY-MM-DD')
      expect(column(wrapper, 'dates')).toEqual(['ven. 2026-12-25'])
    } finally {
      localeCode.value = 'en'
    }
  })

  // Persian reads right to left: its arrow points left, from the first day
  // to the last.
  it('points the arrow of a range the way the language reads', async () => {
    await loadLocaleMessages('fa')
    i18n.global.locale.value = 'fa'
    localeCode.value = 'fa'
    try {
      const wrapper = mountList({ entries: [summer] })
      expect(column(wrapper, 'dates')).toEqual([
        'دوشنبه 03/08/2026 ← جمعه 21/08/2026'
      ])
    } finally {
      i18n.global.locale.value = 'en'
      localeCode.value = 'en'
    }
  })

  // The working days of the studio week, the other closures counted in
  it('counts the days, then the working days when they differ', () => {
    setClosures([christmas, summer, assumption])
    const bridge = {
      id: 'closure-4',
      date: '2026-05-01',
      end_date: '2026-05-02',
      description: 'Labour Day'
    }
    const wrapper = mountList({
      entries: [christmas, summer, assumption, bridge]
    })

    expect(column(wrapper, 'nb-days')).toEqual([
      '1',
      '19 (15 working days)',
      '1 (0 working days)',
      '2 (1 working day)'
    ])
  })

  it('names a closure without a description', () => {
    const wrapper = mountList({
      entries: [christmas, { ...summer, description: null }]
    })

    expect(column(wrapper, 'description')).toEqual([
      'Christmas',
      'Closure day'
    ])
  })

  it('hands the closure of a row to its actions', () => {
    const wrapper = mountList({ entries: [christmas, summer] })
    const actions = wrapper.findAllComponents(RowActionsCell)

    actions[1].vm.$emit('edit-clicked')
    actions[0].vm.$emit('delete-clicked')

    expect(wrapper.emitted('edit-clicked')).toEqual([[summer]])
    expect(wrapper.emitted('delete-clicked')).toEqual([[christmas]])
  })

  it('counts the closures', () => {
    const wrapper = mountList({ entries: [christmas, summer] })

    expect(wrapper.find('.nb-closures').text()).toBe('2 closures')
    expect(wrapper.find('.empty-placeholder').exists()).toBe(false)
  })

  it('says why the list is empty', () => {
    const wrapper = mountList({ entries: [], emptyText: 'No past closure.' })

    expect(wrapper.find('.empty-placeholder').text()).toBe('No past closure.')
    expect(wrapper.find('.nb-closures').exists()).toBe(false)
  })

  it('shows no empty text while the closures load or fail', () => {
    const emptyText = 'No past closure.'
    expect(
      mountList({ entries: [], emptyText, isLoading: true })
        .find('.empty-placeholder')
        .exists()
    ).toBe(false)
    expect(
      mountList({ entries: [], emptyText, isError: true })
        .find('.empty-placeholder')
        .exists()
    ).toBe(false)
  })

  // The context brings the closures before the page reads its own: under the
  // skeleton, they would show a list that is still loading.
  it('leaves its rows and its count to the skeleton while it loads', () => {
    const wrapper = mountList({ isLoading: true })

    expect(wrapper.find('thead').exists()).toBe(true)
    expect(wrapper.find('tbody tr').exists()).toBe(false)
    expect(wrapper.find('.nb-closures').exists()).toBe(false)
  })

  // Phones get read-only cards from the global datatable--cards rule
  it('opts the table into the card layout', () => {
    const wrapper = mountList()

    expect(wrapper.find('table').classes()).toContain('datatable--cards')
    expect(wrapper.find('td.dates').classes()).toContain('card-head')
    expect(wrapper.find('td.nb-days').attributes('data-label')).toBe('Days')
    expect(wrapper.find('td.description').attributes('data-label')).toBe(
      'Description'
    )
  })
})
