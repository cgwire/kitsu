import { mount } from '@vue/test-utils'
import moment from 'moment'
import { vi } from 'vitest'
import {
  defineComponent,
  h,
  isReactive,
  nextTick,
  reactive,
  ref,
  toRaw
} from 'vue'

const { commit, milestonesByDate, organisation, profile, taskMap, theme } =
  vi.hoisted(() => ({
    commit: vi.fn(),
    // mutated by the milestone tests: the milestones of each date
    milestonesByDate: {},
    organisation: { hours_by_day: 8, format_duration_in_hours: false },
    // changed by the test of the week range
    profile: { dateFormat: 'YYYY-MM-DD' },
    // filled by the test of a press on a task bar
    taskMap: new Map(),
    // set by the dark theme test of the timeline background
    theme: { isDark: false }
  }))

vi.mock('vuex', () => ({
  useStore: () => ({
    getters: {
      currentProduction: { id: 'production-1', name: 'Production' },
      get dateFormat() {
        return profile.dateFormat
      },
      // the person row renders its departments
      departmentMap: new Map([
        ['dep-2', { id: 'dep-2', name: 'Lighting', color: '#222222' }]
      ]),
      // read by the department combobox of the milestone modal
      departments: [],
      isCurrentUserManager: true,
      isCurrentUserProductionManager: true,
      isCurrentUserSupervisor: false,
      user: { departments: [] },
      isDarkTheme: theme.isDark,
      milestonesByDate,
      openProductions: [{ id: 'production-1', team: ['person-1', 'person-2'] }],
      organisation,
      taskMap,
      taskStatuses: []
    },
    commit,
    dispatch: vi.fn()
  })
}))

const { translate } = vi.hoisted(() => ({ translate: vi.fn(key => key) }))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: translate })
}))

import {
  DEFAULT_WORKING_DAYS,
  parseSimpleDate,
  setClosures,
  setWorkingDays
} from '@/lib/time'

import Schedule from '@/components/schedule/Schedule.vue'

const person = {
  id: 'person-1',
  name: 'Ann',
  departments: ['dep-2'],
  color: '#888888',
  editable: true,
  expanded: true,
  loading: false,
  man_days: 0,
  daysOff: [],
  startDate: moment('2026-09-01'),
  endDate: moment('2026-09-30'),
  children: []
}
const task = { id: 'task-1', project_id: 'production-1', department: null }

const mountSchedule = (props = {}, options = {}) =>
  mount(Schedule, {
    props: {
      startDate: moment('2026-08-01'),
      endDate: moment('2026-10-31'),
      hierarchy: [person],
      zoomLevel: 2,
      withMilestones: false,
      isLoading: false,
      ...props
    },
    // The root and child links are v-if'd out (the fixture carries no route),
    // yet Vue still resolves router-link at the top of the render fn.
    global: { stubs: { RouterLink: true } },
    ...options
  })

describe('Schedule widget - week mode', () => {
  afterEach(() => {
    profile.dateFormat = 'YYYY-MM-DD'
    translate.mockImplementation(key => key)
  })

  it('names the days of a week in the date format of the user', () => {
    profile.dateFormat = 'DD/MM/YYYY'
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountSchedule({ zoomLevel: 1 })

    expect(wrapper.find('.day.week').attributes('title')).toBe(
      'schedule.week_number {"number":32}\n' +
        'schedule.week_range {"start":"03/08/2026","end":"09/08/2026"}'
    )
    wrapper.unmount()
  })

  it('names the week of a week number in the day columns', () => {
    profile.dateFormat = 'DD/MM/YYYY'
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountSchedule({ zoomLevel: 2 })

    expect(wrapper.find('.week-number').attributes('title')).toBe(
      'schedule.week_number {"number":32}\n' +
        'schedule.week_range {"start":"03/08/2026","end":"09/08/2026"}'
    )
    wrapper.unmount()
  })

  it('writes out the month of a shortened month name in its title', () => {
    const wrapper = mountSchedule({ zoomLevel: 1 })

    const month = wrapper.find('.day.week .month-name')
    expect(month.text()).toBe('Aug 26')
    expect(month.attributes('title')).toBe('August 2026')
    wrapper.unmount()
  })
})

describe('Schedule widget - expand all button', () => {
  const button = wrapper => wrapper.find('.total-man-days .actions button')

  it('offers to expand every row', () => {
    const wrapper = mountSchedule({ showExpandAll: true })

    expect(button(wrapper).attributes('title')).toBe('main.expand_all')
    expect(button(wrapper).find('.lucide-list-chevrons-up-down').exists()).toBe(
      true
    )
    wrapper.unmount()
  })

  it('offers to collapse every row once they are expanded', () => {
    const wrapper = mountSchedule({ allExpanded: true, showExpandAll: true })

    expect(button(wrapper).attributes('title')).toBe('main.collapse_all')
    expect(button(wrapper).find('.lucide-list-chevrons-down-up').exists()).toBe(
      true
    )
    wrapper.unmount()
  })
})

describe('Schedule widget - milestones', () => {
  afterEach(() => {
    Object.keys(milestonesByDate).forEach(
      date => delete milestonesByDate[date]
    )
    profile.dateFormat = 'YYYY-MM-DD'
    translate.mockImplementation(key => key)
  })

  it('names the day of a new milestone in the date format of the user', () => {
    profile.dateFormat = 'DD/MM/YYYY'
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountSchedule({
      startDate: moment.utc('2026-08-01'),
      endDate: moment.utc('2026-08-02'),
      withMilestones: true
    })

    expect(
      wrapper.findAll('.add-milestone').map(button => button.attributes('title'))
    ).toEqual([
      'Saturday 01/08/2026\nschedule.milestone.add_milestone {"date":"01/08/2026"}',
      'Sunday 02/08/2026\nschedule.milestone.add_milestone {"date":"02/08/2026"}'
    ])
    wrapper.unmount()
  })

  it('shows a milestone set on the first day of the range', () => {
    milestonesByDate['2026-08-01'] = [
      {
        id: 'milestone-1',
        date: '2026-08-01',
        name: 'Kickoff',
        milestone_type: 'kickoff',
        color: null
      }
    ]
    // the header lists the days in UTC: a UTC start keeps that day first
    const wrapper = mountSchedule({
      startDate: moment.utc('2026-08-01'),
      endDate: moment.utc('2026-10-31'),
      withMilestones: true
    })

    expect(wrapper.find('.milestone-flag-name').text()).toBe('Kickoff')
    expect(wrapper.find('.milestone-vertical-line').exists()).toBe(true)
    wrapper.unmount()
  })

  it('merges the milestones of a day into one flag', () => {
    milestonesByDate['2026-08-10'] = [
      { id: 'm1', date: '2026-08-10', name: 'Delivery' },
      { id: 'm2', date: '2026-08-10', name: 'Review' }
    ].map(milestone => ({ ...milestone, milestone_type: 'other', color: null }))
    const wrapper = mountSchedule({ withMilestones: true, zoomLevel: 4 })

    const flags = wrapper.findAll('.milestone-flag')
    expect(flags).toHaveLength(1)
    expect(flags[0].attributes('aria-label')).toBe('Delivery, Review')
    expect(flags[0].findAll('.milestone-flag-stripe')).toHaveLength(2)
    expect(flags[0].find('.milestone-flag-more').text()).toBe('+1')
    expect(wrapper.findAll('.milestone-vertical-line')).toHaveLength(1)
    wrapper.unmount()
  })

  it('shows the milestones it is given, read only', () => {
    milestonesByDate['2026-08-01'] = [{ id: 'store-milestone', name: 'Store' }]
    const wrapper = mountSchedule({
      withMilestones: true,
      readonly: true,
      milestones: [
        {
          id: 'm1',
          name: 'Delivery',
          date: '2026-08-10',
          milestone_type: 'other',
          color: null
        }
      ]
    })
    expect(wrapper.findAll('.milestone-flag-name').map(f => f.text())).toEqual(
      ['Delivery']
    )
    expect(wrapper.find('.add-milestone').exists()).toBe(false)
    expect(wrapper.find('.milestone-flag.pointer').exists()).toBe(false)
    wrapper.unmount()
  })

  describe('flag popover', () => {
    const milestone = (id, name) => ({
      id,
      name,
      date: '2026-08-10',
      milestone_type: 'other',
      color: null
    })
    const popover = () => document.querySelector('.milestone-popover')
    const mountWithFlag = milestones => {
      milestonesByDate['2026-08-10'] = milestones
      return mountSchedule(
        { withMilestones: true, zoomLevel: 4 },
        { attachTo: document.body }
      )
    }

    it('stays closed when the closing modal gives the focus back', async () => {
      const wrapper = mountWithFlag([milestone('m1', 'Solo')])
      const flag = wrapper.find('.milestone-flag')

      flag.element.focus()
      await flag.trigger('click')
      await nextTick()
      expect(document.querySelector('.modal.is-active')).not.toBeNull()

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await nextTick()
      await nextTick()

      expect(document.querySelector('.modal.is-active')).toBeNull()
      expect(document.activeElement).toBe(flag.element)
      expect(popover()).toBeNull()
      wrapper.unmount()
    })

    it('opens when Tab lands on a flag', async () => {
      const wrapper = mountWithFlag([milestone('m1', 'Solo')])

      await wrapper.find('.milestone-flag').trigger('keyup', { key: 'Tab' })

      expect(popover()).not.toBeNull()
      wrapper.unmount()
    })

    it('takes the focus on Enter on a merged flag', async () => {
      const wrapper = mountWithFlag([
        milestone('m1', 'Delivery'),
        milestone('m2', 'Review')
      ])

      await wrapper.find('.milestone-flag').trigger('keydown', { key: 'Enter' })
      await nextTick()

      expect(document.activeElement).toBe(
        popover().querySelector('.milestone-popover-item')
      )
      wrapper.unmount()
    })

    it('leaves the focus on a merged flag clicked with the mouse', async () => {
      const wrapper = mountWithFlag([
        milestone('m1', 'Delivery'),
        milestone('m2', 'Review')
      ])
      const flag = wrapper.find('.milestone-flag')

      flag.element.focus()
      await flag.trigger('click')
      await nextTick()

      expect(popover()).not.toBeNull()
      expect(document.activeElement).toBe(flag.element)
      wrapper.unmount()
    })
  })
})

describe('Schedule widget - assignRule page rule', () => {
  it('lets the drop through without a page rule', () => {
    const wrapper = mountSchedule()

    expect(wrapper.vm.getDropForbiddenReason(task, person)).toBe(null)
    wrapper.unmount()
  })

  it('lets the drop through when the rule returns no reason', () => {
    const wrapper = mountSchedule({ assignRule: () => null })

    expect(wrapper.vm.getDropForbiddenReason(task, person)).toBe(null)
    wrapper.unmount()
  })

  it('refuses the drop with the reason the rule returns', () => {
    const assignRule = vi.fn(() => 'role')
    const wrapper = mountSchedule({ assignRule })

    expect(wrapper.vm.getDropForbiddenReason(task, person)).toBe('role')
    expect(assignRule).toHaveBeenCalledWith(task, person)
    wrapper.unmount()
  })

  it('asks the rule only after the team check', () => {
    const assignRule = vi.fn(() => 'role')
    const wrapper = mountSchedule({ assignRule })

    expect(
      wrapper.vm.getDropForbiddenReason(task, { ...person, id: 'person-9' })
    ).toBe('team')
    expect(assignRule).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('flags the hovered row with the reason on drag enter', async () => {
    const wrapper = mountSchedule({
      assignRule: () => 'task_type',
      draggedItems: [task]
    })
    // the entity panel has its own .children block: aim at the timeline row
    const row = wrapper.find('.children[data-root-element-id]')
    await row.trigger('dragenter')

    expect(wrapper.vm.dropTarget.forbidden).toBe('task_type')
    expect(wrapper.vm.dropTarget.rootElementId).toBe('person-1')
    expect(wrapper.find('.drop-forbidden-message').text()).toContain(
      'schedule.drop_forbidden_task_type'
    )
    wrapper.unmount()
  })
})

const buildRootElement = () => ({
  id: 'task-type-1',
  name: 'Asset / Rigging',
  color: '#888888',
  editable: true,
  expanded: false,
  loading: false,
  man_days: 0,
  daysOff: [],
  startDate: moment('2026-08-15'),
  endDate: moment('2026-08-29'),
  children: []
})

const mountRootBar = rootElement =>
  mountSchedule(
    {
      startDate: moment('2026-07-05'),
      endDate: moment('2026-10-23'),
      hierarchy: [rootElement]
    },
    { attachTo: document.body }
  )

// Mirrors what a real browser does: mousedown then mouseup on the same
// element still dispatches a trailing click, drag or not.
const dragBar = async (wrapper, bar, fromX, toX) => {
  await bar.trigger('mousedown', { clientX: fromX })
  document.dispatchEvent(
    new MouseEvent('mousemove', { bubbles: true, clientX: toX })
  )
  document.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, clientX: toX })
  )
  bar.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: toX }))
  await wrapper.vm.$nextTick()
}

describe('Schedule widget - dragging a collapsed root row bar', () => {
  let rafSpy

  beforeEach(() => {
    // the drag is throttled through requestAnimationFrame, which never fires
    // on its own in jsdom
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  test('does not unfold the row via the trailing click after the drag', async () => {
    const rootElement = buildRootElement()
    const wrapper = mountRootBar(rootElement)

    const bar = wrapper.find('.timebar-center')
    await dragBar(wrapper, bar, 500, 560)

    // sanity check: a drag actually happened
    expect(rootElement.startDate.isSame(moment('2026-08-15'))).toBe(false)

    expect(wrapper.emitted('root-element-selected')).toBeFalsy()

    wrapper.unmount()
  })

  test('a real click with no movement still selects the row', async () => {
    const rootElement = buildRootElement()
    const wrapper = mountRootBar(rootElement)

    const bar = wrapper.find('.timebar-center')
    await dragBar(wrapper, bar, 500, 500)

    expect(wrapper.emitted('root-element-selected')).toBeTruthy()

    wrapper.unmount()
  })

  test('a click after a drag released off the bar still selects', async () => {
    const rootElement = buildRootElement()
    const wrapper = mountRootBar(rootElement)

    const bar = wrapper.find('.timebar-center')
    // drag, but release with the cursor elsewhere: the browser fires no
    // trailing click, so the flag would stay armed without the reset
    await bar.trigger('mousedown', { clientX: 500 })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 560 })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 560 })
    )
    await wrapper.vm.$nextTick()

    await dragBar(wrapper, bar, 600, 600)

    expect(wrapper.emitted('root-element-selected')).toBeTruthy()

    wrapper.unmount()
  })

  test('a read-only schedule shows the bar but does not move it', async () => {
    const rootElement = buildRootElement()
    const wrapper = mountSchedule(
      {
        startDate: moment('2026-07-05'),
        endDate: moment('2026-10-23'),
        hierarchy: [rootElement],
        readonly: true
      },
      { attachTo: document.body }
    )

    const bar = wrapper.find('.timebar-center')
    expect(bar.exists()).toBe(true)
    await dragBar(wrapper, bar, 500, 560)
    // the resize handles would show a resize cursor on hover
    expect(wrapper.find('.timebar-left-hand').exists()).toBe(false)
    expect(wrapper.find('.timebar-right-hand').exists()).toBe(false)

    expect(rootElement.startDate.isSame(moment('2026-08-15'))).toBe(true)
    expect(rootElement.endDate.isSame(moment('2026-08-29'))).toBe(true)
    expect(wrapper.emitted('item-changed')).toBeFalsy()
    expect(wrapper.find('.timebar-wrapper').attributes('style')).toContain(
      'cursor: default'
    )

    wrapper.unmount()
  })
})

describe('Schedule widget - dragover renders', () => {
  // the whole timeline renders at once: a dragover fires on every mouse
  // move, so it renders only when what it shows changes
  const mountCounted = props => {
    const updates = { count: 0 }
    const wrapper = mountSchedule(props, {
      global: {
        stubs: { RouterLink: true },
        mixins: [
          {
            updated() {
              if (this.$options.__name === 'Schedule') updates.count++
            }
          }
        ]
      }
    })
    return { updates, wrapper }
  }

  // trigger() drops the clientX of a drag event in jsdom
  const dragOver = async (row, clientX) => {
    row.element.dispatchEvent(
      new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX })
    )
    await nextTick()
  }

  test('renders the drop ghost again only when the aimed day changes', async () => {
    const { updates, wrapper } = mountCounted({
      draggedItems: [{ ...task, estimation: 480 }]
    })
    const row = wrapper.find('.children[data-root-element-id]')
    await row.trigger('dragenter', { clientX: 300 })
    await dragOver(row, 300)
    expect(wrapper.findAll('.drop-ghost')).toHaveLength(1)

    updates.count = 0
    // 20px wide day columns: 305 aims at the same day as 300
    await dragOver(row, 305)
    expect(updates.count).toBe(0)

    await dragOver(row, 400)
    expect(updates.count).toBe(1)
    wrapper.unmount()
  })

  test('moves the forbidden pill with the cursor without rendering', async () => {
    const { updates, wrapper } = mountCounted({
      assignRule: () => 'task_type',
      draggedItems: [task]
    })
    const row = wrapper.find('.children[data-root-element-id]')
    await row.trigger('dragenter', { clientX: 300 })
    await nextTick()

    updates.count = 0
    await dragOver(row, 310)
    expect(updates.count).toBe(0)
    expect(row.element.style.getPropertyValue('--drop-message-left')).toBe(
      '326px'
    )
    wrapper.unmount()
  })
})

