import { mount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

import i18n, { loadLocaleMessages } from '@/lib/i18n'
// Its fa locale prints Latin digits, as in the app
import '@/lib/lang'

import DayOffList from '@/components/lists/DayOffList.vue'
import DayOffModal from '@/components/modals/DayOffModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import DateField from '@/components/widgets/DateField.vue'

import { mountWithI18n } from '../../fixtures/i18n'

const createListStore = (dateFormat = 'YYYY-MM-DD') =>
  createStore({ getters: { dateFormat: () => dateFormat } })

const mountList = props =>
  mount(DayOffList, {
    props,
    global: {
      plugins: [createListStore()],
      stubs: { DayOffModal: true, DeleteModal: true }
    }
  })

// The real i18n, to write the period in another language
const mountTranslatedList = props =>
  mountWithI18n(DayOffList, {
    props,
    global: {
      plugins: [createListStore()],
      stubs: { DayOffModal: true, DeleteModal: true }
    }
  })

// The real form, its fields stubbed
const mountListWithForm = props =>
  mount(DayOffList, {
    props,
    global: {
      plugins: [createListStore()],
      stubs: { DateField: true, DeleteModal: true, TextField: true }
    }
  })

const clickAdd = wrapper => wrapper.find('.header button').trigger('click')

const fieldDates = wrapper =>
  wrapper.findAllComponents(DateField).map(field => field.props('modelValue'))

describe('DayOffList', () => {
  it('says there is no day off when the list loaded empty', () => {
    const wrapper = mountList({ daysOff: [] })

    expect(wrapper.text()).toContain('days_off.no_days_off')
    expect(wrapper.find('.header .day-off-total').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('main.loading_error')
  })

  it('shows the loading error instead of an empty list', () => {
    const wrapper = mountList({ daysOff: [], isError: true })

    expect(wrapper.text()).toContain('main.loading_error')
    expect(wrapper.text()).not.toContain('days_off.no_days_off')
    expect(wrapper.find('.header .day-off-total').exists()).toBe(false)
  })

  it('opens the edit form on the day off of the row', async () => {
    const wrapper = mountList({
      daysOff: [{ id: 'day-off-1', date: '2026-08-03', end_date: '2026-08-05' }]
    })

    await wrapper.find('.actions button').trigger('click')

    expect(
      wrapper.findComponent(DayOffModal).props('dayOffToEdit')
    ).toMatchObject({
      id: 'day-off-1',
      date: new Date('2026-08-03T00:00:00.000Z'),
      end_date: new Date('2026-08-05T00:00:00.000Z')
    })
  })

  // A row hands the same day off on each edit: the dates picked before a
  // cancel must not come back, since a confirm would save them
  it('reopens the edit form on the stored dates after a cancel', async () => {
    const wrapper = mountListWithForm({
      daysOff: [{ id: 'day-off-1', date: '2026-08-03', end_date: '2026-08-05' }]
    })
    const modal = wrapper.findComponent(DayOffModal)
    const editButton = wrapper.find('.actions button')

    await editButton.trigger('click')
    await modal
      .findComponent(DateField)
      .vm.$emit('update:model-value', new Date('2026-08-10T00:00:00.000Z'))
    await modal.find('.button.is-link').trigger('click')
    expect(modal.props('active')).toBe(false)
    await editButton.trigger('click')
    await modal.find('form').trigger('submit')

    expect(wrapper.emitted('set-day-off')).toHaveLength(1)
    expect(wrapper.emitted('set-day-off')[0][0]).toMatchObject({
      id: 'day-off-1',
      date: new Date('2026-08-03T00:00:00.000Z'),
      end_date: new Date('2026-08-05T00:00:00.000Z')
    })
  })

  // Bound with v-model, as the page does. A form canceled during its save
  // leaves the next one free.
  it('sends a form once while the page saves it', async () => {
    const wrapper = mountListWithForm({
      daysOff: [],
      isDayOffSaving: false,
      'onUpdate:isDayOffSaving': isDayOffSaving =>
        wrapper.setProps({ isDayOffSaving })
    })
    const modal = wrapper.findComponent(DayOffModal)
    const confirmButton = modal.find('.button.is-primary')
    const submit = () => modal.find('form').trigger('submit')

    await clickAdd(wrapper)
    await submit()
    await wrapper.setProps({ isDayOffSaving: true })
    await submit()
    expect(wrapper.emitted('set-day-off')).toHaveLength(1)
    expect(confirmButton.classes()).toContain('is-loading')

    await modal.find('.button.is-link').trigger('click')
    await clickAdd(wrapper)
    expect(confirmButton.classes()).not.toContain('is-loading')
    await submit()
    expect(wrapper.emitted('set-day-off')).toHaveLength(2)
  })

  // The page keeps the error of a refused confirm until a new confirm:
  // every form opened after a cancel showed it.
  describe('day-off error', () => {
    const error = 'Day off already exists for this period'

    // Bound with v-model, as the page does
    const mountListWithError = () => {
      const wrapper = mountListWithForm({
        daysOff: [
          { id: 'day-off-1', date: '2026-08-03', end_date: '2026-08-05' }
        ],
        dayOffError: false,
        'onUpdate:dayOffError': dayOffError => wrapper.setProps({ dayOffError })
      })
      return wrapper
    }

    const refuseAdd = async wrapper => {
      const modal = wrapper.findComponent(DayOffModal)
      await clickAdd(wrapper)
      await modal.find('form').trigger('submit')
      await wrapper.setProps({ dayOffError: error })
      expect(modal.find('.is-danger').text()).toBe(error)
      await modal.find('.button.is-link').trigger('click')
      expect(modal.props('active')).toBe(false)
    }

    it('opens the add form again without the error', async () => {
      const wrapper = mountListWithError()
      const modal = wrapper.findComponent(DayOffModal)

      await refuseAdd(wrapper)
      await clickAdd(wrapper)

      expect(modal.props('active')).toBe(true)
      expect(modal.find('.is-danger').exists()).toBe(false)
    })

    it('opens the edit form without the error', async () => {
      const wrapper = mountListWithError()
      const modal = wrapper.findComponent(DayOffModal)

      await refuseAdd(wrapper)
      await wrapper.find('.actions button').trigger('click')

      expect(modal.props('active')).toBe(true)
      expect(modal.find('.is-danger').exists()).toBe(false)
    })

    it('opens the delete confirmation without the error', async () => {
      const wrapper = mountListWithError()

      await refuseAdd(wrapper)
      await wrapper.findAll('.actions button')[1].trigger('click')

      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(true)
      expect(modal.props('isError')).toBe(false)
    })
  })

  // The rows hold their days at UTC midnight for the utc date fields of the
  // form: west of UTC, that instant still falls on the day before.
  describe('delete confirmation', () => {
    afterEach(() => moment.tz.setDefault())

    it.each(['America/New_York', 'Asia/Tokyo'])(
      'names the stored days in %s',
      async timezone => {
        moment.tz.setDefault(timezone)
        const wrapper = mount(DayOffList, {
          props: {
            daysOff: [
              { id: 'day-off-1', date: '2026-10-12', end_date: '2026-10-13' }
            ]
          },
          global: {
            mocks: {
              $t: (key, params = {}) =>
                [key, ...Object.values(params)].join(' ')
            },
            plugins: [createListStore()],
            stubs: { DayOffModal: true, DeleteModal: true }
          }
        })

        await wrapper.findAll('.actions button')[1].trigger('click')

        const modal = wrapper.findComponent(DeleteModal)
        expect(modal.props('active')).toBe(true)
        expect(modal.props('text')).toBe(
          'days_off.confirm_unset_day_offs 2026-10-12 2026-10-13'
        )
      }
    )

    it('names the days in the date format of the user', async () => {
      const wrapper = mount(DayOffList, {
        props: {
          daysOff: [
            { id: 'day-off-1', date: '2026-10-12', end_date: '2026-10-13' }
          ]
        },
        global: {
          mocks: {
            $t: (key, params = {}) => [key, ...Object.values(params)].join(' ')
          },
          plugins: [createListStore('DD/MM/YYYY')],
          stubs: { DayOffModal: true, DeleteModal: true }
        }
      })

      await wrapper.findAll('.actions button')[1].trigger('click')

      expect(wrapper.findComponent(DeleteModal).props('text')).toBe(
        'days_off.confirm_unset_day_offs 12/10/2026 13/10/2026'
      )
    })
  })

  // The form has utc date fields: they hold a day at UTC midnight. Kitsu
  // makes the time zone of the user profile the moment default one: at
  // 00:30 in Tokyo, the UTC day is still the day before.
  describe('add button', () => {
    const today = new Date('2026-10-06T00:00:00.000Z')

    beforeEach(() => {
      moment.tz.setDefault('Asia/Tokyo')
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-10-06T00:30:00+09:00'))
    })

    afterEach(() => {
      vi.useRealTimers()
      moment.tz.setDefault()
    })

    it('opens the add form on the local day', async () => {
      const wrapper = mountList({ daysOff: [] })

      await clickAdd(wrapper)

      const modal = wrapper.findComponent(DayOffModal)
      expect(modal.props('active')).toBe(true)
      expect(modal.props('dayOffToEdit')).toStrictEqual({ date: today })
    })

    it('sends the day off fields only', async () => {
      const wrapper = mountListWithForm({ daysOff: [] })

      await clickAdd(wrapper)
      await wrapper.findComponent(DayOffModal).find('form').trigger('submit')

      expect(wrapper.emitted('set-day-off')).toStrictEqual([
        [{ date: today, end_date: today, description: null }]
      ])
    })

    it('resets the add form on each opening', async () => {
      const wrapper = mountListWithForm({ daysOff: [] })
      const modal = wrapper.findComponent(DayOffModal)

      await clickAdd(wrapper)
      await modal
        .findComponent(DateField)
        .vm.$emit('update:model-value', new Date('2026-10-08T00:00:00.000Z'))
      await modal.find('.button.is-link').trigger('click')
      expect(modal.props('active')).toBe(false)
      await clickAdd(wrapper)

      expect(fieldDates(modal)).toEqual([today, today])
    })

    // Shift+Tab reaches the add button behind the open edit form: its new
    // day off replaces the edited one, or a confirm would add a day off on
    // the period of the edited one, which Zou refuses.
    it('turns an open edit form into the new day off', async () => {
      const wrapper = mountListWithForm({
        daysOff: [
          {
            id: 'day-off-1',
            date: '2026-08-03',
            end_date: '2026-08-05',
            description: 'Trip'
          }
        ]
      })
      const modal = wrapper.findComponent(DayOffModal)

      await wrapper.find('.actions button').trigger('click')
      await clickAdd(wrapper)
      await modal.find('form').trigger('submit')

      expect(fieldDates(modal)).toEqual([today, today])
      expect(wrapper.emitted('set-day-off')).toStrictEqual([
        [{ date: today, end_date: today, description: null }]
      ])
    })
  })

  describe('groups', () => {
    const daysOff = [
      { id: 'past-old', date: '2026-07-06', end_date: '2026-07-06' },
      { id: 'next', date: '2026-10-12', end_date: '2026-10-16' },
      { id: 'past-recent', date: '2026-09-28', end_date: '2026-10-02' },
      { id: 'later', date: '2026-12-21', end_date: '2026-12-25' },
      { id: 'current', date: '2026-10-05', end_date: '2026-10-07' }
    ]

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 9, 6, 12))
    })

    afterEach(() => vi.useRealTimers())

    const cardIds = (wrapper, group) =>
      wrapper
        .findAll(`.day-off-group--${group} .day-off-card`)
        .map(card => card.attributes('data-id'))

    it('lists the upcoming days off first, the nearest on top', () => {
      const wrapper = mountList({ daysOff })
      expect(cardIds(wrapper, 'upcoming')).toEqual(['current', 'next', 'later'])
      expect(cardIds(wrapper, 'past')).toEqual(['past-recent', 'past-old'])
    })

    // Persian reads right to left: its arrow points left, from the first day
    // to the last.
    it('points the arrow of a period the way the language reads', async () => {
      await loadLocaleMessages('fa')
      i18n.global.locale.value = 'fa'
      moment.locale('fa')
      try {
        const period = mountTranslatedList({
          daysOff: [{ id: 'next', date: '2026-10-12', end_date: '2026-10-16' }]
        }).find('.day-off-period')
        expect(period.text()).toBe('دوشنبه 12 اکتبر ← جمعه 16 اکتبر 5 روز')
      } finally {
        i18n.global.locale.value = 'en'
        moment.locale('en')
      }
    })

    // A Persian date of another year starts with its number: read left to
    // right, the line would set that number apart from its month.
    it('lets the period take the direction of its words', () => {
      expect(
        mountList({ daysOff }).find('.day-off-period').attributes('dir')
      ).toBe('auto')
    })

    it('counts the working days of each day off', () => {
      expect(
        mount(DayOffList, {
          props: {
            daysOff: [{ id: 'next', date: '2026-10-09', end_date: '2026-10-13' }]
          },
          global: {
            mocks: { $t: (key, params) => `${key}:${params?.count}` },
            plugins: [createListStore()],
            stubs: { DayOffModal: true, DeleteModal: true }
          }
        })
          .find('.day-off-period .day-off-count')
          .text()
      ).toBe('days_off.nb_days:3')
    })
  })
})
