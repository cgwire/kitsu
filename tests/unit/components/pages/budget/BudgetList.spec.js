import { mount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { createStore } from 'vuex'

import BudgetList from '@/components/pages/budget/BudgetList.vue'

const months = ['2026-11', '2026-12'].map(month => moment(month, 'YYYY-MM'))

const person = (id, overrides = {}) => ({
  id,
  budget_entry_id: id,
  person_id: `person-${id}`,
  department_id: 'anim',
  position: 'artist',
  seniority: 'senior',
  monthly_salary: 4000,
  months_duration: 2,
  monthCosts: { '2026-11': 4000, '2026-12': 4000 },
  total: 8000,
  ...overrides
})

const department = (id, persons) => ({
  id,
  monthCosts: { '2026-11': 4000, '2026-12': 4000 },
  persons,
  total: 8000
})

const mountList = (props = {}) => {
  const departments = props.extendedBudgetDepartments || [
    department('anim', [person('entry-1'), person('entry-2')]),
    department('comp', [])
  ]
  const store = createStore({
    getters: {
      currentProduction: () => ({ id: 'production-1' }),
      departmentMap: () =>
        new Map([
          ['anim', { id: 'anim', name: 'Animation', color: '#00aa99' }],
          ['comp', { id: 'comp', name: 'Compositing', color: '#aa0099' }]
        ]),
      personMap: () =>
        new Map(
          ['person-entry-1', 'person-entry-2'].map(id => [id, { id, name: id }])
        )
    }
  })
  return mount(BudgetList, {
    props: {
      budgetDepartments: departments,
      extendedBudgetDepartments: departments,
      hardwareItemsCosts: {},
      softwareLicensesCosts: {},
      monthsBetweenProductionDates: months,
      monthsBetweenStartAndNow: [months[0]],
      monthsBetweenNowAndEnd: [months[1]],
      totalEntry: { total: 16000, monthCosts: {} },
      ...props
    },
    global: {
      plugins: [store],
      mocks: { $t: key => key },
      stubs: { PeopleAvatar: true, PeopleName: true, RowActionsCell: true }
    }
  })
}

const classesOf = (row, selector) =>
  row.findAll(selector).map(cell => cell.classes())
const labelsOf = row =>
  row
    .findAll('td[data-label]')
    .map(cell => cell.attributes('data-label'))

// A phone reads the budget as a summary: a card for the total, one per
// department with its people as two-floor lines. The styles read these
// hooks; a cell without one is hidden there, the months first.
describe('BudgetList, loading', () => {
  const spanOf = cells =>
    cells.reduce((sum, cell) => sum + Number(cell.attributes('colspan') || 1), 0)

  const mountLoading = props =>
    mountList({
      budgetDepartments: [],
      extendedBudgetDepartments: [],
      isLoading: true,
      ...props
    })

  // The skeleton is the table itself: a total, then the departments and
  // their people, each cell under its column of the real header.
  it.each([false, true])(
    'draws its rows under the header (expenses: %s)',
    isShowingExpenses => {
      const wrapper = mountLoading({ isShowingExpenses })
      const rows = wrapper.findAll('tbody[aria-hidden="true"] tr')

      expect(rows.map(row => row.classes().find(name => /^is-/.test(name)))).toEqual(
        [
          'is-total',
          'is-department',
          'is-person',
          'is-person',
          'is-person',
          'is-department',
          'is-person',
          'is-person'
        ]
      )
      const columns = spanOf(wrapper.findAll('thead th'))
      rows.forEach(row => expect(spanOf(row.findAll('td'))).toBe(columns))
      expect(rows[2].find('.skeleton-block.avatar').exists()).toBe(true)
      expect(rows[1].find('.skeleton-block.avatar').exists()).toBe(false)
    }
  )

  it('draws no skeleton once the entries are there', () => {
    const wrapper = mountList()
    expect(wrapper.find('tbody[aria-hidden="true"]').exists()).toBe(false)
    expect(wrapper.find('.skeleton-block').exists()).toBe(false)
  })
})

describe('BudgetList, phone summary', () => {
  it('heads each line with its name and its total', () => {
    const wrapper = mountList()
    const rows = wrapper.findAll('tr.datatable-row')

    expect(wrapper.find('table').classes()).toContain('datatable--cards')
    // total, department, two people, department
    expect(rows).toHaveLength(5)
    rows.forEach(row => {
      expect(row.findAll('td.card-head')).toHaveLength(1)
      expect(row.findAll('td.card-total')).toHaveLength(1)
    })
    expect(rows[0].find('.card-total').text()).not.toBe('')
    expect(rows[2].find('.card-head').classes()).toContain('name')
  })

  // the cells of a card are transparent: the row carries the color
  it('hands the color of a department to its row', () => {
    const row = mountList().find('tr.department-row')

    expect(row.attributes('style')).toContain('--department-color: #00aa9999')
  })

  it('keeps the post, the seniority, the salary and the duration of a person', () => {
    const personRow = mountList().findAll('tr.datatable-row')[2]

    expect(
      classesOf(personRow, 'td.card-meta').map(classes =>
        classes.find(name =>
          [
            'position',
            'seniority',
            'base-salary-header',
            'duration-header'
          ].includes(name)
        )
      )
    ).toEqual(['position', 'seniority', 'base-salary-header', 'duration-header'])
  })

  it('labels no cell without the expenses: the months stay out', () => {
    const wrapper = mountList()

    expect(wrapper.findAll('td[data-label]')).toHaveLength(0)
  })

  it('labels the costs, the estimate and their gap with the expenses', () => {
    const wrapper = mountList({ isShowingExpenses: true })

    wrapper.findAll('tr.datatable-row').forEach(row => {
      expect(labelsOf(row)).toEqual([
        'budget.costs',
        'budget.previsional_costs',
        'budget.difference'
      ])
    })
  })

  // Zou sends the time spent on the task types without a department under a
  // null key
  it('names the row of the costs without a department', () => {
    const wrapper = mountList({
      extendedBudgetDepartments: [department('null', [])]
    })
    expect(wrapper.find('tr.department-row').text()).toContain(
      'departments.no_department'
    )
  })

  it('marks the row that closes the card of a department', () => {
    const wrapper = mountList()
    const ends = () =>
      wrapper
        .findAll('tr.datatable-row')
        .map(row => row.classes().includes('group-end'))

    // the last person of the first one, the second one itself
    expect(ends()).toEqual([false, false, false, true, true])
  })

  it('closes the card on a folded department', async () => {
    const wrapper = mountList()

    await wrapper.find('tr.department-row').trigger('click')

    const rows = wrapper.findAll('tr.datatable-row')
    expect(rows).toHaveLength(3)
    expect(rows[1].classes()).toContain('group-end')
  })

  it('closes the card on the licenses of a department without people', () => {
    const wrapper = mountList({ isShowingItems: true })
    const rows = wrapper.findAll('tr.datatable-row')

    // total, anim + hardware + licenses + two people, comp + hardware +
    // licenses
    expect(rows).toHaveLength(9)
    expect(rows.map(row => row.classes().includes('group-end'))).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      false,
      false,
      true
    ])
    expect(rows[2].findAll('td.card-head')).toHaveLength(1)
    expect(rows[2].findAll('td.card-total')).toHaveLength(1)
  })

  it('hides the entry button of an empty budget on a phone', () => {
    const wrapper = mountList({
      budgetDepartments: [],
      extendedBudgetDepartments: []
    })

    expect(
      wrapper.findComponent({ name: 'ButtonSimple' }).classes()
    ).toContain('is-hidden-mobile')
  })
})