describe('Schedule widget - root row name', () => {
  let rafSpy

  beforeEach(() => {
    // the grab is throttled through requestAnimationFrame, which never fires
    // on its own in jsdom
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  // The grab of the names column keeps the pressed element under the pointer,
  // so the browser clicks it on the release.
  const grabName = async (wrapper, fromY, toY, target = '.root-element-name') => {
    const name = wrapper.find(target)
    await name.trigger('mousedown', { clientY: fromY })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientY: toY })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientY: toY })
    )
    await name.trigger('click', { clientY: toY })
  }

  test('a click on the name unfolds the row like its chevron', async () => {
    const rootElement = buildRootElement()
    const wrapper = mountRootBar(rootElement)

    await wrapper.find('.root-element-name').trigger('click')

    expect(wrapper.emitted('root-element-expanded')[0][0]).toStrictEqual(
      rootElement
    )

    wrapper.unmount()
  })

  test('a grab of the names started on a name leaves its row as is', async () => {
    const wrapper = mountRootBar(buildRootElement())

    await grabName(wrapper, 300, 100)

    // sanity check: the grab scrolled the names
    expect(wrapper.find('.entities').element.scrollTop).toBe(200)
    expect(wrapper.emitted('root-element-expanded')).toBeFalsy()
    wrapper.unmount()
  })

  test('a click that slips by a few pixels still unfolds the row', async () => {
    const wrapper = mountRootBar(buildRootElement())

    await grabName(wrapper, 300, 296)

    expect(wrapper.emitted('root-element-expanded')).toHaveLength(1)
    wrapper.unmount()
  })

  test('a grab just longer than a slip leaves its row as is', async () => {
    const wrapper = mountRootBar(buildRootElement())

    await grabName(wrapper, 300, 295)

    expect(wrapper.emitted('root-element-expanded')).toBeFalsy()
    wrapper.unmount()
  })

  test('a click after a grab released off the name still unfolds the row', async () => {
    const wrapper = mountRootBar(buildRootElement())
    const name = wrapper.find('.root-element-name')
    // released under the column header: the browser clicks no name
    await name.trigger('mousedown', { clientY: 300 })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientY: 20 })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientY: 20 })
    )

    await grabName(wrapper, 300, 300)

    expect(wrapper.emitted('root-element-expanded')).toHaveLength(1)
    wrapper.unmount()
  })

  test('a grab of the names started on a chevron leaves its row as is', async () => {
    const wrapper = mountRootBar(buildRootElement())

    await grabName(wrapper, 300, 100, '.expand')

    expect(wrapper.find('.entities').element.scrollTop).toBe(200)
    expect(wrapper.emitted('root-element-expanded')).toBeFalsy()
    wrapper.unmount()
  })

  test('a click on a chevron that slips by a few pixels unfolds the row', async () => {
    const wrapper = mountRootBar(buildRootElement())

    await grabName(wrapper, 300, 297, '.expand')

    expect(wrapper.emitted('root-element-expanded')).toHaveLength(1)
    wrapper.unmount()
  })

  // A press on the button that schedules the undated tasks of a row is meant
  // for the button: the names do not follow the pointer away from it.
  test('a press on the button that schedules a row starts no grab', async () => {
    const root = {
      ...buildRootElement(),
      expanded: true,
      people: {},
      children: [
        {
          id: 'seq-1',
          object_id: 'seq-1',
          name: 'SEQ01',
          color: '#4a90e2',
          editable: true,
          expanded: true,
          loading: false,
          man_days: 0,
          startDate: moment('2026-08-10'),
          endDate: moment('2026-08-14'),
          children: new Map(),
          nbUndatedTasks: 3
        }
      ]
    }
    const wrapper = mountSchedule(
      {
        startDate: moment('2026-07-05'),
        endDate: moment('2026-10-23'),
        hierarchy: reactive([root]),
        subchildren: true,
        reassignable: true
      },
      { attachTo: document.body }
    )

    await grabName(wrapper, 300, 100, '.plan-entity')

    expect(wrapper.find('.entities').element.scrollTop).toBe(0)
    expect(wrapper.emitted('plan-entity')).toEqual([[root, root.children[0]]])
    wrapper.unmount()
  })
})

describe('Schedule widget - end of an interaction', () => {
  // An outside script can take the body out of the page: only the end of a
  // move, a resize or a grab resets its cursor.
  test.each(['mouseup', 'mouseleave', 'touchend', 'touchcancel'])(
    'leaves the page body alone on a %s without any interaction',
    type => {
      const wrapper = mountSchedule()
      const onError = vi.fn()
      window.addEventListener('error', onError)
      const body = document.body
      body.remove()

      document.dispatchEvent(new Event(type))

      document.documentElement.append(body)
      window.removeEventListener('error', onError)
      expect(onError).not.toHaveBeenCalled()
      wrapper.unmount()
    }
  )

  // A page that rebuilds its rows during a move or a resize replaces the bar
  // the widget changes: it reads this flag through its template ref to wait
  // for the drop.
  test.each(['.timebar-center', '.timebar-left-hand', '.timebar-right-hand'])(
    'flags a date edit from the press on %s to the drop',
    async handle => {
      const widget = ref(null)
      const host = {
        render: () =>
          h(Schedule, {
            ref: widget,
            startDate: moment('2026-07-05'),
            endDate: moment('2026-10-23'),
            hierarchy: [buildRootElement()],
            zoomLevel: 2,
            withMilestones: false,
            isLoading: false
          })
      }
      const wrapper = mount(host, {
        global: { stubs: { RouterLink: true } },
        attachTo: document.body
      })

      await wrapper.find(handle).trigger('mousedown', { clientX: 500 })
      const isEditingBeforeDrop = widget.value.isEditingDates
      document.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, clientX: 500 })
      )

      const isEditingAfterDrop = widget.value.isEditingDates
      wrapper.unmount()
      expect(isEditingBeforeDrop).toBe(true)
      expect(isEditingAfterDrop).toBe(false)
    }
  )

  // The timeline content ends with its last row: a click below it or on the
  // scrollbar starts nothing, yet it still closes the side panel.
  test('unselects on a click below the rows', () => {
    const wrapper = mountSchedule({}, { attachTo: document.body })
    const area = wrapper.find('.timeline-content-wrapper').element

    area.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    area.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))

    expect(wrapper.emitted('task-unselected')).toHaveLength(1)
    wrapper.unmount()
  })
})

// The Today buttons of the schedule pages call scrollToToday.
describe('Schedule widget - today', () => {
  // the pages pass the UTC midnight of each day, as parseSimpleDate builds it
  const range = {
    startDate: parseSimpleDate('2026-08-01'),
    endDate: parseSimpleDate('2026-10-31')
  }

  const showTodayOn = day => {
    vi.setSystemTime(new Date(`${day}T15:00:00`))
    const wrapper = mountSchedule(range)
    wrapper.vm.scrollToToday()
    vi.advanceTimersByTime(20)
    const shown = {
      scrollLeft: wrapper.find('.timeline-content-wrapper').element.scrollLeft,
      marker: wrapper.find('.timeline-position.today').element.style.display
    }
    wrapper.unmount()
    return shown
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('scrolls to today and marks it, on the last day of the range too', () => {
    const middle = showTodayOn('2026-09-15')
    const lastDay = showTodayOn('2026-10-31')

    expect(middle.scrollLeft).toBeGreaterThan(0)
    expect(middle.marker).toBe('block')
    expect(lastDay.scrollLeft).toBeGreaterThan(middle.scrollLeft)
    expect(lastDay.marker).toBe('block')
  })

  // Where today lands, from the left of the timeline shown
  const todayShownAt = (scheduleWidth, timelineWidth) => {
    vi.setSystemTime(new Date('2026-09-15T15:00:00'))
    const wrapper = mountSchedule(range)
    const timeline = wrapper.find('.timeline-content-wrapper').element
    Object.defineProperty(wrapper.find('.schedule').element, 'offsetWidth', {
      value: scheduleWidth
    })
    Object.defineProperty(timeline, 'clientWidth', { value: timelineWidth })
    wrapper.vm.scrollToToday()
    vi.advanceTimersByTime(20)
    const markerLeft = parseFloat(
      wrapper.find('.timeline-position.today').element.style.left
    )
    const shownAt = markerLeft - timeline.scrollLeft
    wrapper.unmount()
    return shownAt
  }

  // A wide schedule keeps the place of its date; the schedule beside the
  // tasks of a task type, or one on a phone, has no room for that shift
  it('keeps today in view on a narrow schedule', () => {
    // (the bars start a few pixels after the marker of their day)
    expect(Math.abs(todayShownAt(1440, 1145) - (1440 / 2 - 295))).toBeLessThan(5)
    const narrow = todayShownAt(444, 444)
    expect(narrow).toBeGreaterThan(0)
    expect(narrow).toBeLessThan(444 / 2)
  })

  // The arrows of the studio schedule step from the date shown.
  it('steps by a day, a week or a month from the date shown', () => {
    const wrapper = mountSchedule(range)
    const scrollLeft = () =>
      wrapper.find('.timeline-content-wrapper').element.scrollLeft
    const scrollLeftOf = day => {
      wrapper.vm.scrollToDate(parseSimpleDate(day))
      vi.advanceTimersByTime(20)
      return scrollLeft()
    }
    const step = (amount, unit) => {
      wrapper.vm.scrollByPeriod(amount, unit)
      vi.advanceTimersByTime(20)
      return scrollLeft()
    }
    const expected = {
      nextDay: scrollLeftOf('2026-09-02'),
      nextWeek: scrollLeftOf('2026-09-08'),
      previousMonth: scrollLeftOf('2026-08-01')
    }

    scrollLeftOf('2026-09-01')
    expect(step(1, 'days')).toBe(expected.nextDay)
    scrollLeftOf('2026-09-01')
    expect(step(1, 'weeks')).toBe(expected.nextWeek)
    scrollLeftOf('2026-09-01')
    expect(step(-1, 'months')).toBe(expected.previousMonth)
    wrapper.unmount()
  })

  // A page that grows the window reads it first, to come back to it.
  it('gives the date it shows', () => {
    const wrapper = mountSchedule(range)
    Object.defineProperty(wrapper.find('.schedule').element, 'offsetWidth', {
      value: 1440
    })
    Object.defineProperty(
      wrapper.find('.timeline-content-wrapper').element,
      'clientWidth',
      { value: 1145 }
    )
    wrapper.vm.scrollToDate(parseSimpleDate('2026-09-03'))
    vi.advanceTimersByTime(20)

    // through what the page reaches by its template ref
    const { getShownDate } = wrapper.vm.$.exposed
    const shown = getShownDate()
    expect(shown.format('YYYY-MM-DD')).toBe('2026-09-03')
    shown.add(1, 'months')
    expect(getShownDate().format('YYYY-MM-DD')).toBe('2026-09-03')
    wrapper.unmount()
  })

  // Doing nothing there made the button look broken.
  it('goes to the range end closest to a today out of the range', () => {
    const before = showTodayOn('2026-07-01')
    const after = showTodayOn('2026-12-15')

    expect(before.scrollLeft).toBe(showTodayOn('2026-08-01').scrollLeft)
    expect(after.scrollLeft).toBe(showTodayOn('2026-10-31').scrollLeft)
    expect([before.marker, after.marker]).toEqual(['none', 'none'])
  })
})

// The browser still delivers a scroll queued before the unmount (the pages
// scroll the timeline right after loading), once the template refs are null.
describe('Schedule widget - timeline scroll', () => {
  const mountCatchingErrors = errors =>
    mountSchedule(
      {},
      {
        global: {
          stubs: { RouterLink: true },
          config: { errorHandler: err => errors.push(err) }
        }
      }
    )

  it('keeps the entity list in line with the timeline', () => {
    const errors = []
    const wrapper = mountCatchingErrors(errors)
    const timeline = wrapper.find('.timeline-content-wrapper').element
    timeline.scrollTop = 40

    timeline.dispatchEvent(new Event('scroll'))

    expect(wrapper.find('.entities').element.scrollTop).toBe(40)
    expect(errors).toEqual([])
    wrapper.unmount()
  })

  it('ignores a scroll that reaches the detached timeline', () => {
    const errors = []
    const wrapper = mountCatchingErrors(errors)
    const timeline = wrapper.find('.timeline-content-wrapper').element
    wrapper.unmount()

    timeline.dispatchEvent(new Event('scroll'))

    expect(errors).toEqual([])
  })
})

// The browser scrolls the timeline on its own, and the names and the dates
// follow it at its scroll event: the schedule takes the wheel to move them in
// the same frame.
describe('Schedule widget - wheel over the schedule', () => {
  // the events take their time stamp from Date.now: a slow run must not
  // split a swipe in two
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // stops the scroll at both ends, as a browser does
  const clampScroll = (element, property, max) => {
    let position = 0
    Object.defineProperty(element, property, {
      get: () => position,
      set: value => {
        position = Math.min(Math.max(value, 0), max)
      }
    })
  }

  // the wheel events in order, a number being a pause in milliseconds; a
  // wheel may name its own event, wheel.shift for instance
  const wheelOver = async (selector, wheels, options = {}) => {
    const { event = 'wheel', maxLeft, maxTop } = options
    const wrapper = mountSchedule({}, { attachTo: document.body })
    const timeline = wrapper.find('.timeline-content-wrapper').element
    // jsdom lays nothing out
    Object.defineProperty(timeline, 'clientHeight', { value: 500 })
    Object.defineProperty(timeline, 'clientWidth', { value: 800 })
    if (maxTop !== undefined) clampScroll(timeline, 'scrollTop', maxTop)
    if (maxLeft !== undefined) clampScroll(timeline, 'scrollLeft', maxLeft)
    const prevented = []
    const onWheel = event => prevented.push(event.defaultPrevented)
    document.addEventListener('wheel', onWheel)
    const target = wrapper.find(selector)

    wheels.forEach(wheel => {
      if (typeof wheel === 'number') {
        vi.advanceTimersByTime(wheel)
      } else {
        const { event: wheelEvent = event, ...init } = wheel
        target.trigger(wheelEvent, init)
      }
    })
    await nextTick()

    document.removeEventListener('wheel', onWheel)
    const result = {
      top: timeline.scrollTop,
      left: timeline.scrollLeft,
      names: wrapper.find('.entities').element.scrollTop,
      dates: wrapper.find('.timeline-header').element.scrollLeft,
      prevented
    }
    wrapper.unmount()
    return result
  }
  const wheelOverTimeline = (wheels, options) =>
    wheelOver('.timeline-content', wheels, options)

  test.each(['.entity-name-list', '.timeline-content', '.timeline-header'])(
    'moves the timeline and the names at once under a wheel over %s',
    async selector => {
      expect(await wheelOver(selector, [{ deltaY: 120 }])).toEqual({
        top: 120,
        left: 0,
        names: 120,
        dates: 0,
        prevented: [true]
      })
    }
  )

  it('moves the dates at once under a sideways wheel', async () => {
    expect(await wheelOverTimeline([{ deltaX: 50 }])).toMatchObject({
      left: 50,
      dates: 50
    })
  })

  it('turns a Shift+wheel sideways, as the browser does', async () => {
    const options = { event: 'wheel.shift' }

    expect(await wheelOverTimeline([{ deltaY: 50 }], options)).toMatchObject({
      top: 0,
      left: 50
    })
  })

  it('leaves a wheel past the end of the timeline to the page', async () => {
    const options = { maxTop: 400 }

    expect(await wheelOverTimeline([{ deltaY: -120 }], options)).toMatchObject({
      top: 0,
      prevented: [false]
    })
  })

  // The browser would scroll the timeline along the other axis.
  it('keeps a swipe past the end of the timeline from scrolling the other way', async () => {
    const swipe = [
      { deltaX: 10, deltaY: 1 },
      { deltaX: 12, deltaY: 2 }
    ]

    expect(await wheelOverTimeline(swipe, { maxLeft: 0 })).toMatchObject({
      top: 0,
      left: 0,
      prevented: [true, true]
    })
  })

  it('keeps a Shift+wheel past the end of the timeline from scrolling the other way', async () => {
    const options = { event: 'wheel.shift', maxLeft: 0 }

    expect(
      await wheelOverTimeline([{ deltaY: 10 }, { deltaY: 10 }], options)
    ).toMatchObject({ top: 0, left: 0, prevented: [true, true] })
  })

  // The browser keeps a trackpad swipe on one axis, yet its wheel events
  // carry a little of the other one.
  it('keeps a vertical trackpad swipe from drifting sideways', async () => {
    const swipe = [
      { deltaX: 1, deltaY: 10 },
      { deltaX: 2, deltaY: 12 },
      { deltaX: -1, deltaY: 8 },
      // the end of a swipe gets noisy
      { deltaX: 2, deltaY: 1 },
      { deltaX: 1, deltaY: 0 }
    ]

    expect(await wheelOverTimeline(swipe)).toEqual({
      top: 31,
      left: 0,
      names: 31,
      dates: 0,
      // the browser would scroll sideways what is left to it
      prevented: Array(5).fill(true)
    })
  })

  it('keeps a sideways trackpad swipe from drifting vertically', async () => {
    const swipe = [
      { deltaX: 10, deltaY: 1 },
      { deltaX: 12, deltaY: 2 },
      { deltaX: 8, deltaY: 1 }
    ]

    expect(await wheelOverTimeline(swipe)).toMatchObject({
      top: 0,
      left: 30,
      dates: 30
    })
  })

  it('turns sideways once the swipe clearly does', async () => {
    const down = Array(3).fill({ deltaY: 10 })
    const sideways = Array(4).fill({ deltaX: 10 })

    const { top, left } = await wheelOverTimeline([...down, ...sideways])

    expect(top).toBe(30)
    expect(left).toBeGreaterThan(0)
  })

  it('weighs the axis afresh after a pause between two swipes', async () => {
    const down = Array(3).fill({ deltaY: 10 })
    const sideways = [
      { deltaX: 8, deltaY: 2 },
      { deltaX: 11, deltaY: 1 },
      { deltaX: 14, deltaY: 1 }
    ]

    expect(await wheelOverTimeline([...down, 300, ...sideways])).toMatchObject(
      { top: 30, left: 33 }
    )
  })

  // Shift turns the wheel on purpose: no noise to outweigh.
  it('turns the wheel as soon as Shift is pressed or released', async () => {
    const down = { deltaY: 100 }
    const sideways = { event: 'wheel.shift', deltaY: 100 }

    expect(
      await wheelOverTimeline([down, down, sideways, sideways, sideways, down])
    ).toMatchObject({ top: 300, left: 300 })
  })

  it('keeps a trackpad swipe on one axis while Shift is held', async () => {
    const swipe = [
      { deltaX: 1, deltaY: 10 },
      { deltaX: 2, deltaY: 12 },
      { deltaX: 2, deltaY: 1 }
    ]
    const options = { event: 'wheel.shift' }

    expect(await wheelOverTimeline(swipe, options)).toMatchObject({
      top: 23,
      left: 0
    })
  })

  // Shift turns an event without a sideways delta only, as the browser does.
  it('follows a trackpad swipe with Shift held event by event', async () => {
    const swipe = [{ deltaX: 0, deltaY: 1 }, ...Array(3).fill({ deltaX: 10 })]
    const options = { event: 'wheel.shift' }

    expect(await wheelOverTimeline(swipe, options)).toMatchObject({
      top: 0,
      left: 31
    })
  })

  it('steps a row per line of a wheel counted in lines', async () => {
    const lines = { deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE }

    expect((await wheelOverTimeline([lines])).top).toBe(120)
  })

  it('steps the visible size per page of a wheel counted in pages', async () => {
    const page = { deltaMode: WheelEvent.DOM_DELTA_PAGE }

    const down = await wheelOverTimeline([{ ...page, deltaY: 1 }])
    const sideways = await wheelOverTimeline([{ ...page, deltaX: 1 }])

    expect([down.top, sideways.left]).toEqual([500, 800])
  })

  it('leaves a Ctrl+wheel to the browser zoom', async () => {
    // a ctrlKey option would hit the read-only property of the event
    const options = { event: 'wheel.ctrl' }

    expect(await wheelOverTimeline([{ deltaY: 120 }], options)).toEqual({
      top: 0,
      left: 0,
      names: 0,
      dates: 0,
      prevented: [false]
    })
  })
})

// The task type, entity and person schedules estimate each task in a field
// next to its name.
describe('Schedule widget - estimation field', () => {
  // Monday 31 August, one working day
  const buildTaskElement = () => ({
    id: 'task-1',
    name: 'Characters / Cat',
    editable: true,
    estimation: 8 * 60,
    man_days: 8 * 60,
    startDate: moment('2026-08-31'),
    endDate: moment('2026-08-31'),
    children: []
  })

  afterEach(() => {
    organisation.format_duration_in_hours = false
  })

  // The value is shown in the unit printed next to it: a typed one is read
  // in that unit too.
  it.each([
    ['hours', true, '8', '16'],
    ['days', false, '1', '2']
  ])(
    'reads the estimation typed in %s',
    async (_, isDurationInHours, shown, typed) => {
      organisation.format_duration_in_hours = isDurationInHours
      const task = buildTaskElement()
      const wrapper = mountSchedule({
        hierarchy: [{ ...person, editable: false, children: [task] }],
        isEstimationLinked: true
      })
      const input = wrapper.find('.man-days-unit-wrapper input')

      expect(input.element.value).toBe(shown)

      await input.setValue(typed)

      expect(wrapper.emitted('estimation-changed')).toEqual([
        [{ taskId: 'task-1', estimation: 16 * 60, item: task, daysOff: [] }]
      ])
      expect([task.estimation, task.man_days]).toEqual([16 * 60, 16 * 60])
      expect(task.endDate.format('YYYY-MM-DD')).toBe('2026-09-01')
      expect(input.element.value).toBe(typed)
      wrapper.unmount()
    }
  )

  // Types into a number field key by key the way a browser does: the field
  // keeps the text typed, which reads as an empty value with a bad input
  // while it is no number yet ("1."), and a value the page sets replaces
  // that text.
  const typeKeys = async (input, keys) => {
    const field = input.element
    const { get, set } = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )
    let text = ''
    let written
    Object.defineProperty(field, 'value', {
      configurable: true,
      get: () => get.call(field),
      set: value => {
        written = String(value)
        set.call(field, value)
      }
    })
    for (const key of keys) {
      text += key
      set.call(field, text)
      const badInput = get.call(field) === '' && text !== ''
      Object.defineProperty(field, 'validity', {
        configurable: true,
        value: { badInput }
      })
      written = null
      field.dispatchEvent(new Event('input'))
      await nextTick()
      if (written !== null) text = written
    }
    delete field.value
    delete field.validity
    return text
  }

  const typedEstimations = wrapper =>
    wrapper.emitted('estimation-changed').map(([{ estimation }]) => estimation)

  // The pages hand reactive rows over: each estimation typed re-renders the
  // field, which wrote "1." and "1.0" back as 0 and 1, so typing 1.05 gave 5.
  it.each([
    ['days', false, [480, 480, 504]],
    ['hours', true, [60, 60, 63]]
  ])(
    'keeps the decimals typed key by key in %s',
    async (_, isDurationInHours, estimations) => {
      organisation.format_duration_in_hours = isDurationInHours
      const task = buildTaskElement()
      const wrapper = mountSchedule({
        hierarchy: reactive([{ ...person, editable: false, children: [task] }]),
        isEstimationLinked: true
      })
      const input = wrapper.find('.man-days-unit-wrapper input')

      expect(await typeKeys(input, '1.05')).toBe('1.05')
      expect(typedEstimations(wrapper)).toEqual(estimations)
      expect(task.estimation).toBe(estimations[2])
      wrapper.unmount()
    }
  )

  it('keeps the decimals typed key by key in the root field', async () => {
    const rootElement = { ...person, man_days: 0, children: [] }
    const wrapper = mountSchedule({
      hierarchy: reactive([rootElement]),
      // a page that applies the estimation to the row, dates included
      onEstimationChanged: ({ estimation, item }) => {
        item.man_days = estimation
        item.endDate = item.startDate.clone()
      }
    })
    const input = wrapper.find('.man-day-input')

    expect(await typeKeys(input, '1.05')).toBe('1.05')
    expect(typedEstimations(wrapper)).toEqual([480, 480, 504])
    wrapper.unmount()
  })

  // A valid number, it saved -480 minutes.
  it('ignores a negative entry', async () => {
    const task = buildTaskElement()
    const wrapper = mountSchedule({
      hierarchy: reactive([{ ...person, editable: false, children: [task] }]),
      isEstimationLinked: true
    })
    const input = wrapper.find('.man-days-unit-wrapper input')

    expect(await typeKeys(input, '-1')).toBe('-1')
    expect(wrapper.emitted('estimation-changed')).toBeUndefined()
    expect([task.estimation, task.man_days]).toEqual([8 * 60, 8 * 60])
    await input.trigger('blur')

    // the day stored comes back
    expect(input.element.value).toBe('1')
    wrapper.unmount()
  })

  it('shows the estimation in its format once the field is left', async () => {
    const task = buildTaskElement()
    const wrapper = mountSchedule({
      hierarchy: reactive([{ ...person, editable: false, children: [task] }]),
      isEstimationLinked: true
    })
    const input = wrapper.find('.man-days-unit-wrapper input')

    expect(await typeKeys(input, '1.50')).toBe('1.50')
    await input.trigger('blur')

    expect(input.element.value).toBe('1.5')
    expect(typedEstimations(wrapper)).toEqual([480, 720, 720])
    wrapper.unmount()
  })

  // As on the Main Schedule: editable child rows, man-days hidden.
  it('shows no estimation on a child row when the man-days are hidden', () => {
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, children: [buildTaskElement()] }],
      hideManDays: true
    })
    const childLine = wrapper.find('.child-name .entity-line')

    expect(childLine.text()).toBe('Characters / Cat')
    expect(childLine.find('.man-days-unit').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the estimation of a read-only child row', () => {
    const wrapper = mountSchedule({
      hierarchy: [
        { ...person, children: [{ ...buildTaskElement(), editable: false }] }
      ]
    })
    const childLine = wrapper.find('.child-name .entity-line')

    expect(childLine.find('span.man-days-unit').text()).toMatch(/^1\b/)
    wrapper.unmount()
  })
})

