import { flushPromises, mount, shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import i18n, { loadLocaleMessages } from '@/lib/i18n'
import { localeCode } from '@/lib/lang'
import { setClosures } from '@/lib/time'
import { shallowMountWithI18n } from '../../fixtures/i18n'

import TimeSliderCell from '@/components/cells/TimeSliderCell.vue'
import TimesheetList from '@/components/lists/TimesheetList.vue'
import DayOffModal from '@/components/modals/DayOffModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import DateField from '@/components/widgets/DateField.vue'
import InfoQuestionMark from '@/components/widgets/InfoQuestionMark.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

const createListStore = (actions = {}, getters = {}) =>
  createStore({
    actions,
    getters: {
      isCurrentUserArtist: () => false,
      organisation: () => ({ hours_by_day: 8 }),
      productionMap: () => new Map(),
      taskTypeMap: () => new Map(),
      ...getters
    }
  })

const mountList = (props, getters) =>
  shallowMount(TimesheetList, {
    global: {
      plugins: [createListStore({}, getters)],
      stubs: { RouterLink: true }
    },
    props: { hideDayOff: false, ...props }
  })

// The real day off form, its fields stubbed
const mountListWithForm = props =>
  mount(TimesheetList, {
    global: {
      plugins: [createListStore()],
      stubs: { DateField: true, RouterLink: true, TextField: true }
    },
    props: { hideDayOff: false, ...props }
  })

const openDayOffModal = async wrapper => {
  await wrapper
    .findAllComponents(ButtonSimple)
    .find(button => button.props('text') === 'timesheets.day_off')
    .vm.$emit('click')
}

const fieldDates = wrapper =>
  wrapper.findAllComponents(DateField).map(field => field.props('modelValue'))

// The day off modal has utc date fields: they hold a day at UTC midnight,
// while the timesheet day is a local date. Kitsu makes the time zone of the
// user profile the moment default one: east of UTC, a local midnight is
// still the previous UTC day, whatever the zone of the test runner.
describe('lists/TimesheetList', () => {
  beforeEach(() => moment.tz.setDefault('Asia/Tokyo'))
  afterEach(() => moment.tz.setDefault())

  it('offers a day off on the day of the timesheet', async () => {
    const wrapper = mountList({ initialDate: '2026-08-04' })

    await openDayOffModal(wrapper)

    const modal = wrapper.findComponent(DayOffModal)
    expect(modal.props('active')).toBe(true)
    expect(modal.props('dayOffToEdit')).toEqual({
      date: new Date('2026-08-04T00:00:00.000Z')
    })
  })

  it('offers a day off on the picked day', async () => {
    const wrapper = mountList({ initialDate: '2026-08-04' })

    await wrapper
      .findComponent(DateField)
      .vm.$emit('update:model-value', moment('2026-08-06').toDate())
    await openDayOffModal(wrapper)

    expect(wrapper.findComponent(DayOffModal).props('dayOffToEdit')).toEqual({
      date: new Date('2026-08-06T00:00:00.000Z')
    })
  })

  // The amber of the days off of the calendar
  it.each([
    ['a day off', '2026-08-05', true],
    ['a working day', '2026-08-04', false]
  ])('colors the day off button on %s', (_, initialDate, isOff) => {
    const wrapper = mountList({
      initialDate,
      daysOff: [{ id: 'day-off-1', date: '2026-08-05', end_date: '2026-08-05' }]
    })
    const dayOffButton = wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('text') === 'timesheets.day_off')

    expect(dayOffButton.classes('is-day-off')).toBe(isOff)
  })

  it('writes the period of the day off in the date format of the user', () => {
    const wrapper = mountList(
      {
        initialDate: '2026-08-05',
        daysOff: [{ id: 'day-off-1', date: '2026-08-05', end_date: '2026-08-05' }]
      },
      { dateFormat: () => 'DD/MM/YYYY' }
    )

    expect(wrapper.findComponent(InfoQuestionMark).props('text')).toBe(
      'timesheets.day_off (05/08/2026)'
    )
  })

  it('writes the period of the day off to remove in the date format of the user', () => {
    const wrapper = shallowMountWithI18n(TimesheetList, {
      global: {
        plugins: [createListStore({}, { dateFormat: () => 'DD/MM/YYYY' })],
        stubs: { RouterLink: true }
      },
      props: {
        hideDayOff: false,
        initialDate: '2026-08-05',
        daysOff: [{ id: 'day-off-1', date: '2026-08-05', end_date: '2026-08-06' }]
      }
    })

    expect(wrapper.findComponent(DeleteModal).props('text')).toBe(
      'Days off are currently applied from 05/08/2026 to 06/08/2026. Are you sure you want to remove this period?'
    )
  })

  it('marks the day off button with the briefcase of the schedules', () => {
    const wrapper = mountList({ initialDate: '2026-08-04' })

    const dayOffButton = wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('text') === 'timesheets.day_off')
    expect(dayOffButton.props('icon')).toBe('briefcase')
  })

  describe('day steps', () => {
    // Midday in Tokyo, the profile zone of these tests
    const now = new Date('2026-08-05T12:00:00+09:00')
    const lockedArtist = {
      isCurrentUserArtist: () => true,
      organisation: () => ({ hours_by_day: 8, timesheets_locked: true })
    }

    const stepButton = (wrapper, name) =>
      wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.classes(name))
    const isStepDisabled = (wrapper, name) =>
      stepButton(wrapper, name).props('disabled')
    const step = async (wrapper, name) => {
      stepButton(wrapper, name).vm.$emit('click')
      await nextTick()
    }
    const day = date => moment(date).format('YYYY-MM-DD')

    beforeEach(() => {
      vi.useFakeTimers({
        now,
        toFake: ['Date', 'setInterval', 'clearInterval']
      })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    // The real messages, to read the day in the sentence of the day total
    const mountTranslatedList = props =>
      shallowMountWithI18n(TimesheetList, {
        global: {
          plugins: [createListStore()],
          stubs: { RouterLink: true }
        },
        props: { hideDayOff: false, timeSpentTotal: 6.5, ...props }
      })
    const dayTotal = wrapper => wrapper.find('.time-spent-total').text()

    it.each([
      ['2026-08-05', 'Today: 6.5 hours'],
      ['2026-08-04', 'Yesterday: 6.5 hours'],
      ['2026-08-03', 'Monday: 6.5 hours']
    ])('names the day %s in its total: %s', (initialDate, total) => {
      const wrapper = mountTranslatedList({ initialDate })

      expect(dayTotal(wrapper)).toBe(total)
    })

    it('names the day again after a step', async () => {
      const wrapper = mountTranslatedList({ initialDate: '2026-08-04' })

      await step(wrapper, 'previous-day')

      expect(dayTotal(wrapper)).toBe('Monday: 6.5 hours')
    })

    it('names the day in the language of the user', async () => {
      await loadLocaleMessages('fr')
      i18n.global.locale.value = 'fr'
      localeCode.value = 'fr'
      try {
        const wrapper = mountTranslatedList({ initialDate: '2026-08-03' })
        expect(dayTotal(wrapper)).toBe('Lundi : 6,5 heures')
        await step(wrapper, 'next-day')
        expect(dayTotal(wrapper)).toBe('Hier : 6,5 heures')
      } finally {
        i18n.global.locale.value = 'en'
        localeCode.value = 'en'
      }
    })

    // No time is logged on a day off
    it('says the day is off instead of its hours', () => {
      const wrapper = mountTranslatedList({
        initialDate: '2026-08-03',
        daysOff: [{ id: 'day-off-1', date: '2026-08-03', end_date: '2026-08-03' }]
      })

      expect(dayTotal(wrapper)).toBe('Monday: day off')
    })

    it('rounds the day total to two decimals', () => {
      const wrapper = mountTranslatedList({
        initialDate: '2026-08-03',
        timeSpentTotal: 20 / 60
      })

      expect(dayTotal(wrapper)).toBe('Monday: 0.33 hours')
    })

    // The rounded hours pick the noun: 1.001 reads as 1
    it.each([1, 1.001])('writes %s hour in the singular', timeSpentTotal => {
      const wrapper = mountTranslatedList({
        initialDate: '2026-08-03',
        timeSpentTotal
      })

      expect(dayTotal(wrapper)).toBe('Monday: 1 hour')
    })

    // The total of the day left stays, faded, until the day is read: the
    // pill changes its width once
    it('fades the hours of the day left while the day is read', async () => {
      const wrapper = mountTranslatedList({
        initialDate: '2026-08-03',
        isLoading: true,
        timeSpentTotal: 2
      })
      const hours = () => wrapper.find('.time-spent-total .hours')

      expect(dayTotal(wrapper)).toBe('Monday: 2 hours')
      expect(hours().classes()).toContain('is-loading')

      await wrapper.setProps({ isLoading: false, timeSpentTotal: 6.5 })
      expect(dayTotal(wrapper)).toBe('Monday: 6.5 hours')
      expect(hours().classes()).not.toContain('is-loading')
    })

    it('shows no day total when the day cannot be read', () => {
      const wrapper = mountTranslatedList({
        initialDate: '2026-08-03',
        isError: true
      })

      expect(wrapper.find('.time-spent-total').exists()).toBe(false)
    })

    it('steps to the day before and the day after', async () => {
      const wrapper = mountList({ initialDate: '2026-08-04' })

      await step(wrapper, 'previous-day')
      await step(wrapper, 'next-day')
      await step(wrapper, 'next-day')

      expect(wrapper.emitted('date-changed').map(([date]) => day(date))).toEqual(
        ['2026-08-03', '2026-08-04', '2026-08-05']
      )
      expect(day(wrapper.findComponent(DateField).props('modelValue'))).toBe(
        '2026-08-05'
      )
    })

    it('stops at today', () => {
      const wrapper = mountList({ initialDate: '2026-08-05' })

      expect(isStepDisabled(wrapper, 'next-day')).toBe(true)
      expect(isStepDisabled(wrapper, 'previous-day')).toBe(false)
    })

    it('goes back to today, and grays Today out there', async () => {
      const wrapper = mountList({ initialDate: '2026-08-03' })
      expect(isStepDisabled(wrapper, 'today-button')).toBe(false)

      await step(wrapper, 'today-button')

      expect(wrapper.emitted('date-changed').map(([date]) => day(date))).toEqual(
        ['2026-08-05']
      )
      expect(day(wrapper.findComponent(DateField).props('modelValue'))).toBe(
        '2026-08-05'
      )
      expect(isStepDisabled(wrapper, 'today-button')).toBe(true)
    })

    // The day links of the calendar and the URL open days to come too
    it('goes back to today from a day to come', async () => {
      const wrapper = mountList({ initialDate: '2026-08-07' })
      expect(isStepDisabled(wrapper, 'next-day')).toBe(true)
      expect(isStepDisabled(wrapper, 'today-button')).toBe(false)

      await step(wrapper, 'today-button')

      expect(day(wrapper.findComponent(DateField).props('modelValue'))).toBe(
        '2026-08-05'
      )
      expect(isStepDisabled(wrapper, 'today-button')).toBe(true)
    })

    it('puts Today between the day steps and the total of the day', () => {
      const wrapper = mountList({ initialDate: '2026-08-03' })
      const { element } = stepButton(wrapper, 'today-button')

      expect(element.previousElementSibling.classList).toContain('day-stepper')
      expect(element.nextElementSibling.classList).toContain('time-spent-total')
    })

    // Zou does not check the lock: the timesheet is its only guard
    it('stops one week back for an artist when the studio locks the timesheets', () => {
      const lockedDay = mountList({ initialDate: '2026-07-29' }, lockedArtist)
      const nextDay = mountList({ initialDate: '2026-07-30' }, lockedArtist)
      const unlockedArtist = mountList(
        { initialDate: '2026-07-29' },
        { isCurrentUserArtist: () => true }
      )
      const manager = mountList(
        { initialDate: '2026-07-29' },
        { organisation: lockedArtist.organisation }
      )

      expect(isStepDisabled(lockedDay, 'previous-day')).toBe(true)
      expect(isStepDisabled(lockedDay, 'next-day')).toBe(false)
      expect(isStepDisabled(nextDay, 'previous-day')).toBe(false)
      expect(isStepDisabled(unlockedArtist, 'previous-day')).toBe(false)
      expect(isStepDisabled(manager, 'previous-day')).toBe(false)
    })

    it('moves the bounds to the new day while the page stays open', async () => {
      vi.setSystemTime(new Date('2026-08-05T23:59:30+09:00'))
      const wrapper = mountList({ initialDate: '2026-08-05' }, lockedArtist)
      const field = wrapper.findComponent(DateField)
      expect(isStepDisabled(wrapper, 'next-day')).toBe(true)
      expect(isStepDisabled(wrapper, 'today-button')).toBe(true)

      vi.advanceTimersByTime(60 * 1000)
      await nextTick()

      expect(isStepDisabled(wrapper, 'next-day')).toBe(false)
      expect(isStepDisabled(wrapper, 'today-button')).toBe(false)
      expect(day(field.props('maxDate'))).toBe('2026-08-06')
      expect(day(field.props('minDate'))).toBe('2026-07-30')

      await step(wrapper, 'today-button')
      expect(day(field.props('modelValue'))).toBe('2026-08-06')

      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    })
  })

  describe('day off form', () => {
    const day = new Date('2026-08-04T00:00:00.000Z')
    const picked = new Date('2026-08-10T00:00:00.000Z')

    const pickStart = (modal, date) =>
      modal.findComponent(DateField).vm.$emit('update:model-value', date)

    // A time spent update, a socket event, or a store change renders the
    // list again while the form is open
    it('keeps the picks when the list renders again', async () => {
      const wrapper = mountListWithForm({ initialDate: '2026-08-04' })
      await openDayOffModal(wrapper)
      const modal = wrapper.findComponent(DayOffModal)
      const dayOff = modal.props('dayOffToEdit')

      await pickStart(modal, picked)
      await wrapper.setProps({ timeSpentTotal: 2 })

      expect(fieldDates(modal)).toEqual([picked, picked])
      expect(modal.props('dayOffToEdit')).toBe(dayOff)
    })

    it('resets the form on each opening', async () => {
      const wrapper = mountListWithForm({ initialDate: '2026-08-04' })
      await openDayOffModal(wrapper)
      const modal = wrapper.findComponent(DayOffModal)

      await pickStart(modal, picked)
      await modal.find('.button.is-link').trigger('click')
      expect(modal.props('active')).toBe(false)
      await openDayOffModal(wrapper)

      expect(modal.props('active')).toBe(true)
      expect(fieldDates(modal)).toEqual([day, day])
    })

    // Bound with v-model, as the pages do. A form canceled during its save
    // leaves the next one free.
    it('goes once while the page saves it', async () => {
      const wrapper = mountListWithForm({
        initialDate: '2026-08-04',
        isDayOffSaving: false,
        'onUpdate:isDayOffSaving': isDayOffSaving =>
          wrapper.setProps({ isDayOffSaving })
      })
      const modal = wrapper.findComponent(DayOffModal)
      const confirmButton = modal.find('.button.is-primary')
      const submit = () => modal.find('form').trigger('submit')

      await openDayOffModal(wrapper)
      await submit()
      await wrapper.setProps({ isDayOffSaving: true })
      await submit()
      expect(wrapper.emitted('set-day-off')).toHaveLength(1)
      expect(confirmButton.classes()).toContain('is-loading')

      await modal.find('.button.is-link').trigger('click')
      await openDayOffModal(wrapper)
      expect(confirmButton.classes()).not.toContain('is-loading')
      await submit()
      expect(wrapper.emitted('set-day-off')).toHaveLength(2)
    })
  })

  // The page keeps the error of a refused confirm until a new confirm:
  // every form opened after a cancel showed it.
  describe('day-off error', () => {
    const error = 'Day off already exists for this period'

    // Bound with v-model, as the pages do. The day off covers 2026-08-05.
    const mountListWithError = dayOffError => {
      const wrapper = mountListWithForm({
        initialDate: '2026-08-04',
        daysOff: [
          { id: 'day-off-1', date: '2026-08-05', end_date: '2026-08-05' }
        ],
        dayOffError,
        'onUpdate:dayOffError': value =>
          wrapper.setProps({ dayOffError: value })
      })
      return wrapper
    }

    it('opens the day off form again without the error', async () => {
      const wrapper = mountListWithError(false)
      const modal = wrapper.findComponent(DayOffModal)

      await openDayOffModal(wrapper)
      await modal.find('form').trigger('submit')
      await wrapper.setProps({ dayOffError: error })
      expect(modal.find('.is-danger').text()).toBe(error)
      await modal.find('.button.is-link').trigger('click')
      expect(modal.props('active')).toBe(false)
      await openDayOffModal(wrapper)

      expect(modal.props('active')).toBe(true)
      expect(modal.find('.is-danger').exists()).toBe(false)
    })

    it('opens the delete confirmation without the error', async () => {
      const wrapper = mountListWithError(error)

      await wrapper
        .findComponent(DateField)
        .vm.$emit('update:model-value', moment('2026-08-05').toDate())
      await openDayOffModal(wrapper)

      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(true)
      expect(modal.find('p.is-danger').exists()).toBe(false)
    })
  })

  describe('task order', () => {
    const tasks = ['task-1', 'task-2', 'task-3'].map(id => ({
      id,
      project_id: 'production-1'
    }))
    const rowTaskIds = wrapper =>
      wrapper
        .findAllComponents({ name: 'TimeSliderCell' })
        .map(cell => cell.props('taskId'))

    it('puts the tasks with time spent first', () => {
      const wrapper = mountList({
        tasks,
        timeSpentMap: { 'task-3': { duration: 120 }, 'task-2': { duration: 0 } }
      })
      expect(rowTaskIds(wrapper)).toEqual(['task-3', 'task-1', 'task-2'])
    })

    it('keeps the order while the time is being logged', async () => {
      const timeSpentMap = {}
      const wrapper = mountList({ tasks, timeSpentMap })
      timeSpentMap['task-2'] = { duration: 60 }
      await wrapper.setProps({ timeSpentTotal: 1 })
      expect(rowTaskIds(wrapper)).toEqual(['task-1', 'task-2', 'task-3'])

      await wrapper.setProps({ timeSpentMap: { ...timeSpentMap } })
      expect(rowTaskIds(wrapper)).toEqual(['task-2', 'task-1', 'task-3'])
    })
  })

  describe('week total', () => {
    const timeSpents = [
      { date: '2026-08-03', duration: 120 },
      { date: '2026-08-04', duration: 180 },
      { date: '2026-08-05', duration: 60 }
    ]

    const mountWeekList = (
      props = {},
      loadPersonTimeSpentsByPeriod = vi.fn(() => timeSpents)
    ) => {
      const store = createListStore({ loadPersonTimeSpentsByPeriod })
      const wrapper = shallowMount(TimesheetList, {
        global: {
          mocks: {
            $t: (key, params) => (params ? `${key}:${params.hours}` : key)
          },
          plugins: [store],
          stubs: { RouterLink: true }
        },
        props: {
          initialDate: '2026-08-05',
          personId: 'person-1',
          timeSpentTotal: 2,
          ...props
        }
      })
      return { loadPersonTimeSpentsByPeriod, wrapper }
    }

    const weekTotal = wrapper => wrapper.find('.week-time-spent-total').text()
    const dayTotal = wrapper => wrapper.find('.time-spent-total')

    afterEach(() => vi.restoreAllMocks())

    // The day total of the page is the one of the day left until the day
    // shown is read, and the week total would count that day twice.
    it('keeps the totals in place while the day shown loads', async () => {
      const { wrapper } = mountWeekList({ isLoading: true })
      await flushPromises()

      expect(dayTotal(wrapper).text()).toBe('timesheets.day_total:2')
      expect(wrapper.find('.week-time-spent-total').exists()).toBe(false)

      await wrapper.setProps({ isLoading: false })

      expect(dayTotal(wrapper).text()).toBe('timesheets.day_total:2')
      expect(weekTotal(wrapper)).toBe('timesheets.week_total:7')

      // a new read of the day: the week total read last stays, faded
      await wrapper.setProps({ isLoading: true, timeSpentTotal: 4 })

      expect(weekTotal(wrapper)).toBe('timesheets.week_total:7')
      expect(wrapper.find('.week-time-spent-total .hours').classes()).toContain(
        'is-loading'
      )

      await wrapper.setProps({ isLoading: false })

      expect(weekTotal(wrapper)).toBe('timesheets.week_total:9')
      expect(
        wrapper.find('.week-time-spent-total .hours').classes()
      ).not.toContain('is-loading')

      await wrapper.setProps({ isError: true })

      expect(dayTotal(wrapper).exists()).toBe(false)
      expect(wrapper.find('.week-time-spent-total').exists()).toBe(false)
    })

    it('adds the live day total to the other days of the week', async () => {
      const { loadPersonTimeSpentsByPeriod, wrapper } = mountWeekList()
      await flushPromises()

      expect(loadPersonTimeSpentsByPeriod.mock.calls[0][1]).toEqual({
        personId: 'person-1',
        startDate: '2026-08-03',
        endDate: '2026-08-09'
      })
      expect(weekTotal(wrapper)).toBe('timesheets.week_total:7')

      await wrapper.setProps({ timeSpentTotal: 4 })
      expect(weekTotal(wrapper)).toBe('timesheets.week_total:9')
    })

    // The real messages, to read the noun after the rounded week hours
    it.each([60, 60.06])(
      'writes a week of %s minutes in the singular',
      async duration => {
        const wrapper = shallowMountWithI18n(TimesheetList, {
          global: {
            plugins: [
              createListStore({
                loadPersonTimeSpentsByPeriod: () => [
                  { date: '2026-08-03', duration }
                ]
              })
            ],
            stubs: { RouterLink: true }
          },
          props: {
            initialDate: '2026-08-05',
            personId: 'person-1',
            timeSpentTotal: 0
          }
        })
        await flushPromises()

        expect(weekTotal(wrapper)).toBe('Week: 1 hour')
      }
    )

    it('rounds the week total to two decimals', async () => {
      const { wrapper } = mountWeekList(
        { timeSpentTotal: 0 },
        vi.fn(() => [{ date: '2026-08-03', duration: 20 }])
      )
      await flushPromises()

      expect(weekTotal(wrapper)).toBe('timesheets.week_total:0.33')
    })

    // The person page keeps the same timesheet from a person to the next.
    it('keeps the week of the person shown when the read of the one left answers last', async () => {
      const reads = {}
      const loadPersonTimeSpentsByPeriod = vi.fn(
        (_, { personId }) =>
          new Promise(resolve => {
            reads[personId] = resolve
          })
      )
      const { wrapper } = mountWeekList({}, loadPersonTimeSpentsByPeriod)

      await wrapper.setProps({ personId: 'person-2' })
      reads['person-2']([{ date: '2026-08-04', duration: 60 }])
      await flushPromises()
      reads['person-1'](timeSpents)
      await flushPromises()

      expect(weekTotal(wrapper)).toBe('timesheets.week_total:3')
    })

    // The total of the week read before would stand for the week shown
    it('hides the week total when the read of the week fails', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('Server error')
      const loadPersonTimeSpentsByPeriod = vi.fn((_, { personId }) =>
        personId === 'person-1' ? timeSpents : Promise.reject(error)
      )
      const { wrapper } = mountWeekList({}, loadPersonTimeSpentsByPeriod)
      await flushPromises()
      expect(weekTotal(wrapper)).toBe('timesheets.week_total:7')

      await wrapper.setProps({ personId: 'person-2' })
      await flushPromises()

      expect(wrapper.find('.week-time-spent-total').exists()).toBe(false)
      expect(consoleError).toHaveBeenCalledWith(error)
    })

    it('keeps the week of the person shown when the read of the one left fails last', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('Server error')
      const reads = {}
      const loadPersonTimeSpentsByPeriod = vi.fn(
        (_, { personId }) =>
          new Promise((resolve, reject) => {
            reads[personId] = { reject, resolve }
          })
      )
      const { wrapper } = mountWeekList({}, loadPersonTimeSpentsByPeriod)

      await wrapper.setProps({ personId: 'person-2' })
      reads['person-2'].resolve([{ date: '2026-08-04', duration: 60 }])
      await flushPromises()
      reads['person-1'].reject(error)
      await flushPromises()

      expect(weekTotal(wrapper)).toBe('timesheets.week_total:3')
      expect(consoleError).toHaveBeenCalledWith(error)
    })
  })

  // Time can still be logged on a closure day
  describe('closure day', () => {
    const tasks = [{ id: 'task-1', project_id: 'production-1' }]
    const summer = {
      id: 'closure-1',
      date: '2026-08-03',
      end_date: '2026-08-14',
      description: 'Summer closure'
    }

    afterEach(() => {
      setClosures([])
    })

    const mountTranslatedList = props =>
      shallowMountWithI18n(TimesheetList, {
        global: {
          plugins: [createListStore()],
          stubs: { RouterLink: true }
        },
        props: { hideDayOff: false, tasks, timeSpentMap: {}, ...props }
      })
    const banner = wrapper => wrapper.find('.closure-banner')
    // Screen readers announce the text that comes into a live region already
    // on the page, not a region added with its text
    const status = wrapper => wrapper.find('[role="status"]')
    const goToNextDay = wrapper =>
      wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.classes('next-day'))
        .vm.$emit('click')

    // The first day of the closure in Tokyo is still the day before in UTC
    it('names the closure of the day in a status region', () => {
      setClosures([summer])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-03' })

      expect(status(wrapper).text()).toBe('Closure day: Summer closure')
      expect(banner(wrapper).exists()).toBe(true)
      expect(wrapper.findComponent(TimeSliderCell).exists()).toBe(true)
    })

    it('announces the closure of the next day', async () => {
      setClosures([summer])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-02' })
      const region = status(wrapper).element
      expect(status(wrapper).text()).toBe('')

      goToNextDay(wrapper)
      await nextTick()

      expect(status(wrapper).element).toBe(region)
      expect(status(wrapper).text()).toBe('Closure day: Summer closure')
    })

    // A public holiday in a longer closure keeps its own name
    it('names every closure of the day', () => {
      const holiday = {
        id: 'closure-2',
        date: '2026-08-10',
        end_date: '2026-08-10',
        description: 'Holiday'
      }
      setClosures([holiday, summer])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-10' })

      expect(wrapper.findAll('.closure-banner')).toHaveLength(1)
      expect(
        wrapper.findAll('.closure-banner .closure-name').map(name => name.text())
      ).toEqual(['Closure day: Summer closure', 'Closure day: Holiday'])
    })

    it('names once the closures of the day that read the same', () => {
      setClosures([
        { ...summer, description: null },
        { id: 'closure-2', date: '2026-08-10', end_date: '2026-08-10' },
        { ...summer, id: 'closure-3' },
        { id: 'closure-4', date: '2026-08-10', end_date: '2026-08-10', description: 'Summer closure' }
      ])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-10' })

      expect(
        wrapper.findAll('.closure-banner .closure-name').map(name => name.text())
      ).toEqual(['Closure day', 'Closure day: Summer closure'])
    })

    it('names a closure without a description', () => {
      setClosures([{ ...summer, description: null }])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-03' })

      expect(banner(wrapper).text()).toBe('Closure day')
    })

    it('shows no banner on a day without a closure', () => {
      setClosures([summer])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-17' })

      expect(banner(wrapper).exists()).toBe(false)
    })

    it('follows the day picked', async () => {
      setClosures([summer])
      const wrapper = mountTranslatedList({ initialDate: '2026-08-14' })
      expect(banner(wrapper).exists()).toBe(true)

      goToNextDay(wrapper)
      await nextTick()

      expect(banner(wrapper).exists()).toBe(false)
    })
  })

  // Phones get read-only cards from the global datatable--cards rule
  describe('cards on mobile', () => {
    const tasks = [{ id: 'task-1', project_id: 'production-1' }]
    const cell = (wrapper, name) =>
      wrapper.find(`.datatable-body tr.datatable-row > .${name}`)

    it('opts the table into the card layout', () => {
      const wrapper = mountList({ tasks, timeSpentMap: {} })
      expect(wrapper.find('table').classes()).toContain('datatable--cards')
      expect(cell(wrapper, 'name').classes()).toContain('card-head')
    })

    it('labels the production, task type and time spent lines', () => {
      const wrapper = mountList({ tasks, timeSpentMap: {} })
      expect(cell(wrapper, 'production').attributes('data-label')).toBe(
        'main.production'
      )
      expect(cell(wrapper, 'type').attributes('data-label')).toBe(
        'tasks.fields.task_type'
      )
      expect(cell(wrapper, 'time-spent').attributes('data-label')).toBe(
        'timesheets.time_spents'
      )
    })

  })
})
