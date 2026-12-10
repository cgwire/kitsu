import { ClockIcon } from '@lucide/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

import {
  DEFAULT_WORKING_DAYS,
  setClosures,
  setWorkingDays
} from '@/lib/time'

import UserCalendar from '@/components/widgets/UserCalendar.vue'

const todoStatus = {
  id: 'status-1',
  name: 'Todo',
  short_name: 'todo',
  color: '#f5f5f5',
  is_default: true
}
const wipStatus = {
  id: 'status-2',
  name: 'WIP',
  short_name: 'wip',
  color: '#3273dc',
  is_default: false
}
const taskType = { id: 'type-1', name: 'Animation', color: '#1e90ff' }

// The calendar opens on the current month.
const toDateKey = date =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-` +
  `${String(date.getDate()).padStart(2, '0')}`

const previewPath = '/api/pictures/previews/preview-files/preview-1.png'

const mountCalendar = async (
  taskStatus,
  {
    task: taskOverrides = {},
    previewFileStatusMap,
    props = {},
    firstDayOfWeek = 1,
    dateFormat = 'YYYY-MM-DD'
  } = {}
) => {
  const today = toDateKey(new Date())
  const task = {
    id: 'task-1',
    project_id: 'project-1',
    task_type_id: taskType.id,
    task_status_id: taskStatus.id,
    start_date: today,
    due_date: today,
    full_entity_name: 'Prod / SH010',
    entity_preview_file_id: null,
    ...taskOverrides
  }
  const store = createStore({
    state: { firstDayOfWeek },
    mutations: {
      SET_FIRST_DAY_OF_WEEK(state, day) {
        state.firstDayOfWeek = day
      }
    },
    getters: {
      dateFormat: () => dateFormat,
      firstDayOfWeek: state => state.firstDayOfWeek,
      previewFileStatusMap: () => previewFileStatusMap,
      productionMap: () => new Map(),
      taskMap: () => new Map([[task.id, task]]),
      taskStatusMap: () => new Map([[taskStatus.id, taskStatus]]),
      taskTypeMap: () => new Map([[taskType.id, taskType]])
    }
  })
  const wrapper = mount(UserCalendar, {
    props: { tasks: [task], isLoading: false, ...props },
    global: { plugins: [store] }
  })
  await flushPromises()
  return wrapper
}

describe('UserCalendar', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    [0, 'fc-day-sun'],
    [1, 'fc-day-mon'],
    [6, 'fc-day-sat']
  ])('starts the weeks on day %i, the first day of the user', async (day, dayClass) => {
    const wrapper = await mountCalendar(todoStatus, { firstDayOfWeek: day })
    expect(wrapper.find('.fc-col-header-cell').classes()).toContain(dayClass)
    wrapper.unmount()
  })

  // A change saved in another tab reaches the user while the page is open.
  it('follows a change of the first day of the user', async () => {
    const wrapper = await mountCalendar(todoStatus, { firstDayOfWeek: 1 })

    wrapper.vm.$store.commit('SET_FIRST_DAY_OF_WEEK', 0)
    await flushPromises()

    expect(wrapper.find('.fc-col-header-cell').classes()).toContain('fc-day-sun')
    wrapper.unmount()
  })

  // Out of the box the default status is near white, unreadable on the light
  // event chip.
  it('draws the status dot of the default status in grey', async () => {
    const wrapper = await mountCalendar(todoStatus)
    const dot = wrapper.find('.status-dot')
    expect(dot.exists()).toBe(true)
    expect(dot.element.style.background).toBe('rgb(111, 114, 122)')
    wrapper.unmount()
  })

  it('draws the status dot of another status in its color', async () => {
    const wrapper = await mountCalendar(wipStatus)
    const dot = wrapper.find('.status-dot')
    expect(dot.exists()).toBe(true)
    expect(dot.element.style.background).toBe('rgb(50, 115, 220)')
    wrapper.unmount()
  })

  it('draws no picture for an entity without preview', async () => {
    const wrapper = await mountCalendar(todoStatus)
    expect(wrapper.find('.event-thumbnail').exists()).toBe(true)
    expect(wrapper.find('.event-thumbnail img').exists()).toBe(false)
    wrapper.unmount()
  })

  it('draws a preview the registry does not know under its usual URL', async () => {
    const wrapper = await mountCalendar(todoStatus, {
      task: { entity_preview_file_id: 'preview-1' },
      previewFileStatusMap: reactive(new Map())
    })
    expect(wrapper.find('.event-thumbnail img').attributes('src')).toBe(
      previewPath
    )
    wrapper.unmount()
  })

  it('waits for a processing preview before drawing it', async () => {
    const wrapper = await mountCalendar(todoStatus, {
      task: { entity_preview_file_id: 'preview-1' },
      previewFileStatusMap: reactive(new Map([['preview-1', 'processing']]))
    })
    expect(wrapper.find('.event-thumbnail').exists()).toBe(true)
    expect(wrapper.find('.event-thumbnail img').exists()).toBe(false)
    wrapper.unmount()
  })

  // A new URL: the plain one may have got a 404 while Zou built the picture.
  it('draws the preview once the registry knows it ready', async () => {
    const previewFileStatusMap = reactive(new Map([['preview-1', 'processing']]))
    const wrapper = await mountCalendar(todoStatus, {
      task: { entity_preview_file_id: 'preview-1' },
      previewFileStatusMap
    })
    previewFileStatusMap.set('preview-1', 'ready')
    await flushPromises()
    expect(wrapper.find('.event-thumbnail img').attributes('src')).toBe(
      `${previewPath}?ready`
    )
    wrapper.unmount()
  })

  it('writes the period of a day off in the date format of the user', async () => {
    const day = new Date()
    const date = toDateKey(day)
    const wrapper = await mountCalendar(todoStatus, {
      dateFormat: 'DD/MM/YYYY',
      props: { daysOff: [{ id: 'day-off-1', date, end_date: date }] }
    })
    const shownDate = [
      String(day.getDate()).padStart(2, '0'),
      String(day.getMonth() + 1).padStart(2, '0'),
      day.getFullYear()
    ].join('/')

    // The weekend shading draws the same marker, without a title.
    expect(wrapper.find('.calendar-day-off[title]').attributes('title')).toBe(
      `timesheets.day_off (${shownDate})`
    )
    wrapper.unmount()
  })

  // The class gives the briefcase the amber of the days off
  it('marks a day off with the icon of the days off', async () => {
    const date = toDateKey(new Date())
    const wrapper = await mountCalendar(todoStatus, {
      props: { daysOff: [{ id: 'day-off-1', date, end_date: date }] }
    })
    const marker = wrapper.find('.calendar-day-off[title]')
    expect(marker.find('.lucide-briefcase').classes()).toContain('day-off-icon')
    expect(marker.find('.closure-icon').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the error of a failed load under its toolbar', async () => {
    const wrapper = await mountCalendar(todoStatus, {
      props: { isError: true }
    })
    expect(wrapper.find('.calendar-toolbar + .error').text()).toBe(
      'main.loading_error'
    )
    wrapper.unmount()
  })

  it('shows no error by default', async () => {
    const wrapper = await mountCalendar(todoStatus)
    expect(wrapper.find('.error').exists()).toBe(false)
    wrapper.unmount()
  })

  describe('days off of the studio week', () => {
    afterEach(() => {
      setWorkingDays(DEFAULT_WORKING_DAYS)
    })

    const grayedDays = wrapper => [
      ...new Set(
        wrapper
          .findAll('td.fc-daygrid-day')
          .filter(cell => cell.find('.fc-bg-event').exists())
          .map(cell =>
            cell.classes().find(name => /^fc-day-[a-z]{3}$/.test(name))
          )
      )
    ]

    it('grays Saturday and Sunday by default', async () => {
      const wrapper = await mountCalendar(todoStatus)
      expect(grayedDays(wrapper).sort()).toEqual(['fc-day-sat', 'fc-day-sun'])
      wrapper.unmount()
    })

    it('grays the days off of the studio week', async () => {
      setWorkingDays([1, 1, 1, 1, 0, 0, 1])
      const wrapper = await mountCalendar(todoStatus)
      expect(grayedDays(wrapper).sort()).toEqual(['fc-day-fri', 'fc-day-sat'])
      wrapper.unmount()
    })

    it('follows a change of the studio week', async () => {
      const wrapper = await mountCalendar(todoStatus)
      setWorkingDays([1, 1, 1, 1, 0, 0, 1])
      await flushPromises()
      expect(grayedDays(wrapper).sort()).toEqual(['fc-day-fri', 'fc-day-sat'])
      wrapper.unmount()
    })

    it('grays no day when the studio works every day', async () => {
      setWorkingDays([1, 1, 1, 1, 1, 1, 1])
      const wrapper = await mountCalendar(todoStatus)
      expect(grayedDays(wrapper)).toEqual([])
      wrapper.unmount()
    })
  })

  describe('closures', () => {
    // The calendar opens on December 2026
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date(2026, 11, 7), toFake: ['Date'] })
    })

    afterEach(() => {
      setClosures([])
      vi.useRealTimers()
    })

    const christmas = {
      id: 'closure-1',
      date: '2026-12-25',
      end_date: '2026-12-25',
      description: 'Christmas'
    }

    const cellOf = (wrapper, date) =>
      wrapper.find(`td.fc-daygrid-day[data-date="${date}"]`)

    it('grays a closure day with its description and its period', async () => {
      setClosures([christmas])
      const wrapper = await mountCalendar(todoStatus, {
        dateFormat: 'DD/MM/YYYY'
      })
      const cell = cellOf(wrapper, '2026-12-25')
      expect(cell.find('.fc-bg-event').attributes('style')).toBe(
        'background-color: var(--calendar-weekend);'
      )
      const marker = cell.find('.calendar-day-off')
      expect(marker.attributes('title')).toBe('Christmas (25/12/2026)')
      expect(marker.text()).toBe('Christmas')
      expect(marker.find('.closure-icon').exists()).toBe(true)
      wrapper.unmount()
    })

    it('names a closure without a description', async () => {
      setClosures([{ ...christmas, description: null }])
      const wrapper = await mountCalendar(todoStatus)
      const marker = cellOf(wrapper, '2026-12-25').find('.calendar-day-off')
      expect(marker.attributes('title')).toBe(
        'closures.default_description (2026-12-25)'
      )
      expect(marker.text()).toBe('closures.default_description')
      wrapper.unmount()
    })

    it('marks a day closed twice once', async () => {
      const assumption = { ...christmas, id: 'closure-2' }
      setClosures([christmas, assumption])
      const wrapper = await mountCalendar(todoStatus)
      const cell = cellOf(wrapper, '2026-12-25')
      expect(cell.findAll('.fc-bg-event')).toHaveLength(1)
      wrapper.unmount()
    })

    // As the header of the schedule, without a second gray
    it('names a closed day off of the week on its gray', async () => {
      setClosures([
        { ...christmas, date: '2026-12-26', end_date: '2026-12-26' }
      ])
      const wrapper = await mountCalendar(todoStatus)
      const cell = cellOf(wrapper, '2026-12-26')
      expect(
        cell.findAll('.fc-bg-event').map(event => event.attributes('style'))
      ).toEqual([
        'background-color: var(--calendar-weekend);',
        'background-color: transparent;'
      ])
      expect(cell.find('.calendar-day-off[title]').attributes('title')).toBe(
        'Christmas (2026-12-26)'
      )
      wrapper.unmount()
    })

    // As in the header of the schedule: the closure names the day, and the
    // day off of the person does not draw a second label over it
    it('names a closed day of a day off of the person after the closure', async () => {
      setClosures([christmas])
      const wrapper = await mountCalendar(todoStatus, {
        props: {
          daysOff: [
            { id: 'day-off-1', date: '2026-12-24', end_date: '2026-12-25' }
          ]
        }
      })
      const labels = date =>
        cellOf(wrapper, date)
          .findAll('.calendar-day-off[title]')
          .map(marker => marker.text())
      expect(labels('2026-12-24')).toEqual(['timesheets.day_off'])
      expect(labels('2026-12-25')).toEqual(['Christmas'])
      wrapper.unmount()
    })

    it('follows a change of the closures', async () => {
      const wrapper = await mountCalendar(todoStatus)
      const hasBackground = () =>
        cellOf(wrapper, '2026-12-25').find('.fc-bg-event').exists()
      expect(hasBackground()).toBe(false)
      setClosures([christmas])
      await flushPromises()
      expect(hasBackground()).toBe(true)
      wrapper.unmount()
    })
  })

  describe('toolbar', () => {
    const title = wrapper => wrapper.find('.calendar-title').text()
    const button = (wrapper, name) =>
      wrapper.find(`.calendar-toolbar [data-action="${name}"]`)

    it('replaces the toolbar of FullCalendar', async () => {
      const wrapper = await mountCalendar(todoStatus)
      expect(wrapper.find('.fc-header-toolbar').exists()).toBe(false)
      expect(title(wrapper)).not.toBe('')
      wrapper.unmount()
    })

    it('moves to the next month and back to today', async () => {
      const wrapper = await mountCalendar(todoStatus)
      const currentTitle = title(wrapper)
      expect(button(wrapper, 'today').attributes('disabled')).toBeDefined()

      await button(wrapper, 'next').trigger('click')
      await flushPromises()
      expect(title(wrapper)).not.toBe(currentTitle)
      expect(button(wrapper, 'today').attributes('disabled')).toBeUndefined()

      await button(wrapper, 'today').trigger('click')
      await flushPromises()
      expect(title(wrapper)).toBe(currentTitle)
      wrapper.unmount()
    })

    // the clock of the Today buttons of the schedules
    it('shows a clock on the Today button', async () => {
      const wrapper = await mountCalendar(todoStatus)
      expect(button(wrapper, 'today').findComponent(ClockIcon).exists()).toBe(
        true
      )
      wrapper.unmount()
    })

    it('switches to the week view', async () => {
      const wrapper = await mountCalendar(todoStatus)
      await button(wrapper, 'dayGridWeek').trigger('click')
      await flushPromises()
      expect(button(wrapper, 'dayGridWeek').classes()).toContain('active')
      expect(button(wrapper, 'dayGridMonth').classes()).not.toContain('active')
      wrapper.unmount()
    })
  })

  describe('links to the timesheet of a day', () => {
    const today = toDateKey(new Date())
    const timeSpents = [{ date: today, duration: 120 }]
    const dayNumber = wrapper =>
      wrapper.find(`.fc-day[data-date="${today}"] .fc-daygrid-day-number`)

    it('opens the timesheet of a day from its number and its hours', async () => {
      const wrapper = await mountCalendar(todoStatus, { props: { timeSpents } })
      expect(dayNumber(wrapper).attributes('data-navlink')).toBeDefined()
      const hours = wrapper.find('.day-hours')
      expect(hours.attributes('role')).toBe('button')
      await hours.trigger('click')
      expect(wrapper.emitted('time-clicked')).toEqual([[today]])
      wrapper.unmount()
    })

    it('leaves the days unlinked when asked', async () => {
      const wrapper = await mountCalendar(todoStatus, {
        props: { timeSpents, withDayLinks: false }
      })
      expect(dayNumber(wrapper).attributes('data-navlink')).toBeUndefined()
      const hours = wrapper.find('.day-hours')
      expect(hours.attributes('role')).toBeUndefined()
      expect(hours.attributes('tabindex')).toBeUndefined()
      await hours.trigger('click')
      expect(wrapper.emitted('time-clicked')).toBeUndefined()
      wrapper.unmount()
    })

    // the person page keeps its calendar from a person to the next
    it('unlinks the days of a calendar already shown', async () => {
      const wrapper = await mountCalendar(todoStatus, { props: { timeSpents } })
      await wrapper.setProps({ withDayLinks: false })
      await flushPromises()
      expect(dayNumber(wrapper).attributes('data-navlink')).toBeUndefined()
      wrapper.unmount()
    })
  })

  describe('on a phone', () => {
    it('opens on the list view', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: true }))
      )
      const wrapper = await mountCalendar(todoStatus)
      const listButton = wrapper.find(
        '.calendar-toolbar [data-action="listWeek"]'
      )
      expect(listButton.classes()).toContain('active')
      wrapper.unmount()
    })
  })
})