// Production schedule shape: a task type row, entity rows below it, and one
// person row per assignee holding the task bars. The dates are UTC midnights,
// as the pages parse them: a drag snaps a bar to a UTC midnight, which a
// local moment reads as the day before west of UTC.
const buildSubchildrenHierarchy = (nbEntities = 3) => {
  const root = {
    id: 'tt-1',
    task_type_id: 'tt-1',
    name: 'Shot / Animation',
    color: '#4a90e2',
    editable: true,
    expanded: true,
    loading: false,
    man_days: 0,
    daysOff: [],
    startDate: moment.utc('2026-08-03'),
    endDate: moment.utc('2026-10-23'),
    people: { 'person-1': { ...person, daysOff: [] } },
    children: []
  }
  for (let e = 0; e < nbEntities; e++) {
    const child = {
      id: `seq-${e}`,
      object_id: `seq-${e}`,
      name: `SEQ${e}`,
      color: '#4a90e2',
      editable: true,
      expanded: true,
      loading: false,
      startDate: moment.utc('2026-08-03'),
      endDate: moment.utc('2026-10-23'),
      parentElement: root,
      children: new Map()
    }
    const task = {
      id: `task-${e}`,
      type: 'Task',
      entity_id: `shot-${e}`,
      entity_type_id: `seq-${e}`,
      entity: { name: `SH${e}` },
      assignees: ['person-1'],
      startDate: moment.utc('2026-08-10').add(e * 7, 'days'),
      endDate: moment.utc('2026-08-14').add(e * 7, 'days'),
      editable: true,
      unresizable: false,
      line: 0,
      parentElement: child
    }
    child.children.set('person-1', [task])
    root.children.push(child)
  }
  return reactive([root])
}

const mountSubchildren = (hierarchy, props = {}) =>
  mountSchedule(
    {
      startDate: moment.utc('2026-08-01'),
      endDate: moment.utc('2026-10-31'),
      hierarchy,
      reassignable: true,
      subchildren: true,
      clipChildren: true,
      isEstimationLinked: true,
      ...props
    },
    { attachTo: document.body }
  )

const selectBar = async (wrapper, bar) => {
  await bar.trigger('mousedown', { clientX: 300 })
  document.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, clientX: 300 })
  )
  await nextTick()
}

const dragFrom = async (wrapper, handle, fromX, toX) => {
  await handle.trigger('mousedown', { clientX: fromX })
  document.dispatchEvent(
    new MouseEvent('mousemove', { bubbles: true, clientX: toX })
  )
  await nextTick()
}

// A page puts back a bar whose change Zou refuses: the widget stamps the
// dates and the estimation the bar had as the change started, on every
// schedule, clipped or not.
describe('Schedule widget - origin of a changed bar', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  const fmt = date => date.format('YYYY-MM-DD')
  const buildTaskBar = () => ({
    id: 'task-1',
    name: 'Characters / Cat / Modeling',
    editable: true,
    estimation: 8 * 60,
    man_days: 8 * 60,
    startDate: moment('2026-08-31'),
    endDate: moment('2026-09-01'),
    children: []
  })

  it('stamps where a dragged bar started on a schedule without clip', async () => {
    const task = buildTaskBar()
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, children: [task] }]
    })
    const bar = wrapper
      .findAll('.timebar-center')
      .find(({ element }) => !element.closest('.root-element'))

    // zoom level 2 is 20px a day: a 200px drag is 10 days
    await bar.trigger('mousedown', { clientX: 300 })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 500 })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 500 })
    )
    await nextTick()

    expect(wrapper.emitted('item-changed')).toHaveLength(1)
    expect(fmt(task.startDate)).not.toBe('2026-08-31')
    expect([
      fmt(task._dragOrigStartDate),
      fmt(task._dragOrigEndDate),
      task._dragOrigEstimation
    ]).toEqual(['2026-08-31', '2026-09-01', 8 * 60])
    wrapper.unmount()
  })

  // A refused task of a confirmed move goes back with its estimation.
  it('stamps the estimation of the tasks under a dragged row', async () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [row] = hierarchy[0].children
    const [task] = row.children.get('person-1')
    task.estimation = 3 * 8 * 60
    row.endDate = moment.utc('2026-09-30')
    const wrapper = mountSubchildren(hierarchy)
    const bar = wrapper
      .findAll('.timebar-center')
      .find(
        ({ element }) =>
          !element.closest('.root-element') && !element.closest('.subchild')
      )

    await bar.trigger('mousedown', { clientX: 300 })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 500 })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 500 })
    )
    await nextTick()

    expect(task._dragOrigEstimation).toBe(3 * 8 * 60)
    wrapper.unmount()
  })

  it('stamps the dates and the estimation a typed estimation replaces', async () => {
    const task = buildTaskBar()
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, editable: false, children: [task] }],
      isEstimationLinked: true
    })

    await wrapper.find('.man-days-unit-wrapper input').setValue('3')

    expect([task.estimation, fmt(task.endDate)]).toEqual([
      24 * 60,
      '2026-09-02'
    ])
    expect([
      fmt(task._dragOrigStartDate),
      fmt(task._dragOrigEndDate),
      task._dragOrigEstimation
    ]).toEqual(['2026-08-31', '2026-09-01', 8 * 60])
    wrapper.unmount()
  })
})

describe('Schedule widget - week zoom columns', () => {
  // The header and the line layout count weeks from Monday, while the bar
  // positions counted days / 7 from the schedule start, a Tuesday here:
  // bars of two different weeks landed in one column, on separate lines.
  it('places the bars on the Monday-aligned week of their dates', async () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    const [wednesday] = row.children.get('person-1')
    wednesday.startDate = moment.utc('2026-10-21')
    wednesday.endDate = moment.utc('2026-10-23')
    const monday = {
      ...wednesday,
      id: 'task-monday',
      startDate: moment.utc('2026-10-26'),
      endDate: moment.utc('2026-10-27')
    }
    const straddling = {
      ...wednesday,
      id: 'task-straddling',
      startDate: moment.utc('2026-10-23'),
      endDate: moment.utc('2026-10-26')
    }
    row.children.set('person-1', [wednesday, monday, straddling])
    const wrapper = mountSubchildren(hierarchy, {
      startDate: moment.utc('2026-09-01'),
      endDate: moment.utc('2026-12-31'),
      zoomLevel: 1
    })
    wrapper.vm.refreshItemPositions(root)
    await nextTick()

    const bars = wrapper
      .findAll('.subchild .timebar')
      .map(bar => [bar.element.style.left, bar.element.style.width, bar.element.style.top])
    // the header starts on Monday 7 September: 21 October is its 7th week
    expect(bars).toEqual([
      ['123px', '16px', '5px'],
      ['143px', '16px', '5px'],
      ['123px', '34px', '43px']
    ])
    wrapper.unmount()
  })
})

// The header weeks start on Monday, as ISO weeks do. The week of the English
// locale starts on Sunday and holds 1 January: it numbered Monday
// 28 December 2026 1 instead of 53, and most weeks of 2027 one too high.
describe('Schedule widget - week numbers', () => {
  const range = {
    startDate: moment.utc('2026-12-21'),
    endDate: moment.utc('2027-01-17')
  }

  afterEach(() => {
    translate.mockImplementation(key => key)
  })

  it('numbers the weeks of the day columns as ISO weeks', () => {
    expect(moment.locale()).toBe('en')
    const wrapper = mountSchedule({ ...range, zoomLevel: 2 })

    const numbers = wrapper
      .findAll('.day.new-week .week-number')
      .map(number => number.text())
    expect(numbers).toEqual(['52', '53', '1', '2'])
    wrapper.unmount()
  })

  it('numbers the week columns as ISO weeks', () => {
    expect(moment.locale()).toBe('en')
    translate.mockImplementation((key, params) => params?.start ?? key)
    const wrapper = mountSchedule({ ...range, zoomLevel: 1 })

    const numbers = Object.fromEntries(
      wrapper
        .findAll('.day.week')
        .map(week => [
          week.attributes('title').split('\n')[1],
          week.find('.day-number').text()
        ])
    )
    expect(numbers['2026-12-28']).toBe('53')
    expect(numbers['2027-01-04']).toBe('1')
    wrapper.unmount()
  })
})

