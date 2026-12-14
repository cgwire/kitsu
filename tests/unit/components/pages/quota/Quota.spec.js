import { flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

import { DEFAULT_WORKING_DAYS, setWorkingDays } from '@/lib/time'

import Quota from '@/components/pages/quota/Quota.vue'

import { mountEntityPage } from '../../../fixtures/entity-page'

const person = (name, role, departments) => ({
  id: name.toLowerCase(),
  name,
  full_name: name,
  email: `${name.toLowerCase()}@studio.test`,
  role,
  departments
})
const people = [
  person('Ann', 'user', ['anim']),
  person('Bob', 'manager', ['comp']),
  person('Cat', 'user', ['anim', 'comp'])
]

const periods = () =>
  Object.fromEntries(
    ['day', 'week', 'month', 'year'].map(level => [
      level,
      { frames: {}, entries: {} }
    ])
  )

// Each compute mode gives a quota to everybody, unless the test says who.
const mountQuota = async (props, peopleByMode = {}, quota = periods) => {
  const { wrapper } = await mountEntityPage(Quota, {
    listName: 'PeopleAvatar',
    props: {
      computeMode: 'weighted',
      countMode: 'frames',
      detailLevel: 'month',
      taskTypeId: 'task-type-1',
      year: 2026,
      ...props
    },
    getters: {
      personMap: new Map(people.map(person => [person.id, person])),
      productionTeamRoles: { cat: 'supervisor' }
    },
    actions: {
      computeQuota: ({ computeMode }) => {
        const ids = peopleByMode[computeMode] ?? people.map(({ id }) => id)
        return Object.fromEntries([...ids, 'total'].map(id => [id, quota()]))
      }
    }
  })
  return wrapper
}

const listedNames = wrapper =>
  wrapper
    .findAll('.datatable-row .name')
    .map(cell => cell.text().trim())
    .filter(Boolean)

describe('Quota list', () => {
  test('lists everybody with a quota, then the total', async () => {
    const wrapper = await mountQuota()

    expect(listedNames(wrapper)).toEqual(['Ann', 'Bob', 'Cat', 'main.total'])
  })

  test('keeps the members of the department', async () => {
    const wrapper = await mountQuota({ departmentId: 'comp' })

    expect(listedNames(wrapper)).toEqual(['Bob', 'Cat'])
  })

  test('keeps the holders of the production role', async () => {
    const wrapper = await mountQuota({ role: 'supervisor' })

    expect(listedNames(wrapper)).toEqual(['Cat'])
  })

  test('searches the people of the reloaded quotas', async () => {
    const wrapper = await mountQuota(
      { computeMode: 'done', searchText: 'a' },
      { done: ['ann', 'bob'], weighted: ['bob', 'cat'] }
    )
    expect(listedNames(wrapper)).toEqual(['Ann'])

    await wrapper.setProps({ computeMode: 'weighted' })
    await flushPromises()

    expect(listedNames(wrapper)).toEqual(['Cat'])
  })

  test('keeps the name order during a search', async () => {
    const wrapper = await mountQuota(
      { searchText: 'a' },
      { weighted: ['cat', 'bob', 'ann'] }
    )

    expect(listedNames(wrapper)).toEqual(['Ann', 'Cat'])
  })

  test('lists nobody for a search without a name word', async () => {
    const wrapper = await mountQuota({ searchText: 'x=1' })

    expect(wrapper.find('.datatable-body').exists()).toBe(true)
    expect(listedNames(wrapper)).toEqual([])
  })
})

// The tests switch the production of the store under the list, and answer
// each load when they decide.
const loadingGetters = () =>
  reactive({
    currentProduction: { id: 'production-1' },
    personMap: new Map(people.map(person => [person.id, person])),
    productionTeamRoles: {}
  })

const mountLoading = async (getters, computeQuota) => {
  const { wrapper, dispatched } = await mountEntityPage(Quota, {
    listName: 'PeopleAvatar',
    props: {
      computeMode: 'weighted',
      countMode: 'frames',
      detailLevel: 'month',
      taskTypeId: 'task-type-1',
      year: 2026
    },
    getters,
    actions: { computeQuota }
  })
  return { wrapper, loads: () => dispatched('computeQuota').length }
}

const quotasOf = ids =>
  Object.fromEntries([...ids, 'total'].map(id => [id, periods()]))

// A phone shows a card per entry: the name on top, a chip per column and
// the average closing the card. The styles read these hooks.
describe('Quota phone cards', () => {
  const firstRow = wrapper => wrapper.findAll('tr.datatable-row')[0]
  const labels = row => row.findAll('td').map(cell => cell.attributes('data-label'))

  test('labels the average and each month', async () => {
    const wrapper = await mountQuota()

    expect(wrapper.find('table').classes()).toContain('datatable--cards')
    // a card of chips, between the name and the average that closes it
    expect(wrapper.find('table').classes()).toContain('datatable--chips')
    expect(firstRow(wrapper).find('th').classes()).toContain('card-head')
    const cells = labels(firstRow(wrapper))
    expect(cells[0]).toBe('quota.average')
    expect(firstRow(wrapper).findAll('td')[0].classes()).toContain('average')
    expect(firstRow(wrapper).findAll('td')[0].classes()).toContain('card-foot')
    expect(cells.slice(1)).toHaveLength(12)
    expect(cells.slice(1).every(Boolean)).toBe(true)
  })

  test('labels each week with its number', async () => {
    const wrapper = await mountQuota({ detailLevel: 'week', year: 2025 })

    expect(labels(firstRow(wrapper)).slice(1, 4)).toEqual(['1', '2', '3'])
  })

  test('labels each day with its number', async () => {
    const wrapper = await mountQuota({
      detailLevel: 'day',
      year: 2025,
      month: 9
    })

    const cells = labels(firstRow(wrapper))
    expect(cells.slice(1)).toHaveLength(30)
    expect(cells.slice(1, 4)).toEqual(['1', '2', '3'])
  })
})

describe('Quota loading', () => {
  // Productions share their task types: a switch can keep the task type.
  test('loads the quotas of a production switched to', async () => {
    const getters = loadingGetters()
    const { wrapper } = await mountLoading(getters, () =>
      quotasOf(
        getters.currentProduction.id === 'production-1' ? ['ann'] : ['bob']
      )
    )
    expect(listedNames(wrapper)).toEqual(['Ann', 'main.total'])

    getters.currentProduction = { id: 'production-2' }
    await flushPromises()

    expect(listedNames(wrapper)).toEqual(['Bob', 'main.total'])
  })

  test('loads once for a task type and a compute mode changed together', async () => {
    const { wrapper, loads } = await mountLoading(loadingGetters(), () =>
      quotasOf(['ann'])
    )
    expect(loads()).toBe(1)

    await wrapper.setProps({ taskTypeId: 'task-type-2', computeMode: 'done' })
    await flushPromises()

    expect(loads()).toBe(2)
  })

  // A slow answer for the task type left must not replace the one picked.
  test('keeps the quotas of the latest selection', async () => {
    const answers = new Map()
    const { wrapper } = await mountLoading(
      loadingGetters(),
      ({ taskTypeId }) =>
        new Promise(resolve => answers.set(taskTypeId, resolve))
    )
    await wrapper.setProps({ taskTypeId: 'task-type-2' })

    answers.get('task-type-2')(quotasOf(['bob']))
    await flushPromises()
    answers.get('task-type-1')(quotasOf(['ann']))
    await flushPromises()

    expect(listedNames(wrapper)).toEqual(['Bob', 'main.total'])
  })

  test('shows no quota once nothing is selected', async () => {
    const { wrapper } = await mountLoading(loadingGetters(), () =>
      quotasOf(['ann'])
    )

    await wrapper.setProps({ taskTypeId: null })
    await flushPromises()

    expect(wrapper.find('.datatable-body').exists()).toBe(false)
    expect(wrapper.find('.empty-quota').exists()).toBe(true)
  })
})

describe('Quota days off of the studio week', () => {
  afterEach(() => {
    setWorkingDays(DEFAULT_WORKING_DAYS)
  })

  // September 2026, in a studio that works from Sunday to Thursday: Friday 4
  // and Saturday 5 are its first days off
  test('grays the days off of the studio week', async () => {
    setWorkingDays([1, 1, 1, 1, 0, 0, 1])
    const wrapper = await mountQuota({ detailLevel: 'day', year: 2026, month: 9 })

    const [row] = wrapper.findAll('.datatable-row')
    const grayedDays = row
      .findAll('td')
      .slice(1)
      .map((cell, index) => (cell.classes('weekend') ? index + 1 : null))
      .filter(Boolean)
    expect(grayedDays.slice(0, 4)).toEqual([4, 5, 11, 12])
  })
})

describe('Quota weeks', () => {
  test('highlights a week below the quota to reach', async () => {
    const wrapper = await mountQuota(
      { detailLevel: 'week', year: 2025, month: 9, maxQuota: 10 },
      { weighted: ['ann'] },
      () => ({ ...periods(), week: { frames: { '2025-3': 5 }, entries: {} } })
    )

    const personRow = wrapper.findAll('tr.datatable-row')[0]
    const weekCells = personRow.findAll('td').slice(1)
    expect(weekCells[2].classes()).toContain('quota-low')
    expect(weekCells[3].classes()).not.toContain('quota-low')
  })

  // ISO week 1 of 2026 starts on Monday, December 29, 2025. 30 of its 50
  // frames, and 3 of its 5 shots, were done on December 30: Zou counts them in
  // the year 2025 and in this week
  test.each([
    { year: 2025, countMode: 'frames', average: '10.00' },
    { year: 2026, countMode: 'frames', average: '40.00' },
    { year: 2026, countMode: 'count', average: '4.50' }
  ])('averages the $countMode of the ISO weeks of $year', async row => {
    const { year, countMode, average } = row
    const wrapper = await mountQuota(
      { detailLevel: 'week', year, countMode },
      { weighted: ['ann'] },
      () => ({
        ...periods(),
        week: {
          frames: { '2025-51': 10, '2026-1': 50, '2026-2': 30 },
          count: { '2025-51': 1, '2026-1': 5, '2026-2': 4 },
          entries: { 2025: 1, 2026: 2 }
        },
        year: {
          frames: { 2025: 40, 2026: 50 },
          count: { 2025: 4, 2026: 6 }
        }
      })
    )

    const averages = wrapper
      .findAll('.datatable-row .average')
      .map(cell => cell.text())
    expect(averages).toEqual([average, average])
  })
})

describe('Quota average', () => {
  // The shots of the second period have no frame count, and the last period
  // falls outside the month or the year on screen
  const quotaOf = (level, [first, second, third, last]) => ({
    ...periods(),
    [level]: {
      frames: { [first]: 10, [second]: 0, [third]: 20, [last]: 90 },
      count: { [first]: 1, [second]: 3, [third]: 2, [last]: 9 },
      entries: { 2025: 3, '2025-09': 3 }
    },
    month: {
      frames: { '2025-09': 30 },
      count: { '2025-09': 6 },
      entries: {}
    },
    year: { frames: { 2025: 30 }, count: { 2025: 6 } }
  })

  const averageOf = async (props, quota) => {
    const wrapper = await mountQuota(
      { year: 2025, month: 9, ...props },
      { weighted: ['ann'] },
      () => quota
    )
    return wrapper.find('.datatable-row .average').text()
  }

  test.each([
    {
      detailLevel: 'day',
      keys: ['2025-09-01', '2025-09-02', '2025-09-03', '2025-10-01']
    },
    {
      detailLevel: 'week',
      keys: ['2025-36', '2025-37', '2025-38', '2026-1']
    }
  ])('averages the $detailLevel cells that show a quota', async row => {
    const { detailLevel, keys } = row
    const quota = quotaOf(detailLevel, keys)

    expect(await averageOf({ detailLevel, countMode: 'frames' }, quota)).toBe(
      '15.00'
    )
    expect(await averageOf({ detailLevel, countMode: 'count' }, quota)).toBe(
      '2.00'
    )
  })

  test('averages the month cells that show a quota', async () => {
    const quota = {
      ...periods(),
      month: {
        frames: { '2024-12': 90, '2025-01': 10, '2025-02': 0, '2025-03': 20 },
        entries: { 2024: 1, 2025: 3 }
      },
      year: { frames: { 2024: 90, 2025: 30 } }
    }

    expect(await averageOf({ detailLevel: 'month' }, quota)).toBe('15.00')
  })

  test('shows a dash without any quota to average', async () => {
    const quota = quotaOf('week', ['2024-36', '2024-37', '2024-38', '2024-39'])

    expect(await averageOf({ detailLevel: 'week' }, quota)).toBe('-')
  })
})

// A route change of the page brings a selected cell into view 100 ms later:
// the page can be left in between.
describe('Quota scroll to the selection', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('drops the scroll of a page left right after a route change', async () => {
    const wrapper = await mountQuota()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await wrapper.vm.$router.push({ path: '/', query: { year: '2025' } })
    await flushPromises()
    wrapper.unmount()

    expect(() => vi.advanceTimersByTime(100)).not.toThrow()
  })
})