describe('Schedule widget - day columns', () => {
  afterEach(() => {
    profile.dateFormat = 'YYYY-MM-DD'
    translate.mockImplementation(key => key)
  })

  const dayColumns = wrapper =>
    wrapper.findAll('.date-name').map(column => {
      const dayName = column.find('.day-name')
      return {
        month: column.find('.month-name').exists()
          ? column.find('.month-name').text()
          : null,
        week: column.find('.week-number').exists()
          ? column.find('.week-number').text()
          : null,
        day: dayName.text().replace(/\s+/g, ' '),
        off: column.find('.day-off-icon').exists(),
        classes: dayName.classes().filter(name => name !== 'day-name')
      }
    })

  it('labels each day of the range', () => {
    expect(moment.locale()).toBe('en')
    const wrapper = mountSchedule({
      startDate: moment.utc('2026-10-28'),
      endDate: moment.utc('2026-11-03'),
      daysOff: [{ date: '2026-10-30' }],
      zoomLevel: 4
    })

    expect(dayColumns(wrapper)).toEqual([
      {
        month: null,
        week: null,
        day: 'W / 28',
        off: false,
        classes: ['new-month']
      },
      { month: null, week: null, day: 'T / 29', off: false, classes: [] },
      {
        month: null,
        week: null,
        day: 'F / 30',
        off: true,
        classes: ['day-name-off']
      },
      {
        month: null,
        week: null,
        day: 'S / 31',
        off: false,
        classes: ['weekend']
      },
      {
        month: 'November 2026',
        week: null,
        day: 'S / 01',
        off: false,
        classes: ['new-month', 'weekend']
      },
      {
        month: null,
        week: '45',
        day: 'M / 02',
        off: false,
        classes: ['new-week']
      },
      { month: null, week: null, day: 'T / 03', off: false, classes: [] }
    ])
    wrapper.unmount()
  })

  it('names the month and the week on the first day without a start of either', () => {
    const wrapper = mountSchedule({
      startDate: moment.utc('2026-10-20'),
      endDate: moment.utc('2026-10-22'),
      zoomLevel: 2
    })

    expect(dayColumns(wrapper)).toEqual([
      {
        month: 'October 2026',
        week: '43',
        day: '20',
        off: false,
        classes: ['new-week', 'new-month']
      },
      { month: null, week: null, day: '21', off: false, classes: [] },
      { month: null, week: null, day: '22', off: false, classes: [] }
    ])
    wrapper.unmount()
  })

  it('gives each day its date in the format of the user', () => {
    profile.dateFormat = 'DD/MM/YYYY'
    const wrapper = mountSchedule({
      startDate: moment.utc('2026-10-31'),
      endDate: moment.utc('2026-11-02'),
      zoomLevel: 2
    })

    expect(
      wrapper.findAll('.day-name').map(day => day.attributes('title'))
    ).toEqual(['Saturday 31/10/2026', 'Sunday 01/11/2026', 'Monday 02/11/2026'])
    wrapper.unmount()
  })

  // Beside the day number, as the closure icon: a column of 20px has no
  // room for it, the gray of the day and its title still tell
  it('marks a day off of the person with an icon in columns of 40px', () => {
    const daysOff = [{ id: 'd-1', date: '2026-10-29' }]
    const range = {
      startDate: moment.utc('2026-10-28'),
      endDate: moment.utc('2026-10-30'),
      daysOff
    }
    const narrow = mountSchedule({ ...range, zoomLevel: 2 })
    const wide = mountSchedule({ ...range, zoomLevel: 3 })

    expect(narrow.findAll('.day-name')[1].classes()).toContain('day-name-off')
    expect(narrow.find('.day-name .day-off-icon').exists()).toBe(false)
    const icons = wide.findAll('.day-name .day-number .day-off-icon')
    expect(icons).toHaveLength(1)
    expect(wide.findAll('.day-name')[1].find('.day-off-icon').exists()).toBe(
      true
    )
    narrow.unmount()
    wide.unmount()
  })

  it('names the days off of the person under the date', () => {
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountSchedule({
      startDate: moment.utc('2026-10-28'),
      endDate: moment.utc('2026-10-30'),
      daysOff: [
        { id: 'd-1', date: '2026-10-28', description: 'Vacation' },
        { id: 'd-2', date: '2026-10-30', description: null }
      ],
      zoomLevel: 2
    })

    expect(
      wrapper.findAll('.day-name').map(day => day.attributes('title'))
    ).toEqual([
      'Wednesday 2026-10-28\ndays_off.off_day {"description":"Vacation"}',
      'Thursday 2026-10-29',
      'Friday 2026-10-30\ndays_off.default_description'
    ])
    wrapper.unmount()
  })
})

describe('Schedule widget - person rows', () => {
  let rafSpy

  // A task with two assignees sits in both person rows as the same object:
  // the line computed for the second row overwrote the first, and the bar
  // landed on another task of the first row.
  it('lays a task shared by two person rows out in each row', async () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    const [other] = row.children.get('person-1')
    const shared = {
      ...other,
      id: 'task-shared',
      entity: { name: 'SH9' },
      assignees: ['person-1', 'person-2'],
      startDate: moment.utc('2026-08-12'),
      endDate: moment.utc('2026-08-18')
    }
    root.people['person-2'] = { ...person, id: 'person-2', daysOff: [] }
    row.children = new Map([
      ['person-1', [other, shared]],
      ['person-2', [shared]]
    ])
    const wrapper = mountSubchildren(hierarchy)
    wrapper.vm.refreshItemPositions(root)
    await nextTick()

    const rows = wrapper.findAll('.subchild')
    const tops = rows.map(personRow =>
      personRow.findAll('.timebar').map(bar => bar.element.style.top)
    )
    expect(tops).toEqual([['5px', '43px'], ['5px']])
    expect(rows.map(personRow => personRow.element.style.height)).toEqual([
      '80px',
      '40px'
    ])
    wrapper.unmount()
  })

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  it('keeps the selection instance while a bar is resized', async () => {
    const hierarchy = buildSubchildrenHierarchy()
    const wrapper = mountSubchildren(hierarchy)
    const bar = wrapper.find('.subchild .timebar-center')
    await selectBar(wrapper, bar)
    const selection = wrapper.vm.selection
    const task = hierarchy[0].children[0].children.get('person-1')[0]

    await dragFrom(wrapper, wrapper.find('.subchild .timebar-right-hand'), 300, 360)

    // sanity check: the resize happened
    expect(task.endDate.isSame(moment.utc('2026-08-14'))).toBe(false)
    expect(wrapper.vm.selection).toBe(selection)
    wrapper.unmount()
  })

  it('formats the bar titles from raw moment objects', async () => {
    const hierarchy = buildSubchildrenHierarchy()
    const wrapper = mountSubchildren(hierarchy)
    const format = vi.spyOn(moment.fn, 'format')
    const task = hierarchy[0].children[0].children.get('person-1')[0]

    task.startDate = task.startDate.clone().add(1, 'days')
    await nextTick()

    // a moment read through the reactive hierarchy pays a proxy trap per
    // internal property access, on every bar at every render
    expect(format).toHaveBeenCalled()
    expect(format.mock.contexts.some(isReactive)).toBe(false)
    format.mockRestore()
    wrapper.unmount()
  })

  // Only the person row holding the task may update: the other rows are
  // their own components and nothing of theirs changed.
  const countUpdates = () => {
    const counts = {}
    const mixin = {
      updated() {
        const name = this.$options.__name
        if (name) counts[name] = (counts[name] || 0) + 1
      }
    }
    const reset = () => Object.keys(counts).forEach(key => delete counts[key])
    return { counts, mixin, reset }
  }

  const mountCounted = hierarchy => {
    const { counts, mixin, reset } = countUpdates()
    const wrapper = mountSchedule(
      {
        startDate: moment.utc('2026-08-01'),
        endDate: moment.utc('2026-10-31'),
        hierarchy,
        reassignable: true,
        subchildren: true,
        clipChildren: true,
        isEstimationLinked: true
      },
      {
        attachTo: document.body,
        global: { stubs: { RouterLink: true }, mixins: [mixin] }
      }
    )
    return { wrapper, counts, reset }
  }

  it('updates only the row holding the task on a selection', async () => {
    const { wrapper, counts, reset } = mountCounted(buildSubchildrenHierarchy())
    const bars = wrapper.findAll('.subchild .timebar-center')

    // the widget renders on the mousedown (selection, drag flag) and on
    // the mouseup (drag flag); the entity row and the person row holding
    // the task follow their selection, then show the handles once the
    // mouse is up
    await selectBar(wrapper, bars[0])
    expect(counts).toEqual({
      Schedule: 2,
      ScheduleEntityRow: 2,
      SchedulePersonRow: 2
    })

    reset()
    await selectBar(wrapper, bars[1])
    // the rows losing the selection, then the rows gaining it twice
    expect(counts).toEqual({
      Schedule: 2,
      ScheduleEntityRow: 3,
      SchedulePersonRow: 3
    })
    wrapper.unmount()
  })

  it('updates only the row holding the task on a move frame', async () => {
    const { wrapper, counts, reset } = mountCounted(buildSubchildrenHierarchy())
    const bar = wrapper.find('.subchild .timebar-center')
    await selectBar(wrapper, bar)
    await bar.trigger('mousedown', { clientX: 300 })
    await nextTick()

    reset()
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 360 })
    )
    await nextTick()

    expect(counts).toEqual({ SchedulePersonRow: 1 })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 360 })
    )
    wrapper.unmount()
  })

  it('updates only the row holding the task on a resize frame', async () => {
    const { wrapper, counts, reset } = mountCounted(buildSubchildrenHierarchy())
    await selectBar(wrapper, wrapper.find('.subchild .timebar-center'))
    const handle = wrapper.find('.subchild .timebar-right-hand')
    await handle.trigger('mousedown', { clientX: 300 })
    await nextTick()

    reset()
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 360 })
    )
    await nextTick()

    expect(counts).toEqual({ SchedulePersonRow: 1 })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 360 })
    )
    wrapper.unmount()
  })

  it('does not translate the day titles again on a widget render', async () => {
    const hierarchy = buildSubchildrenHierarchy()
    const wrapper = mountSubchildren(hierarchy, { withMilestones: true })
    expect(wrapper.find('.add-milestone').attributes('title')).toMatch(
      /\nschedule\.milestone\.add_milestone$/
    )
    translate.mockClear()

    // a line change re-renders the widget: 365 day cells must not each
    // call t() and format a date again (69 % of a drag frame in Firefox)
    hierarchy[0].children[0].children.get('person-1')[0].line = 1
    await nextTick()

    expect(translate).not.toHaveBeenCalledWith(
      'schedule.milestone.add_milestone',
      expect.anything()
    )
    wrapper.unmount()
  })
})

describe('Schedule widget - dragging an entity bar over its task rows', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  it('keeps moving the bar while the cursor crosses a person row', async () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    row.endDate = moment.utc('2026-09-30')
    const wrapper = mountSubchildren(hierarchy)

    // the entity bar sits between the root bar and the task bars
    const bar = wrapper
      .findAll('.timebar-center')
      .find(
        ({ element }) =>
          !element.closest('.root-element') && !element.closest('.subchild')
      )
    await bar.trigger('mousedown', { clientX: 300 })
    // the drag handler is on the document: the event bubbles from the row
    wrapper
      .find('.subchild.drop-item-target')
      .element.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, clientX: 500 })
      )
    await nextTick()

    expect(row.startDate.format('YYYY-MM-DD')).toBe('2026-08-13')
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 500 })
    )
    wrapper.unmount()
  })
})

describe('Schedule widget - drag with tasks', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  const fmt = date => date.format('YYYY-MM-DD')

  // zoom level 2 is 20px a day: a 200px drag is 10 days
  const dragBar = async (bar, options = {}) => {
    await bar.trigger('mousedown', { clientX: 300, ...options })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 500 })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 500 })
    )
    await nextTick()
  }

  it('moves the tasks along with their row', async () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    const [task] = row.children.get('person-1')
    row.endDate = moment.utc('2026-09-30')
    const wrapper = mountSubchildren(hierarchy)

    const bar = wrapper
      .findAll('.timebar-center')
      .find(
        ({ element }) =>
          !element.closest('.root-element') && !element.closest('.subchild')
      )
    await dragBar(bar)

    expect(fmt(row.startDate)).toBe('2026-08-13')
    expect([fmt(task.startDate), fmt(task.endDate)]).toEqual([
      '2026-08-20',
      '2026-08-24'
    ])
    expect(wrapper.emitted('item-changed').map(([item]) => item.id)).toEqual(
      ['seq-0']
    )
    wrapper.unmount()
  })

  it('leaves the tasks in place on a shift drag', async () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    const [task] = row.children.get('person-1')
    const taskDates = [fmt(task.startDate), fmt(task.endDate)]
    row.endDate = moment.utc('2026-09-30')
    const wrapper = mountSubchildren(hierarchy)

    const bar = wrapper
      .findAll('.timebar-center')
      .find(
        ({ element }) =>
          !element.closest('.root-element') && !element.closest('.subchild')
      )
    await dragBar(bar, { shiftKey: true })

    expect(fmt(row.startDate)).toBe('2026-08-13')
    expect([fmt(task.startDate), fmt(task.endDate)]).toEqual(taskDates)
    wrapper.unmount()
  })

  it('moves the tasks of every selected row', async () => {
    const hierarchy = buildSubchildrenHierarchy(2)
    const [root] = hierarchy
    const [first, second] = root.children
    const [firstTask] = first.children.get('person-1')
    first.endDate = moment.utc('2026-09-30')
    second.endDate = moment.utc('2026-09-30')
    const wrapper = mountSubchildren(hierarchy)

    const [firstBar, secondBar] = wrapper
      .findAll('.timebar-center')
      .filter(
        ({ element }) =>
          !element.closest('.root-element') && !element.closest('.subchild')
      )
    await selectBar(wrapper, firstBar)
    // the page snapped the task to a working day since the selection
    firstTask.startDate = moment.utc('2026-08-11')
    firstTask.endDate = moment.utc('2026-08-15')
    await nextTick()
    await secondBar.trigger('mousedown', {
      clientX: 300,
      ctrlKey: true
    })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 500 })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 500 })
    )
    await nextTick()

    expect(fmt(first.startDate)).toBe('2026-08-13')
    expect([fmt(firstTask.startDate), fmt(firstTask.endDate)]).toEqual([
      '2026-08-21',
      '2026-08-25'
    ])
    wrapper.unmount()
  })

  it('moves the rows and their tasks along with the root bar', async () => {
    const hierarchy = buildSubchildrenHierarchy(2)
    const [root] = hierarchy
    const [first, second] = root.children
    const [task] = second.children.get('person-1')
    root.endDate = moment.utc('2026-09-30')
    const wrapper = mountSubchildren(hierarchy)

    await dragBar(wrapper.find('.root-element .timebar-center'))

    expect(fmt(root.startDate)).toBe('2026-08-13')
    expect(fmt(first.startDate)).toBe('2026-08-13')
    expect([fmt(task.startDate), fmt(task.endDate)]).toEqual([
      '2026-08-27',
      '2026-08-31'
    ])
    wrapper.unmount()
  })
})

// A selected bar can be a different object from the bar shown: the task type
// page builds new ones on each task:update event, which Zou sends after every
// save, so a bar still selected after its resize, a multiple move, or a click
// changes object, and the Schedule tab gives a task one per assignee row.
describe('Schedule widget - selected bars and their objects', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  const fmt = date => date.format('YYYY-MM-DD')

  // UTC midnights, as in buildSubchildrenHierarchy
  const buildTask = (index, [startDate, endDate], parentElement) => ({
    id: `task-${index}`,
    name: `SH0${index}`,
    editable: true,
    unresizable: false,
    estimation: 8 * 60,
    man_days: 8 * 60,
    startDate: moment.utc(startDate),
    endDate: moment.utc(endDate),
    parentElement,
    children: []
  })

  // The Tasks tab: one hidden root holding a bar per task.
  const buildTaskListRows = (dates = [['2026-08-03', '2026-08-03']]) => {
    const person = { id: 'person-1', daysOff: [] }
    return reactive([
      {
        id: '',
        color: 'transparent',
        expanded: true,
        startDate: moment.utc('2026-08-03'),
        endDate: moment.utc('2026-08-31'),
        timesheet: [],
        children: dates.map((range, index) => buildTask(index, range, person))
      }
    ])
  }

  const mountTaskList = hierarchy =>
    mountSchedule(
      {
        hierarchy,
        hideEntities: true,
        hideRoot: true,
        invertLinesColor: true,
        isEstimationLinked: true
      },
      { attachTo: document.body }
    )

  // The Schedule tab: one row per assignee, where a task assigned to two
  // people is one bar object in each row (task-0 in both rows below).
  const buildAssigneeRows = datesByPerson =>
    reactive(
      Object.entries(datesByPerson).map(([id, dates]) => {
        const personRow = {
          id,
          name: id,
          editable: false,
          expanded: true,
          startDate: moment.utc('2026-08-03'),
          endDate: moment.utc('2026-08-31'),
          daysOff: [],
          timesheet: [],
          children: []
        }
        personRow.children = dates.map((range, index) =>
          buildTask(index, range, personRow)
        )
        return personRow
      })
    )

  const taskBars = wrapper =>
    wrapper
      .findAll('.timebar-center')
      .filter(({ element }) => !element.closest('.root-element'))

  // zoom level 2 is 20px a day. A mouse sends a move every few pixels, and
  // a few more while it rests on the last day.
  const WEEK_MOVES = [320, 340, 360, 380, 400, 420, 440, 441, 442]

  const dragOneWeek = async (bar, options = {}) => {
    await bar.trigger('mousedown', { clientX: 300, ...options })
    WEEK_MOVES.forEach(clientX => {
      document.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, clientX })
      )
    })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 442 })
    )
    await nextTick()
  }

  it('moves the bar shown once the page rebuilt it after a resize', async () => {
    const wrapper = mountTaskList(buildTaskListRows())
    await selectBar(wrapper, taskBars(wrapper)[0])
    await dragFrom(wrapper, wrapper.find('.timebar-right-hand'), 300, 360)
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 360 })
    )
    const [[resized]] = wrapper.emitted('item-changed')
    expect(fmt(resized.endDate)).toBe('2026-08-06')

    // the save of the resize comes back as a task:update event
    const rows = buildTaskListRows([['2026-08-03', '2026-08-06']])
    await wrapper.setProps({ hierarchy: rows })
    const [shownTask] = rows[0].children
    await dragOneWeek(taskBars(wrapper)[0])

    const [moved] = wrapper.emitted('item-changed')[1]
    expect(toRaw(moved)).toBe(toRaw(shownTask))
    expect([fmt(moved.startDate), fmt(moved.endDate)]).toEqual([
      '2026-08-10',
      '2026-08-13'
    ])
    wrapper.unmount()
  })

  it('moves every selected bar once the page rebuilt them', async () => {
    const dates = [
      ['2026-08-03', '2026-08-03'],
      ['2026-08-05', '2026-08-05']
    ]
    const wrapper = mountTaskList(buildTaskListRows(dates))
    const [first, second] = taskBars(wrapper)
    await selectBar(wrapper, first)
    await second.trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()

    const rows = buildTaskListRows(dates)
    await wrapper.setProps({ hierarchy: rows })
    await dragOneWeek(taskBars(wrapper)[0])

    expect(rows[0].children.map(task => fmt(task.startDate))).toEqual([
      '2026-08-10',
      '2026-08-12'
    ])
    const moved = wrapper.emitted('item-changed').map(([item]) => toRaw(item))
    expect(moved).toHaveLength(2)
    moved.forEach((item, index) => {
      expect(item).toBe(toRaw(rows[0].children[index]))
    })
    wrapper.unmount()
  })

  it('deselects a bar the rebuilt rows no longer hold', async () => {
    const dates = [
      ['2026-08-03', '2026-08-03'],
      ['2026-08-05', '2026-08-05']
    ]
    const wrapper = mountTaskList(buildTaskListRows(dates))
    await selectBar(wrapper, taskBars(wrapper)[0])

    // a search leaves the first task out of the rebuilt rows
    const rows = buildTaskListRows(dates)
    rows[0].children.shift()
    await wrapper.setProps({ hierarchy: rows })
    await dragOneWeek(taskBars(wrapper)[0], { ctrlKey: true })

    expect(wrapper.emitted('item-changed').map(([item]) => item.id)).toEqual([
      'task-1'
    ])
    expect(fmt(rows[0].children[0].startDate)).toBe('2026-08-12')
    wrapper.unmount()
  })

  it('moves the selected bars along with a bar added on a Ctrl drag', async () => {
    const dates = [
      ['2026-08-03', '2026-08-03'],
      ['2026-08-05', '2026-08-05']
    ]
    const wrapper = mountTaskList(buildTaskListRows(dates))
    await selectBar(wrapper, taskBars(wrapper)[0])

    const rows = buildTaskListRows(dates)
    await wrapper.setProps({ hierarchy: rows })
    await dragOneWeek(taskBars(wrapper)[1], { ctrlKey: true })

    expect(rows[0].children.map(task => fmt(task.startDate))).toEqual([
      '2026-08-10',
      '2026-08-12'
    ])
    wrapper.unmount()
  })

  it('moves the bar pressed in the row of another assignee', async () => {
    const hierarchy = buildAssigneeRows({
      'person-1': [['2026-08-03', '2026-08-03']],
      'person-2': [['2026-08-03', '2026-08-03']]
    })
    const wrapper = mountSchedule(
      { hierarchy, isEstimationLinked: true },
      { attachTo: document.body }
    )
    const [firstRowBar, secondRowBar] = taskBars(wrapper)
    await selectBar(wrapper, firstRowBar)

    await dragOneWeek(secondRowBar)

    const [firstRowTask, secondRowTask] = hierarchy.map(
      ({ children }) => children[0]
    )
    expect(fmt(secondRowTask.startDate)).toBe('2026-08-10')
    expect(fmt(firstRowTask.startDate)).toBe('2026-08-03')
    const [[moved]] = wrapper.emitted('item-changed')
    expect(toRaw(moved)).toBe(toRaw(secondRowTask))
    wrapper.unmount()
  })

  it('deselects a task on a Ctrl+click on its bar in another row', async () => {
    const wrapper = mountSchedule(
      {
        hierarchy: buildAssigneeRows({
          'person-1': [['2026-08-03', '2026-08-03']],
          'person-2': [['2026-08-03', '2026-08-03']]
        }),
        isEstimationLinked: true
      },
      { attachTo: document.body }
    )
    const [firstRowBar, secondRowBar] = taskBars(wrapper)
    await selectBar(wrapper, firstRowBar)
    expect(wrapper.findAll('.timebar.selected')).toHaveLength(2)

    await secondRowBar.trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()

    expect(wrapper.findAll('.timebar.selected')).toHaveLength(0)
    wrapper.unmount()
  })

  // A page can build its rows in a computed, as plain objects, while the
  // selection holds reactive proxies of them. mount() would make rows
  // passed as props reactive, so a parent component passes them.
  const mountPlainRows = rows =>
    mount(
      defineComponent({
        render: () =>
          h(Schedule, {
            startDate: moment.utc('2026-08-01'),
            endDate: moment.utc('2026-10-31'),
            hierarchy: rows,
            zoomLevel: 2,
            isEstimationLinked: true,
            withMilestones: false,
            isLoading: false
          })
      }),
      { global: { stubs: { RouterLink: true } }, attachTo: document.body }
    )

  const buildProjectRows = dates => {
    const project = {
      id: 'production-1',
      name: 'Production',
      color: '#4a90e2',
      editable: false,
      expanded: true,
      loading: false,
      startDate: moment.utc('2026-08-03'),
      endDate: moment.utc('2026-08-31'),
      daysOff: [],
      children: []
    }
    project.children = dates.map((range, index) =>
      buildTask(index, range, project)
    )
    return [project]
  }

  it('deselects a bar on a Ctrl+click when the page passes plain rows', async () => {
    const wrapper = mountPlainRows(
      buildProjectRows([['2026-08-03', '2026-08-03']])
    )
    const schedule = wrapper.findComponent(Schedule)
    expect(isReactive(schedule.props('hierarchy'))).toBe(false)
    const [bar] = taskBars(wrapper)
    await selectBar(wrapper, bar)
    expect(wrapper.findAll('.timebar.selected')).toHaveLength(1)

    await bar.trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()

    expect(wrapper.findAll('.timebar.selected')).toHaveLength(0)
    wrapper.unmount()
  })

  // A press marked the store task with the time of the press: a page that
  // copies its tasks in a computed, the person page, then rebuilt its rows
  // under the drag.
  it('leaves the store task alone on a press of its bar', async () => {
    const rows = buildTaskListRows()
    const [task] = rows[0].children
    task.task_type_id = 'type-1'
    taskMap.set(task.id, { id: task.id })
    const wrapper = mountTaskList(rows)

    await selectBar(wrapper, taskBars(wrapper)[0])

    const commits = commit.mock.calls.map(([type]) => type)
    taskMap.clear()
    commit.mockClear()
    wrapper.unmount()
    expect(commits).toEqual([])
  })

  it('keeps each selected bar in its row once the page rebuilt them', async () => {
    const dates = {
      'person-1': [
        ['2026-08-03', '2026-08-03'],
        ['2026-08-05', '2026-08-05']
      ],
      'person-2': [['2026-08-03', '2026-08-03']]
    }
    const wrapper = mountSchedule(
      { hierarchy: buildAssigneeRows(dates), isEstimationLinked: true },
      { attachTo: document.body }
    )
    const [firstTaskBar, secondTaskBar] = taskBars(wrapper)
    await selectBar(wrapper, firstTaskBar)
    await secondTaskBar.trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()

    const hierarchy = buildAssigneeRows(dates)
    await wrapper.setProps({ hierarchy })
    await dragOneWeek(taskBars(wrapper)[1])

    const [firstRow, secondRow] = hierarchy
    expect(firstRow.children.map(task => fmt(task.startDate))).toEqual([
      '2026-08-10',
      '2026-08-12'
    ])
    expect(fmt(secondRow.children[0].startDate)).toBe('2026-08-03')
    wrapper.unmount()
  })

  // The team schedule gives a task one bar object in each assignee row, and
  // a reassignment unassigns the row of each selected object. person-1 and
  // person-2 are the team of the mocked production, person-3 is not.
  const mountTeamSchedule = ({ inactiveIds = [] } = {}) => {
    const [alice, bob, carol] = ['person-2', 'person-3', 'person-1'].map(
      id => ({
        id,
        name: id,
        departments: [],
        editable: false,
        inactive: inactiveIds.includes(id),
        expanded: true,
        loading: false,
        startDate: moment.utc('2026-08-03'),
        endDate: moment.utc('2026-08-31'),
        daysOff: [],
        children: []
      })
    )
    const buildTeamTask = (id, personRow, assignees) => ({
      ...buildTask(0, ['2026-08-03', '2026-08-05'], personRow),
      id,
      project_id: 'production-1',
      assignees
    })
    alice.children.push(
      buildTeamTask('task-a', alice, ['person-2', 'person-3']),
      buildTeamTask('task-b', alice, ['person-2'])
    )
    bob.children.push(buildTeamTask('task-a', bob, ['person-2', 'person-3']))
    return mountSchedule(
      {
        hierarchy: reactive([alice, bob, carol]),
        multiline: true,
        reassignable: true
      },
      { attachTo: document.body }
    )
  }

  const personBars = (wrapper, personId) =>
    wrapper.findAll(`.timeline-element[data-id="${personId}"] .timebar-center`)

  const dropOnPersonRow = async (wrapper, bar, personId) => {
    await bar.trigger('mousedown', { clientX: 300 })
    wrapper
      .find(`.children[data-root-element-id="${personId}"]`)
      .element.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, clientX: 300 })
      )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300 })
    )
    await nextTick()
  }

  const unassignedRows = wrapper =>
    wrapper.emitted('item-unassign').map(([item, row]) => [item.id, row.id])

  it('reassigns the selected bar of a task shown in two rows', async () => {
    const wrapper = mountTeamSchedule()
    const person2Bars = personBars(wrapper, 'person-2')
    await selectBar(wrapper, person2Bars[0])
    await person2Bars[1].trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()

    await dropOnPersonRow(wrapper, person2Bars[1], 'person-1')

    expect(unassignedRows(wrapper)).toEqual([
      ['task-a', 'person-2'],
      ['task-b', 'person-2']
    ])
    wrapper.unmount()
  })

  it('reassigns the bar dragged from the row of another assignee', async () => {
    const wrapper = mountTeamSchedule()
    await selectBar(wrapper, personBars(wrapper, 'person-2')[0])

    await dropOnPersonRow(wrapper, personBars(wrapper, 'person-3')[0], 'person-1')

    expect(unassignedRows(wrapper)).toEqual([['task-a', 'person-3']])
    wrapper.unmount()
  })

  it('keeps a bar dragged onto the row of an inactive person', async () => {
    const wrapper = mountTeamSchedule({ inactiveIds: ['person-1'] })
    await selectBar(wrapper, personBars(wrapper, 'person-2')[0])

    await dropOnPersonRow(wrapper, personBars(wrapper, 'person-3')[0], 'person-1')

    expect(wrapper.emitted('item-assign')).toBeUndefined()
    expect(wrapper.emitted('item-unassign')).toBeUndefined()
    wrapper.unmount()
  })

  const dragOverRows = async (wrapper, bar, personIds) => {
    await bar.trigger('mousedown', { clientX: 300 })
    personIds.forEach(personId => {
      wrapper
        .find(`.children[data-root-element-id="${personId}"]`)
        .element.dispatchEvent(
          new MouseEvent('mousemove', { bubbles: true, clientX: 300 })
        )
    })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300 })
    )
    await nextTick()
  }
  const assignedRows = wrapper =>
    wrapper.emitted('item-assign').map(([item, row]) => [item.id, row.id])

  const ctrlSelectBar = async bar => {
    await bar.trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()
  }

  // a bar slipped off the row of an inactive person: nothing else could give
  // the task back to that person (task-b sits on the row of person-2 alone)
  it('takes a bar back to the inactive row it left during the drag', async () => {
    const wrapper = mountTeamSchedule({ inactiveIds: ['person-2'] })

    await dragOverRows(wrapper, personBars(wrapper, 'person-2')[1], [
      'person-1',
      'person-2'
    ])

    expect(assignedRows(wrapper)).toEqual([
      ['task-b', 'person-1'],
      ['task-b', 'person-2']
    ])
    expect(unassignedRows(wrapper)).toEqual([
      ['task-b', 'person-2'],
      ['task-b', 'person-1']
    ])
    wrapper.unmount()
  })

  it('keeps a bar off the inactive row it left in an earlier drag', async () => {
    const wrapper = mountTeamSchedule({ inactiveIds: ['person-2'] })
    await dragOverRows(wrapper, personBars(wrapper, 'person-2')[1], [
      'person-1'
    ])

    await dragOverRows(wrapper, personBars(wrapper, 'person-1')[0], [
      'person-2'
    ])

    expect(assignedRows(wrapper)).toEqual([['task-b', 'person-1']])
    wrapper.unmount()
  })

  it('takes each selected bar back to its own row', async () => {
    const wrapper = mountTeamSchedule({ inactiveIds: ['person-2'] })
    const bobBar = personBars(wrapper, 'person-3')[0]
    await selectBar(wrapper, bobBar)
    await ctrlSelectBar(personBars(wrapper, 'person-2')[1])

    await dragOverRows(wrapper, bobBar, ['person-1', 'person-2'])

    expect(assignedRows(wrapper)).toEqual([
      ['task-a', 'person-1'],
      ['task-b', 'person-1'],
      ['task-b', 'person-2']
    ])
    expect(unassignedRows(wrapper)).toEqual([
      ['task-a', 'person-3'],
      ['task-b', 'person-2'],
      ['task-b', 'person-1']
    ])
    wrapper.unmount()
  })

  // person-3 is not in the team: only the bar that came from its row goes back
  it('takes back to a row only the selected bar that left it', async () => {
    const wrapper = mountTeamSchedule()
    const bobBar = personBars(wrapper, 'person-3')[0]
    const taskBBar = personBars(wrapper, 'person-2')[1]
    await selectBar(wrapper, bobBar)
    await ctrlSelectBar(taskBBar)

    await dragOverRows(wrapper, taskBBar, ['person-1', 'person-3'])

    expect(assignedRows(wrapper)).toEqual([
      ['task-a', 'person-1'],
      ['task-b', 'person-1'],
      ['task-a', 'person-3']
    ])
    wrapper.unmount()
  })

  // the pressed bar, refused on that row, stays on its own: every move over
  // the row goes through the selection again
  it('leaves a selected bar on the row the drag crosses', async () => {
    const wrapper = mountTeamSchedule({ inactiveIds: ['person-2'] })
    const bobBar = personBars(wrapper, 'person-3')[0]
    await selectBar(wrapper, bobBar)
    await ctrlSelectBar(personBars(wrapper, 'person-2')[1])

    await dragOverRows(wrapper, bobBar, ['person-2', 'person-2'])

    expect(wrapper.emitted('item-assign')).toBeUndefined()
    expect(wrapper.emitted('item-unassign')).toBeUndefined()
    wrapper.unmount()
  })

  // task-a has a bar in the rows of person-2 and person-3, its two assignees
  it('keeps the co-assignee whose row the dragged bar crosses', async () => {
    const wrapper = mountTeamSchedule()

    await dragOverRows(wrapper, personBars(wrapper, 'person-3')[0], [
      'person-2',
      'person-1'
    ])

    expect(assignedRows(wrapper)).toEqual([['task-a', 'person-1']])
    expect(unassignedRows(wrapper)).toEqual([['task-a', 'person-3']])
    expect(personBars(wrapper, 'person-2')).toHaveLength(2)
    wrapper.unmount()
  })

  it('moves every selected root bar along with the one pressed', async () => {
    const buildRoot = (id, [startDate, endDate]) => ({
      id,
      name: id,
      color: '#4a90e2',
      editable: true,
      expanded: false,
      loading: false,
      man_days: 0,
      daysOff: [],
      startDate: moment.utc(startDate),
      endDate: moment.utc(endDate),
      children: []
    })
    const hierarchy = reactive([
      buildRoot('tt-1', ['2026-08-03', '2026-08-07']),
      buildRoot('tt-2', ['2026-08-10', '2026-08-14'])
    ])
    const wrapper = mountSchedule({ hierarchy }, { attachTo: document.body })
    const [firstRootBar, secondRootBar] = wrapper.findAll(
      '.root-element .timebar-center'
    )
    await selectBar(wrapper, firstRootBar)
    await secondRootBar.trigger('mousedown', { clientX: 300, ctrlKey: true })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()

    await dragOneWeek(firstRootBar)

    expect(hierarchy.map(root => fmt(root.startDate))).toEqual([
      '2026-08-10',
      '2026-08-17'
    ])
    wrapper.unmount()
  })

  // The production schedule shows its task bars in person rows, below each
  // entity row: the lookup of the selected bars has to reach them there.
  it('moves the selected task bars of the person rows together', async () => {
    const hierarchy = buildSubchildrenHierarchy(2)
    const wrapper = mountSubchildren(hierarchy)
    const [firstBar, secondBar] = wrapper.findAll('.subchild .timebar-center')
    await selectBar(wrapper, firstBar)

    await dragOneWeek(secondBar, { ctrlKey: true })

    const tasks = hierarchy[0].children.map(
      row => row.children.get('person-1')[0]
    )
    expect(tasks.map(task => fmt(task.startDate))).toEqual([
      '2026-08-17',
      '2026-08-24'
    ])
    wrapper.unmount()
  })
})

describe('Schedule widget - rows without dated tasks', () => {
  const buildRoot = children => ({
    id: 'tt-1',
    task_type_id: 'tt-1',
    name: 'Shot / Animation',
    color: '#4a90e2',
    editable: true,
    expanded: true,
    loading: false,
    man_days: 0,
    daysOff: [],
    people: {},
    startDate: moment('2026-08-03'),
    endDate: moment('2026-10-23'),
    children
  })
  const buildSequence = () => ({
    id: 'seq-1',
    object_id: 'seq-1',
    name: 'SEQ01',
    color: '#4a90e2',
    editable: true,
    expanded: true,
    loading: false,
    man_days: 0,
    startDate: moment('2026-08-10'),
    endDate: moment('2026-08-14'),
    children: new Map(),
    nbUndatedTasks: 0
  })
  const mountRows = root =>
    mountSchedule({ hierarchy: reactive([root]), subchildren: true })

  it('tells that a sequence has no task where its assignees go', () => {
    const wrapper = mountRows(buildRoot([buildSequence()]))

    const label = wrapper.find('.subchild-label.empty')
    expect(label.text()).toBe('schedule.no_task')
    expect(label.find('.plan-entity').exists()).toBe(false)
    // the label takes the room of one assignee row
    expect(wrapper.find('.timeline .child-line').attributes('style')).toContain(
      'height: 92px'
    )
  })

  it('offers to plan the tasks a sequence holds without dates', async () => {
    const root = buildRoot([{ ...buildSequence(), nbUndatedTasks: 3 }])
    const wrapper = mountSchedule({
      hierarchy: reactive([root]),
      subchildren: true,
      reassignable: true
    })

    const label = wrapper.find('.subchild-label.empty')
    expect(label.text()).toContain('schedule.nb_undated_tasks')
    await label.find('.plan-entity').trigger('click')

    expect(wrapper.emitted('plan-entity')).toEqual([[root, root.children[0]]])
  })

  it('tells that the tasks of a sequence fall outside the dates shown', () => {
    const wrapper = mountSchedule({
      hierarchy: reactive([buildRoot([{ ...buildSequence(), nbTasksOutOfRange: 3 }])]),
      subchildren: true,
      reassignable: true
    })

    const label = wrapper.find('.subchild-label.empty')
    expect(label.text()).toContain('schedule.nb_tasks_out_of_range')
    expect(label.find('.plan-entity').exists()).toBe(false)
  })

  it('keeps the planning button off a locked schedule', () => {
    const wrapper = mountRows(
      buildRoot([{ ...buildSequence(), nbUndatedTasks: 3 }])
    )

    expect(wrapper.find('.plan-entity').exists()).toBe(false)
  })

  it('tells that a task type has no row at all', () => {
    const wrapper = mountRows(buildRoot([]))

    expect(wrapper.find('.child-empty').text()).toBe('schedule.no_task')
    expect(wrapper.find('.timeline .child-line.empty').exists()).toBe(true)
  })
})

describe('Schedule widget - entity rows', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  const buildEntityHierarchy = (nbEntities = 3) => {
    const root = {
      id: 'tt-1',
      task_type_id: 'tt-1',
      name: 'Shot / Animation',
      color: '#4a90e2',
      editable: true,
      expanded: true,
      loading: false,
      man_days: 0,
      daysOff: [],
      startDate: moment.utc('2026-08-03'),
      endDate: moment.utc('2026-10-23'),
      children: []
    }
    for (let e = 0; e < nbEntities; e++) {
      root.children.push({
        id: `seq-${e}`,
        object_id: `seq-${e}`,
        name: `SEQ${e}`,
        color: '#4a90e2',
        editable: true,
        unresizable: false,
        expanded: true,
        loading: false,
        man_days: 0,
        startDate: moment.utc('2026-08-10').add(e * 7, 'days'),
        endDate: moment.utc('2026-08-14').add(e * 7, 'days'),
        parentElement: root
      })
    }
    return reactive([root])
  }

  const mountCounted = hierarchy => {
    const counts = {}
    const mixin = {
      updated() {
        const name = this.$options.__name
        if (name) counts[name] = (counts[name] || 0) + 1
      }
    }
    const reset = () => Object.keys(counts).forEach(key => delete counts[key])
    const wrapper = mountSchedule(
      { hierarchy, clipChildren: true, isEstimationLinked: true },
      {
        attachTo: document.body,
        global: { stubs: { RouterLink: true }, mixins: [mixin] }
      }
    )
    return { wrapper, counts, reset }
  }

  // zoom level 2 is 20px a day: a 200px drag is 10 days
  const dragRootBar = async (wrapper, toX, options = {}) => {
    const bar = wrapper.find('.root-element .timebar-center')
    await bar.trigger('mousedown', { clientX: 300, ...options })
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: toX })
    )
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: toX })
    )
    await nextTick()
  }

  it('clips the rows to the root bar moved on a shift drag', async () => {
    const hierarchy = buildEntityHierarchy(1)
    const { wrapper } = mountCounted(hierarchy)
    const [root] = hierarchy
    const [row] = root.children
    root.endDate = moment.utc('2026-09-30')

    await dragRootBar(wrapper, 500, { shiftKey: true })

    expect(root.startDate.format('YYYY-MM-DD')).toBe('2026-08-13')
    expect(row.startDate.format('YYYY-MM-DD')).toBe('2026-08-13')
    expect(row.endDate.format('YYYY-MM-DD')).toBe('2026-08-14')
    wrapper.unmount()
  })

  // The all-episodes rows are laid out by line: rows snapped to the same
  // edge of the bar must not stay piled up on the line they had before.
  it('lays the multiline rows out again once the root bar clipped them', async () => {
    const hierarchy = buildEntityHierarchy(3)
    const [root] = hierarchy
    root.endDate = moment.utc('2026-09-30')
    const wrapper = mountSchedule(
      { hierarchy, clipChildren: true, multiline: true },
      { attachTo: document.body }
    )
    wrapper.vm.refreshAllItemPositions()
    expect(root.children.map(row => row.line)).toEqual([0, 0, 0])

    await dragRootBar(wrapper, 800, { shiftKey: true })

    root.children.forEach(row => {
      expect(row.startDate.format('YYYY-MM-DD')).toBe('2026-08-28')
    })
    expect(root.children.map(row => row.line)).toEqual([0, 1, 2])
    expect(wrapper.find('.children[data-root-element-id]').element.style.height)
      .toBe('130px')
    wrapper.unmount()
  })

  describe('rows loaded after the drop of a collapsed bar', () => {
    const dropCollapsedBar = async (options = {}) => {
      const hierarchy = buildEntityHierarchy(0)
      const [root] = hierarchy
      root.expanded = false
      root.endDate = moment.utc('2026-09-30')
      const wrapper = mountSchedule(
        { hierarchy, clipChildren: true, multiline: true },
        { attachTo: document.body }
      )
      await dragRootBar(wrapper, 500, options)
      // loaded from the server: the dates the bar had before its move
      root.children = [
        {
          id: 'row-1',
          name: 'E01',
          startDate: moment.utc('2026-08-03'),
          endDate: moment.utc('2026-08-07'),
          parentElement: root
        },
        {
          id: 'row-2',
          name: 'E02',
          startDate: moment.utc('2026-08-04'),
          endDate: moment.utc('2026-08-07'),
          parentElement: root
        }
      ]
      wrapper.vm.applyMoveToLoadedRows(root)
      return { root, wrapper }
    }

    it('clips them to the bar on a shift drag, on lines of their own', async () => {
      const { root, wrapper } = await dropCollapsedBar({ shiftKey: true })
      const [row] = root.children

      expect(row.startDate.format('YYYY-MM-DD')).toBe('2026-08-13')
      expect(row.endDate.format('YYYY-MM-DD')).toBe('2026-08-14')
      expect(row._dragOrigStartDate.format('YYYY-MM-DD')).toBe('2026-08-03')
      expect(root.children.map(({ line }) => line)).toEqual([0, 1])
      wrapper.unmount()
    })

    it('moves them with the bar', async () => {
      const { root, wrapper } = await dropCollapsedBar()
      const [row] = root.children

      expect(row.startDate.format('YYYY-MM-DD')).toBe('2026-08-13')
      expect(row.endDate.format('YYYY-MM-DD')).toBe('2026-08-17')
      wrapper.unmount()
    })
  })

  it('moves the rows along with the root bar', async () => {
    const hierarchy = buildEntityHierarchy(2)
    const { wrapper } = mountCounted(hierarchy)
    const [root] = hierarchy
    const [first, second] = root.children
    root.endDate = moment.utc('2026-09-30')

    await dragRootBar(wrapper, 500)

    expect(root.startDate.format('YYYY-MM-DD')).toBe('2026-08-13')
    expect(first.startDate.format('YYYY-MM-DD')).toBe('2026-08-20')
    expect(first.endDate.format('YYYY-MM-DD')).toBe('2026-08-24')
    expect(second.startDate.format('YYYY-MM-DD')).toBe('2026-08-27')
    expect(wrapper.emitted('item-changed').map(([item]) => item.id)).toEqual(
      ['tt-1']
    )
    wrapper.unmount()
  })

  it('moves the rows along with the root bar on the week zoom', async () => {
    const hierarchy = buildEntityHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    root.endDate = moment.utc('2026-09-30')
    const wrapper = mountSchedule(
      { hierarchy, zoomLevel: 1, clipChildren: true },
      { attachTo: document.body }
    )

    // the week zoom is 20px a week
    await dragRootBar(wrapper, 320)

    expect(root.startDate.format('YYYY-MM-DD')).toBe('2026-08-10')
    expect(row.startDate.format('YYYY-MM-DD')).toBe('2026-08-17')
    expect(row.endDate.format('YYYY-MM-DD')).toBe('2026-08-21')
    wrapper.unmount()
  })

  it('updates only the row holding the item on a move frame', async () => {
    const { wrapper, counts, reset } = mountCounted(buildEntityHierarchy())
    const bar = wrapper.find('.child-line .timebar-center')
    await selectBar(wrapper, bar)
    await bar.trigger('mousedown', { clientX: 300 })
    await nextTick()

    reset()
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 360 })
    )
    await nextTick()

    expect(counts).toEqual({ ScheduleEntityRow: 1 })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 360 })
    )
    wrapper.unmount()
  })

  it('updates only the row holding the item on a resize frame', async () => {
    const { wrapper, counts, reset } = mountCounted(buildEntityHierarchy())
    await selectBar(wrapper, wrapper.find('.child-line .timebar-center'))
    const handle = wrapper.find('.child-line .timebar-right-hand')
    await handle.trigger('mousedown', { clientX: 300 })
    await nextTick()

    reset()
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 360 })
    )
    await nextTick()

    expect(counts).toEqual({ ScheduleEntityRow: 1 })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 360 })
    )
    wrapper.unmount()
  })
})

// The full project zoom shares the timeline width between the week columns,
// whatever the length of the schedule, and refits them when it changes.
describe('Schedule widget - full project zoom', () => {
  let resizeCallbacks = []

  beforeEach(() => {
    resizeCallbacks = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          resizeCallbacks.push(callback)
        }
        observe() {}
        disconnect() {}
      }
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const resizeTo = async (wrapper, width) => {
    const element = wrapper.find('.timeline-content-wrapper').element
    Object.defineProperty(element, 'clientWidth', {
      value: width,
      configurable: true
    })
    resizeCallbacks.forEach(callback => callback())
    await nextTick()
  }

  // 3 August to 2 November 2026: 14 Monday columns
  it('fits the week columns in the timeline width', async () => {
    const wrapper = mountSchedule({ zoomLevel: 0 })
    await resizeTo(wrapper, 701)

    const weeks = wrapper.findAll('.day.week')
    expect(weeks).toHaveLength(14)
    expect(weeks[0].element.style.width).toBe('50px')
    expect(wrapper.find('.timeline-content').element.style.width).toBe(
      '700px'
    )
    expect(weeks[0].find('.month-name').text()).toBe('August 2026')
    expect(weeks[0].find('.day-number').text()).toBe('32')
    wrapper.unmount()
  })

  // 22px weeks: a month of four of them is too narrow for "PAŹDZIERNIK 2027"
  it('shortens the month names of the narrow week columns', async () => {
    const wrapper = mountSchedule({ zoomLevel: 0 })
    await resizeTo(wrapper, 14 * 22 + 1)

    expect(wrapper.find('.day.week .month-name').text()).toBe('Aug 26')
    wrapper.unmount()
  })

  it('refits the columns when the timeline narrows', async () => {
    const wrapper = mountSchedule({ zoomLevel: 0 })
    await resizeTo(wrapper, 701)
    await resizeTo(wrapper, 29)

    const weeks = wrapper.findAll('.day.week')
    expect(weeks[0].element.style.width).toBe('2px')
    expect(wrapper.find('.timeline-content').element.style.width).toBe('28px')
    // too narrow for week numbers or month names: the year is left
    expect(wrapper.findAll('.day.week .day-number')).toHaveLength(0)
    expect(
      wrapper.findAll('.day.week .month-name').map(name => name.text())
    ).toEqual(['2026'])
    wrapper.unmount()
  })

  it('keeps the fixed week width on the week zoom', async () => {
    const wrapper = mountSchedule({ zoomLevel: 1 })
    await resizeTo(wrapper, 701)

    expect(wrapper.find('.day.week').element.style.width).toBe('')
    expect(wrapper.find('.timeline-content').element.style.width).toBe(
      '280px'
    )
    wrapper.unmount()
  })
})

describe('Schedule widget - working days of the studio', () => {
  afterEach(() => {
    setWorkingDays(DEFAULT_WORKING_DAYS)
    theme.isDark = false
  })

  // Thursday 3 to Sunday 6 September 2026, in a studio that works from
  // Sunday to Thursday
  const mountWeekEnd = props => {
    setWorkingDays([1, 1, 1, 1, 0, 0, 1])
    return mountSchedule({
      startDate: moment.utc('2026-09-03'),
      endDate: moment.utc('2026-09-06'),
      ...props
    })
  }

  it('grays the days off of the studio week in the header', () => {
    const wrapper = mountWeekEnd()
    expect(
      wrapper.findAll('.day-name').map(day => day.classes('weekend'))
    ).toEqual([false, true, true, false])
    wrapper.unmount()
  })

  it('tiles the timeline with the week of the studio', () => {
    const wrapper = mountWeekEnd({ zoomLevel: 3 })
    expect(wrapper.find('.timeline-content').attributes('style')).toContain(
      encodeURIComponent(
        '<rect x="160" y="0" width="80" height="100%" opacity="0.3"/>'
      )
    )
    wrapper.unmount()
  })

  it('tiles the timeline with the dark tile in the dark theme', () => {
    theme.isDark = true
    const wrapper = mountWeekEnd({ zoomLevel: 3 })
    expect(wrapper.find('.timeline-content').attributes('style')).toContain(
      encodeURIComponent(
        '<rect x="160" y="0" width="80" height="100%" opacity="0.1"/>'
      )
    )
    wrapper.unmount()
  })

  it.each([0, 1])(
    'keeps the tile of the week columns at zoom level %i',
    zoomLevel => {
      const wrapper = mountWeekEnd({ zoomLevel })
      expect(
        wrapper.find('.timeline-content').attributes('style')
      ).not.toContain('background-image')
      wrapper.unmount()
    }
  )
})

describe('Schedule widget - closures', () => {
  afterEach(() => {
    setClosures([])
    setWorkingDays(DEFAULT_WORKING_DAYS)
    translate.mockImplementation(key => key)
  })

  // Tuesday 4 August 2026, without a description; the summer closure from
  // Monday 10 to Friday 21 August, over a weekend; the Assumption on
  // Saturday 15 August, inside it.
  const closures = [
    { id: 'c-1', date: '2026-08-04', end_date: '2026-08-04', description: null },
    {
      id: 'c-2',
      date: '2026-08-10',
      end_date: '2026-08-21',
      description: 'Summer closure'
    },
    {
      id: 'c-3',
      date: '2026-08-15',
      end_date: '2026-08-15',
      description: 'Assumption'
    }
  ]

  // From Monday 3 to Sunday 30 August 2026, in columns of 40px
  const mountAugust = props =>
    mountSchedule({
      startDate: moment.utc('2026-08-03'),
      endDate: moment.utc('2026-08-30'),
      zoomLevel: 3,
      ...props
    })

  const bandStyles = wrapper =>
    wrapper.findAll('.closure-band').map(band => band.attributes('style'))

  it('grays each run of closed working days over the rows', () => {
    setClosures(closures)
    const wrapper = mountAugust()
    expect(bandStyles(wrapper)).toEqual([
      'left: 41px; width: 39px;',
      'left: 281px; width: 199px;',
      'left: 561px; width: 199px;'
    ])
    wrapper.unmount()
  })

  // The dark zone out of the dates of a task type covers the bands, as it
  // covers the gray of the weekends: neither has a z-index
  it('draws the bands under the zones out of the sub period', () => {
    setClosures(closures)
    const wrapper = mountAugust({
      subStartDate: moment.utc('2026-08-12'),
      subEndDate: moment.utc('2026-08-19')
    })
    const band = wrapper.find('.closure-band').element
    wrapper.findAll('.sub-zone').forEach(zone => {
      expect(
        band.compareDocumentPosition(zone.element) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    })
    expect(wrapper.findAll('.sub-zone')).toHaveLength(2)
    wrapper.unmount()
  })

  it('splits the bands of two closures that follow each other', () => {
    setClosures([
      { id: 'c-4', date: '2026-08-13', end_date: '2026-08-13' },
      { id: 'c-5', date: '2026-08-14', end_date: '2026-08-14' }
    ])
    const wrapper = mountAugust()
    expect(bandStyles(wrapper)).toEqual([
      'left: 401px; width: 39px;',
      'left: 441px; width: 39px;'
    ])
    wrapper.unmount()
  })

  // The background grays it already: a second gray would darken it
  it('draws no band on a closed day off of the week', () => {
    setClosures([closures[2]])
    const wrapper = mountAugust()
    expect(bandStyles(wrapper)).toEqual([])
    expect(wrapper.findAll('.day-name')[12].classes('closure')).toBe(true)
    wrapper.unmount()
  })

  it.each([0, 1])('draws no band at zoom level %i', zoomLevel => {
    setClosures(closures)
    const wrapper = mountAugust({ zoomLevel })
    expect(bandStyles(wrapper)).toEqual([])
    wrapper.unmount()
  })

  it('tints the closed days in the header, with their description', () => {
    setClosures(closures)
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountAugust()
    const days = wrapper.findAll('.day-name')
    expect(days[0].classes('closure')).toBe(false)
    expect(days[0].attributes('title')).toBe('Monday 2026-08-03')
    expect(days[1].classes('closure')).toBe(true)
    expect(days[1].classes('weekend')).toBe(false)
    expect(days[1].attributes('title')).toBe(
      'Tuesday 2026-08-04\nclosures.default_description'
    )
    expect(days[7].attributes('title')).toBe(
      'Monday 2026-08-10\nclosures.closed_day {"description":"Summer closure"}'
    )
    expect(days[12].classes('closure')).toBe(true)
    expect(days[12].classes('weekend')).toBe(true)
    // The Assumption, inside the summer closure, keeps its own name
    expect(days[12].attributes('title')).toBe(
      'Saturday 2026-08-15\n' +
        'closures.closed_day {"description":"Summer closure"}\n' +
        'closures.closed_day {"description":"Assumption"}'
    )
    wrapper.unmount()
  })

  it('names once the closures of a day that read the same', () => {
    setClosures([
      ...closures,
      { id: 'c-4', date: '2026-08-04', end_date: '2026-08-04' },
      {
        id: 'c-5',
        date: '2026-08-10',
        end_date: '2026-08-10',
        description: 'Summer closure'
      }
    ])
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountAugust()
    const days = wrapper.findAll('.day-name')
    expect(days[1].attributes('title')).toBe(
      'Tuesday 2026-08-04\nclosures.default_description'
    )
    expect(days[7].attributes('title')).toBe(
      'Monday 2026-08-10\nclosures.closed_day {"description":"Summer closure"}'
    )
    wrapper.unmount()
  })

  // On hover, the add milestone button takes the place of the day: it gives
  // the title of the day first
  it('gives the title of the day to the add milestone button', () => {
    setClosures(closures)
    translate.mockImplementation((key, params) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    )
    const wrapper = mountAugust({ withMilestones: true })
    expect(wrapper.findAll('.add-milestone')[1].attributes('title')).toBe(
      'Tuesday 2026-08-04\nclosures.default_description\n' +
        'schedule.milestone.add_milestone {"date":"2026-08-04"}'
    )
    wrapper.unmount()
  })

  const iconDays = wrapper =>
    wrapper
      .findAll('.day-name')
      .map((day, index) => (day.find('.closure-icon').exists() ? index : -1))
      .filter(index => index >= 0)

  it('marks the closed days with an icon in columns of 40px', () => {
    setClosures(closures)
    const wrapper = mountAugust()
    expect(iconDays(wrapper)).toEqual([
      1, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18
    ])
    wrapper.unmount()
  })

  it('leaves the icon out of the columns of 20px', () => {
    setClosures(closures)
    const wrapper = mountAugust({ zoomLevel: 2 })
    expect(wrapper.findAll('.day-name')[1].classes('closure')).toBe(true)
    expect(iconDays(wrapper)).toEqual([])
    wrapper.unmount()
  })

  // A day off of the person taken before the closure was set
  it('shows the closure icon rather than the day off one', () => {
    setClosures(closures)
    const daysOff = [{ id: 'd-1', date: '2026-08-04', end_date: '2026-08-05' }]
    const wrapper = mountAugust({ daysOff })
    const days = wrapper.findAll('.day-name')
    expect(days[1].find('.closure-icon').exists()).toBe(true)
    expect(days[1].find('.day-off-icon').exists()).toBe(false)
    expect(days[1].attributes('title')).toBe(
      'Tuesday 2026-08-04\nclosures.default_description\ndays_off.default_description'
    )
    expect(days[2].find('.day-off-icon').exists()).toBe(true)
    wrapper.unmount()
  })

  it('follows a change of the closures', async () => {
    const wrapper = mountAugust()
    expect(bandStyles(wrapper)).toEqual([])
    setClosures(closures)
    await nextTick()
    expect(bandStyles(wrapper)).toHaveLength(3)
    expect(wrapper.findAll('.day-name')[1].classes('closure')).toBe(true)
    wrapper.unmount()
  })

  describe('edited from the header', () => {
    // the main schedule: its bars and milestones stay read only
    const mountEditable = () =>
      mountAugust({ closuresEditable: true, readonly: true, withMilestones: true })

    // the days of the header whose add button shows, by index
    const addableDays = wrapper =>
      wrapper
        .findAll('.date-widget')
        .map((widget, index) =>
          widget.find('.add-milestone').exists() ? index : -1
        )
        .filter(index => index >= 0)

    it('offers to add a closure on each open day', async () => {
      setClosures(closures)
      translate.mockImplementation((key, params) =>
        params ? `${key} ${JSON.stringify(params)}` : key
      )
      const wrapper = mountEditable()

      expect(addableDays(wrapper)).toEqual([
        0, 2, 3, 4, 5, 6, 19, 20, 21, 22, 23, 24, 25, 26, 27
      ])
      const button = wrapper.find('.add-milestone')
      expect(button.attributes('title')).toBe(
        'Monday 2026-08-03\nclosures.add_on_day {"date":"2026-08-03"}'
      )
      await button.trigger('click')
      await wrapper.findAll('.add-milestone')[1].trigger('keydown.enter')
      expect(wrapper.emitted('add-closure')).toEqual([
        ['2026-08-03'],
        ['2026-08-05']
      ])
      wrapper.unmount()
    })

    // On hover, the edit button takes the place of the closed day, as the add
    // button does on an open one
    it('edits the first closure of a closed day from its edit button', async () => {
      setClosures(closures)
      translate.mockImplementation((key, params) =>
        params ? `${key} ${JSON.stringify(params)}` : key
      )
      const wrapper = mountEditable()
      const widgets = wrapper.findAll('.date-widget')
      const editableDays = widgets
        .map((widget, index) =>
          widget.find('.edit-closure').exists() ? index : -1
        )
        .filter(index => index >= 0)

      expect(editableDays).toEqual([
        1, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18
      ])
      expect(widgets[1].classes('with-milestones')).toBe(true)
      const button = widgets[1].find('.edit-closure')
      expect(button.attributes('role')).toBe('button')
      expect(button.attributes('tabindex')).toBe('0')
      expect(button.attributes('title')).toBe(
        'Tuesday 2026-08-04\nclosures.default_description\nclosures.edit_title'
      )
      await button.trigger('click')
      await widgets[12].find('.edit-closure').trigger('keydown.space')
      expect(wrapper.emitted('edit-closure')).toEqual([
        [closures[0]],
        [closures[1]]
      ])
      wrapper.unmount()
    })

    it('keeps the closures read only by default', async () => {
      setClosures(closures)
      const wrapper = mountAugust({ readonly: true, withMilestones: true })
      expect(wrapper.find('.add-milestone').exists()).toBe(false)
      expect(wrapper.find('.edit-closure').exists()).toBe(false)
      wrapper.unmount()
    })

    it('keeps the closures read only on a phone', async () => {
      setClosures(closures)
      window.matchMedia = query => ({
        matches: query === '(max-width: 768px)',
        addEventListener: () => {},
        removeEventListener: () => {}
      })
      try {
        const wrapper = mountEditable()
        expect(wrapper.find('.add-milestone').exists()).toBe(false)
        expect(wrapper.find('.edit-closure').exists()).toBe(false)
        wrapper.unmount()
      } finally {
        delete window.matchMedia
      }
    })
  })
})

// A phone has no room for a column of names: they go over the timeline, each
// on a floor above its bar, and a thumb scrolls the schedule without moving
// anything in it.
describe('Schedule widget - on a phone', () => {
  let rafSpy

  // (a screen of 768px is one of 1024px and less too)
  const stubMedia = ({
    width = false,
    landscape = false,
    tablet = width
  } = {}) => {
    const widths = { '(max-width: 768px)': width, '(max-width: 1024px)': tablet }
    window.matchMedia = query => ({
      matches: widths[query] ?? landscape,
      addEventListener: () => {},
      removeEventListener: () => {}
    })
  }
  const touch = (type, clientX) =>
    Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
      touches: [{ clientX, clientY: 100 }]
    })
  const rootBar = wrapper => wrapper.find('.timeline .root-element .timebar')
  const undatedRows = () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    Object.assign(hierarchy[0].children[0], {
      children: new Map(),
      nbUndatedTasks: 2
    })
    return hierarchy
  }

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
    delete window.matchMedia
  })

  it('puts the names over the timeline, with a floor for each', () => {
    stubMedia({ width: true })
    const wrapper = mountSchedule()
    const schedule = wrapper.find('.schedule')

    expect(schedule.classes()).toContain('names-over')
    expect(schedule.attributes('style')).toContain('--name-floor: 22px')
    wrapper.unmount()
  })

  it('keeps the column of names on a wider screen', () => {
    stubMedia({ landscape: true })
    const wrapper = mountSchedule()
    const schedule = wrapper.find('.schedule')

    expect(schedule.classes()).not.toContain('names-over')
    expect(schedule.attributes('style')).toContain('--name-floor: 0px')
    wrapper.unmount()
  })

  // a tablet has no more room for the column, but it still edits
  it('puts the names over the timeline on a tablet, which keeps editing', () => {
    stubMedia({ tablet: true })
    const wrapper = mountSubchildren(undatedRows(), { withMilestones: true })

    expect(wrapper.find('.schedule').classes()).toContain('names-over')
    expect(wrapper.find('.add-milestone').exists()).toBe(true)
    expect(wrapper.find('.plan-entity').exists()).toBe(true)
    wrapper.unmount()
  })

  it('makes no floor when the names are hidden', () => {
    stubMedia({ width: true })
    const wrapper = mountSchedule({ hideEntities: true })

    expect(wrapper.find('.schedule').classes()).not.toContain('names-over')
    wrapper.unmount()
  })

  // the heights of these rows are computed: the name of the entity and the
  // one of its assignee each take a floor
  it('makes room for the names of an entity and of its assignees', () => {
    const height = () => {
      const wrapper = mountSubchildren(buildSubchildrenHierarchy(1))
      const { style } = wrapper.find('.timeline .child-line').element
      wrapper.unmount()
      return [style.height, style.paddingTop]
    }

    expect(height()).toEqual(['92px', '13px'])
    stubMedia({ width: true })
    expect(height()).toEqual(['136px', '35px'])
  })

  it('moves no bar', () => {
    const handles = () => {
      const wrapper = mountSchedule()
      const event = touch('touchstart', 300)
      rootBar(wrapper).find('.timebar-center').element.dispatchEvent(event)
      const result = [
        rootBar(wrapper).find('.timebar-left-hand').exists(),
        event.defaultPrevented
      ]
      document.dispatchEvent(new Event('touchend'))
      wrapper.unmount()
      return result
    }

    expect(handles()).toEqual([true, true])
    stubMedia({ width: true })
    // not prevented: a swipe that starts on a bar scrolls the timeline
    expect(handles()).toEqual([false, false])
    stubMedia({ landscape: true })
    expect(handles()).toEqual([false, false])
  })

  it('adds no milestone and plans no entity', () => {
    const editing = () => {
      const wrapper = mountSubchildren(undatedRows(), { withMilestones: true })
      const result = [
        wrapper.find('.add-milestone').exists(),
        wrapper.find('.plan-entity').exists()
      ]
      wrapper.unmount()
      return result
    }

    expect(editing()).toEqual([true, true])
    stubMedia({ width: true })
    expect(editing()).toEqual([false, false])
  })

  // a name lies over the timeline: a swipe that starts on it goes sideways
  // too, where the column of names only went up and down
  it('browses the timeline both ways from a name', () => {
    const browse = () => {
      const wrapper = mountSchedule({}, { attachTo: document.body })
      const scroller = wrapper.find('.timeline-content-wrapper').element
      scroller.scrollLeft = 500
      const name = wrapper.find('.root-element-name').element
      name.dispatchEvent(touch('touchstart', 300))
      document.dispatchEvent(touch('touchmove', 200))
      document.dispatchEvent(new Event('touchend'))
      const { scrollLeft } = scroller
      wrapper.unmount()
      return scrollLeft
    }

    expect(browse()).toBe(500)
    stubMedia({ width: true })
    expect(browse()).toBe(600)
  })

  // the browser scrolls the timeline under a finger: browsing it by hand
  // too moved it twice as far
  it('leaves the touch scroll of the timeline to the browser', async () => {
    const wrapper = mountSchedule({}, { attachTo: document.body })
    const scroller = wrapper.find('.timeline-content-wrapper').element
    const content = wrapper.find('.timeline-content')
    scroller.scrollLeft = 500

    content.element.dispatchEvent(touch('touchstart', 300))
    document.dispatchEvent(touch('touchmove', 200))
    document.dispatchEvent(new Event('touchend'))
    expect(scroller.scrollLeft).toBe(500)

    await content.trigger('mousedown', { clientX: 300, clientY: 100 })
    document.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 200, clientY: 100 })
    )
    document.dispatchEvent(new MouseEvent('mouseup'))
    expect(scroller.scrollLeft).toBe(600)
    wrapper.unmount()
  })
})

describe('Schedule widget - loading', () => {
  // A line of the names column stands in front of a line of the timeline.
  it('draws as many lines in both columns during its first read', () => {
    const wrapper = mountSchedule({ hierarchy: [], isLoading: true })

    expect(wrapper.findAll('.entity-name-list .skeleton-line')).toHaveLength(6)
    expect(wrapper.findAll('.timeline-content .skeleton-line')).toHaveLength(6)
    wrapper.unmount()
  })

  it('keeps its rows during a later read', () => {
    const wrapper = mountSchedule({ isLoading: true })

    expect(wrapper.find('.skeleton-line').exists()).toBe(false)
    wrapper.unmount()
  })

  it('draws no line once an empty read is over', () => {
    const wrapper = mountSchedule({ hierarchy: [] })

    expect(wrapper.find('.skeleton-line').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('Schedule widget - inactive person', () => {
  it('flags the avatar of an inactive person', () => {
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, avatar: true, inactive: true }]
    })
    const row = wrapper.find('.entity-name.root')

    // the same place on every row: after the name, it moved with its length
    const flag = row.find('.avatar .inactive-flag')

    expect(row.classes()).toContain('inactive')
    // an icon: a word cut the names of the narrow column
    expect(flag.text()).toBe('')
    expect(flag.attributes()).toMatchObject({
      'aria-label': 'schedule.inactive',
      role: 'img',
      title: 'schedule.inactive'
    })
    wrapper.unmount()
  })

  it('leaves the row of an active person unflagged', () => {
    const wrapper = mountSchedule({ hierarchy: [{ ...person, avatar: true }] })
    const row = wrapper.find('.entity-name.root')

    expect(row.classes()).not.toContain('inactive')
    expect(row.find('.inactive-flag').exists()).toBe(false)
    expect(wrapper.find('.entity-line.root-element').classes()).not.toContain(
      'inactive'
    )
    wrapper.unmount()
  })

  it('grays the bar of an inactive person', () => {
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, inactive: true }]
    })

    expect(wrapper.find('.entity-line.root-element').classes()).toContain(
      'inactive'
    )
    wrapper.unmount()
  })

  // the drop from the unassigned tasks and the move of a bar to the row
  it('refuses an inactive person before checking the team or the page rule', () => {
    const assignRule = vi.fn(() => null)
    const wrapper = mountSchedule({ assignRule })

    expect(
      wrapper.vm.getDropForbiddenReason(task, { ...person, inactive: true })
    ).toBe('inactive')
    expect(
      wrapper.vm.getDropForbiddenReason(task, {
        ...person,
        id: 'person-9',
        inactive: true
      })
    ).toBe('inactive')
    expect(assignRule).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('tells why on the row of an inactive person during a drag', async () => {
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, inactive: true }],
      draggedItems: [task]
    })

    await wrapper.find('.children[data-root-element-id]').trigger('dragenter')

    expect(wrapper.find('.drop-forbidden-message').text()).toContain(
      'schedule.drop_forbidden_inactive'
    )
    wrapper.unmount()
  })

  it('takes no task dropped on the row of an inactive person', async () => {
    const wrapper = mountSchedule({
      hierarchy: [{ ...person, inactive: true }],
      draggedItems: [task]
    })
    const row = wrapper.find('.children[data-root-element-id]')

    await row.trigger('dragenter')
    row.element.dispatchEvent(
      new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: 300 })
    )
    await nextTick()

    expect(wrapper.emitted('item-drop')).toBeUndefined()
    wrapper.unmount()
  })
})

describe('Schedule widget - drop from the unassigned tasks', () => {
  // the team schedule names its backlog tasks with their sequence
  const backlogTask = () => ({
    ...task,
    type: 'Task',
    entity_type_name: 'Shot',
    entity_name: 'SH010',
    full_entity_name: 'Shot / SQ01 / SH010',
    estimation: 480,
    start_date: null,
    due_date: null
  })

  // trigger() drops the clientX of a drag event in jsdom
  const dropOnRow = async (wrapper, clientX) => {
    const row = wrapper.find('.children[data-root-element-id]')
    await row.trigger('dragenter', { clientX })
    row.element.dispatchEvent(
      new MouseEvent('drop', { bubbles: true, cancelable: true, clientX })
    )
    await nextTick()
  }

  it('hands the page a dated copy that keeps the name of the task', async () => {
    const dragged = { ...backlogTask(), estimation: 1440 }
    const wrapper = mountSchedule({ draggedItems: [dragged] })

    await dropOnRow(wrapper, 300)

    const [[dropped, row]] = wrapper.emitted('item-drop')
    expect(dropped.full_entity_name).toBe('Shot / SQ01 / SH010')
    // three days of work
    expect([dropped.start_date, dropped.due_date]).toEqual([
      '2026-08-17',
      '2026-08-19'
    ])
    expect(dropped.parentElement.id).toBe(row.id)
    wrapper.unmount()
  })

  // a refused drop leaves the task in the backlog, as its card showed it
  it('leaves the dragged task as it was', async () => {
    const dragged = backlogTask()
    const wrapper = mountSchedule({ draggedItems: [dragged] })

    await dropOnRow(wrapper, 300)

    expect(wrapper.emitted('item-drop')).toHaveLength(1)
    expect(dragged).toEqual(backlogTask())
    wrapper.unmount()
  })

  it('names a task the page left unnamed after its entity', async () => {
    const unnamed = backlogTask()
    delete unnamed.full_entity_name
    const wrapper = mountSchedule({ draggedItems: [unnamed] })

    await dropOnRow(wrapper, 300)

    expect(wrapper.emitted('item-drop')[0][0].full_entity_name).toBe(
      'Shot / SH010'
    )
    wrapper.unmount()
  })
})

describe('Schedule widget - the task rows of an inactive person', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  // person-2 left the studio: their row stays for the task they still hold
  const mountRows = ({ withEmptyRow = false } = {}) => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    const [task] = row.children.get('person-1')
    const kept = {
      ...task,
      id: 'task-kept',
      entity: { name: 'SH9' },
      assignees: ['person-2'],
      startDate: moment.utc('2026-08-24'),
      endDate: moment.utc('2026-08-28')
    }
    root.people['person-2'] = {
      ...person,
      id: 'person-2',
      active: false,
      daysOff: []
    }
    row.children = new Map([
      ['person-1', [task]],
      ['person-2', [kept]]
    ])
    if (withEmptyRow) {
      root.people['person-3'] = { ...person, id: 'person-3', daysOff: [] }
      row.children.set('person-3', [])
    }
    // the page owns the assignees, as ProductionSchedule does
    return mountSubchildren(hierarchy, {
      onItemAssign: (item, personId) => {
        item.assignees = [...item.assignees, personId]
      },
      onItemUnassign: (item, personId) => {
        item.assignees = item.assignees.filter(id => id !== personId)
      }
    })
  }
  const barOf = (wrapper, personId) =>
    wrapper.find(`.subchild[data-person-id="${personId}"] .timebar-center`)
  const dragOverRows = async (wrapper, bar, personIds, ctrlKey = false) => {
    await bar.trigger('mousedown', { clientX: 300, ctrlKey })
    personIds.forEach(personId => {
      wrapper
        .find(`.subchild[data-person-id="${personId}"]`)
        .element.dispatchEvent(
          new MouseEvent('mousemove', { bubbles: true, clientX: 300, ctrlKey })
        )
    })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey })
    )
    await nextTick()
  }
  // Ctrl+click the bar of one row, then Ctrl+drag the bar of the other one
  // over the empty row and onto the row of the person who left
  const dragBothOverRows = async (wrapper, selectedId, pressedId) => {
    await dragOverRows(wrapper, barOf(wrapper, selectedId), [], true)
    await dragOverRows(
      wrapper,
      barOf(wrapper, pressedId),
      ['person-3', 'person-2'],
      true
    )
  }
  const rowsOf = (wrapper, event) =>
    (wrapper.emitted(event) ?? []).map(([item, personId]) => [
      item.id,
      personId
    ])

  it('flags the row of an inactive person', () => {
    const wrapper = mountRows()

    const labels = wrapper.findAll('.subchild-label')
    expect(labels.map(label => label.find('.inactive-flag').exists())).toEqual(
      [false, true]
    )
    expect(labels[1].find('.inactive-flag').attributes()).toMatchObject({
      role: 'img',
      'aria-label': 'schedule.inactive',
      title: 'schedule.inactive'
    })
    expect(
      labels.map(label => label.find('.subchild-avatar.inactive').exists())
    ).toEqual([false, true])
    wrapper.unmount()
  })

  it('keeps a task off the row of an inactive person', async () => {
    const wrapper = mountRows()

    await dragOverRows(wrapper, barOf(wrapper, 'person-1'), ['person-2'])

    expect(rowsOf(wrapper, 'item-assign')).toEqual([])
    expect(rowsOf(wrapper, 'item-unassign')).toEqual([])
    wrapper.unmount()
  })

  it('moves a task off the row of an inactive person', async () => {
    const wrapper = mountRows()

    await dragOverRows(wrapper, barOf(wrapper, 'person-2'), ['person-1'])

    expect(rowsOf(wrapper, 'item-assign')).toEqual([['task-kept', 'person-1']])
    expect(rowsOf(wrapper, 'item-unassign')).toEqual([
      ['task-kept', 'person-2']
    ])
    wrapper.unmount()
  })

  // nothing else could give the task back to the person who left
  it('takes a task back to the inactive row it left during the drag', async () => {
    const wrapper = mountRows()

    await dragOverRows(wrapper, barOf(wrapper, 'person-2'), [
      'person-1',
      'person-2'
    ])

    expect(rowsOf(wrapper, 'item-assign')).toEqual([
      ['task-kept', 'person-1'],
      ['task-kept', 'person-2']
    ])
    wrapper.unmount()
  })

  it('takes back only the selected task that left the inactive row', async () => {
    const wrapper = mountRows({ withEmptyRow: true })

    await dragBothOverRows(wrapper, 'person-1', 'person-2')

    expect(rowsOf(wrapper, 'item-assign')).toEqual([
      ['task-0', 'person-3'],
      ['task-kept', 'person-3'],
      ['task-kept', 'person-2']
    ])
    wrapper.unmount()
  })

  it('takes a selected task back to the inactive row it left, pressed or not', async () => {
    const wrapper = mountRows({ withEmptyRow: true })

    await dragBothOverRows(wrapper, 'person-2', 'person-1')

    expect(rowsOf(wrapper, 'item-assign')).toEqual([
      ['task-kept', 'person-3'],
      ['task-0', 'person-3'],
      ['task-kept', 'person-2']
    ])
    wrapper.unmount()
  })
})

// A task assigned to several people has one bar per assignee row, all of
// them the same object: the selection cannot tell which one was clicked.
describe('Schedule widget - a selected task of several assignees', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  // task-q is on the rows of person-1 and person-2
  const mountRows = ({ pressedRowId = 'person-3' } = {}) => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    const [task] = row.children.get('person-1')
    const withDates = (id, assignees, start, end) => ({
      ...task,
      id,
      assignees,
      startDate: moment.utc(start),
      endDate: moment.utc(end)
    })
    const shared = withDates(
      'task-q',
      ['person-1', 'person-2'],
      '2026-08-24',
      '2026-08-28'
    )
    const pressed = withDates(
      'task-p',
      [pressedRowId],
      '2026-09-07',
      '2026-09-11'
    )
    const other = withDates('task-s', ['person-5'], '2026-09-21', '2026-09-25')
    ;['person-2', 'person-3', 'person-4', 'person-5'].forEach(id => {
      root.people[id] = { ...person, id, daysOff: [] }
    })
    const rows = new Map(
      ['person-1', 'person-2', 'person-3', 'person-4', 'person-5'].map(id => [
        id,
        []
      ])
    )
    rows.get(pressedRowId).push(pressed)
    rows.get('person-1').push(shared)
    rows.get('person-2').push(shared)
    rows.get('person-5').push(other)
    row.children = rows
    // the page owns the assignees, as ProductionSchedule does
    return mountSubchildren(hierarchy, {
      onItemAssign: (item, personId) => {
        item.assignees = [...item.assignees, personId]
      },
      onItemUnassign: (item, personId) => {
        item.assignees = item.assignees.filter(id => id !== personId)
      }
    })
  }
  const barOf = (wrapper, personId) =>
    wrapper.find(`.subchild[data-person-id="${personId}"] .timebar-center`)
  // with Ctrl held, as a multi-selection is built
  const ctrlDragOverRows = async (wrapper, bar, personIds) => {
    await bar.trigger('mousedown', { clientX: 300, ctrlKey: true })
    personIds.forEach(personId => {
      wrapper
        .find(`.subchild[data-person-id="${personId}"]`)
        .element.dispatchEvent(
          new MouseEvent('mousemove', {
            bubbles: true,
            clientX: 300,
            ctrlKey: true
          })
        )
    })
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
    )
    await nextTick()
  }
  const unassignedRows = wrapper =>
    (wrapper.emitted('item-unassign') ?? []).map(([item, personId]) => [
      item.id,
      personId
    ])

  it('takes a selected task off the row it was clicked on', async () => {
    const wrapper = mountRows()

    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-2'), [])
    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-3'), ['person-4'])

    expect(unassignedRows(wrapper)).toEqual([
      ['task-q', 'person-2'],
      ['task-p', 'person-3']
    ])
    wrapper.unmount()
  })

  it('takes it off that row when the pressed bar shares an assignee', async () => {
    const wrapper = mountRows({ pressedRowId: 'person-1' })

    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-2'), [])
    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-1'), ['person-4'])

    expect(unassignedRows(wrapper)).toEqual([
      ['task-q', 'person-2'],
      ['task-p', 'person-1']
    ])
    wrapper.unmount()
  })

  it('takes it off the row it still sits on once the clicked row lost it', async () => {
    const wrapper = mountRows()
    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-2'), [])
    // another change takes person-2 off the task while it stays selected
    const [root] = wrapper.props('hierarchy')
    const rows = root.children[0].children
    const [shared] = rows.get('person-2')
    shared.assignees = ['person-1']
    rows.set('person-2', [])
    await nextTick()

    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-3'), ['person-4'])

    expect(unassignedRows(wrapper)).toEqual([
      ['task-q', 'person-1'],
      ['task-p', 'person-3']
    ])
    wrapper.unmount()
  })

  it('follows the selected task to its new row in the next drag', async () => {
    const wrapper = mountRows()
    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-2'), [])
    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-3'), ['person-4'])

    await ctrlDragOverRows(wrapper, barOf(wrapper, 'person-5'), ['person-3'])

    expect(unassignedRows(wrapper).slice(2)).toEqual([
      ['task-q', 'person-4'],
      ['task-p', 'person-4'],
      ['task-s', 'person-5']
    ])
    wrapper.unmount()
  })
})

// The bars of a task type and of an entity group go in a multi-selection
// like a task bar, with no assignees of their own.
describe('Schedule widget - a group bar selected with a task', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  it.each([
    ['an entity group', '.child-line > .timebar > .timebar-center'],
    ['a task type', '.root-element .timebar > .timebar-center']
  ])('moves the task selected with %s bar', async (_, groupBar) => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [root] = hierarchy
    const [row] = root.children
    root.people['person-2'] = { ...person, id: 'person-2', daysOff: [] }
    row.children.set('person-2', [])
    const wrapper = mountSubchildren(hierarchy)
    const press = async (bar, personIds) => {
      await bar.trigger('mousedown', { clientX: 300, ctrlKey: true })
      personIds.forEach(personId => {
        wrapper
          .find(`.subchild[data-person-id="${personId}"]`)
          .element.dispatchEvent(
            new MouseEvent('mousemove', {
              bubbles: true,
              clientX: 300,
              ctrlKey: true
            })
          )
      })
      document.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, clientX: 300, ctrlKey: true })
      )
      await nextTick()
    }

    await press(wrapper.find(groupBar), [])
    await press(
      wrapper.find('.subchild[data-person-id="person-1"] .timebar-center'),
      ['person-2']
    )

    expect(
      (wrapper.emitted('item-assign') ?? []).map(([item, personId]) => [
        item.id,
        personId
      ])
    ).toEqual([['task-0', 'person-2']])
    wrapper.unmount()
  })
})

// Each entity group has its own person rows, and two task types may group
// their tasks by the same entity type.
describe('Schedule widget - a person row of another entity group', () => {
  let rafSpy

  beforeEach(() => {
    rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation(callback => {
        callback()
        return 0
      })
  })

  afterEach(() => {
    rafSpy.mockRestore()
  })

  const addRow = (root, group, personId, tasks = []) => {
    root.people[personId] = { ...person, id: personId, daysOff: [] }
    group.children.set(personId, tasks)
  }

  const drag = async (wrapper, bar, row, { ctrlKey = false, toX = 300 }) => {
    await bar.trigger('mousedown', { clientX: 300, ctrlKey })
    if (row) {
      row.element.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, clientX: toX, ctrlKey })
      )
    }
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: toX, ctrlKey })
    )
    await nextTick()
  }

  const emittedRows = (wrapper, event) =>
    (wrapper.emitted(event) ?? []).map(([item, personId]) => [
      item.id,
      personId
    ])

  it('moves a selected task of another group in time only', async () => {
    const hierarchy = buildSubchildrenHierarchy(2)
    const [root] = hierarchy
    const [character, prop] = root.children
    const [other] = prop.children.get('person-1')
    addRow(root, character, 'person-2')
    const otherStart = other.startDate.clone()
    const wrapper = mountSubchildren(hierarchy)
    const rowOf = (group, personId) =>
      wrapper.find(
        `.subchild[data-entity-type-id="${group.object_id}"][data-person-id="${personId}"]`
      )

    await drag(wrapper, rowOf(prop, 'person-1').find('.timebar-center'), null, {
      ctrlKey: true
    })
    await drag(
      wrapper,
      rowOf(character, 'person-1').find('.timebar-center'),
      rowOf(character, 'person-2'),
      { ctrlKey: true, toX: 400 }
    )

    expect(emittedRows(wrapper, 'item-unassign')).toEqual([
      ['task-0', 'person-1']
    ])
    expect(emittedRows(wrapper, 'item-assign')).toEqual([
      ['task-0', 'person-2']
    ])
    expect(other.startDate.isAfter(otherStart)).toBe(true)
    wrapper.unmount()
  })

  // a Modeling task on person-1, and a Rigging task on person-2, both
  // grouped by the same entity type; Rigging also shows person-3
  const mountTwoTaskTypes = () => {
    const hierarchy = buildSubchildrenHierarchy(1)
    const [rigging] = buildSubchildrenHierarchy(1)
    rigging.id = 'tt-2'
    rigging.task_type_id = 'tt-2'
    rigging.people = {}
    const [riggingGroup] = rigging.children
    riggingGroup.id = 'seq-0-rigging'
    const [riggingTask] = riggingGroup.children.get('person-1')
    riggingTask.id = 'task-rigging'
    riggingTask.assignees = ['person-2']
    riggingGroup.children.delete('person-1')
    addRow(rigging, riggingGroup, 'person-2', [riggingTask])
    addRow(rigging, riggingGroup, 'person-3')
    hierarchy.push(rigging)
    const wrapper = mountSubchildren(hierarchy)
    const rowOf = (rootId, personId) =>
      wrapper.find(
        `[data-root-element-id="${rootId}"] .subchild[data-person-id="${personId}"]`
      )
    return { wrapper, rowOf }
  }

  it('keeps a bar off the person rows of another task type', async () => {
    const { wrapper, rowOf } = mountTwoTaskTypes()

    await drag(
      wrapper,
      rowOf('tt-1', 'person-1').find('.timebar-center'),
      rowOf('tt-2', 'person-2'),
      {}
    )

    expect(wrapper.emitted('item-unassign')).toBeUndefined()
    expect(wrapper.emitted('item-assign')).toBeUndefined()
    wrapper.unmount()
  })

  it('keeps the selection off the rows of the task type not pressed', async () => {
    const { wrapper, rowOf } = mountTwoTaskTypes()

    await drag(wrapper, rowOf('tt-2', 'person-2').find('.timebar-center'), null, {
      ctrlKey: true
    })
    await drag(
      wrapper,
      rowOf('tt-1', 'person-1').find('.timebar-center'),
      rowOf('tt-2', 'person-3'),
      { ctrlKey: true }
    )

    expect(wrapper.emitted('item-unassign')).toBeUndefined()
    expect(wrapper.emitted('item-assign')).toBeUndefined()
    wrapper.unmount()
  })

  it('leaves a selected task of another task type on its row', async () => {
    const { wrapper, rowOf } = mountTwoTaskTypes()

    await drag(wrapper, rowOf('tt-1', 'person-1').find('.timebar-center'), null, {
      ctrlKey: true
    })
    await drag(
      wrapper,
      rowOf('tt-2', 'person-2').find('.timebar-center'),
      rowOf('tt-2', 'person-3'),
      { ctrlKey: true }
    )

    expect(emittedRows(wrapper, 'item-unassign')).toEqual([
      ['task-rigging', 'person-2']
    ])
    expect(emittedRows(wrapper, 'item-assign')).toEqual([
      ['task-rigging', 'person-3']
    ])
    wrapper.unmount()
  })
})
