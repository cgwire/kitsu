import { flushPromises, shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { createStore } from 'vuex'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

import EditBudgetEntryModal from '@/components/modals/EditBudgetEntryModal.vue'

const createBudgetStore = production =>
  createStore({
    getters: {
      activePeople: () => [],
      currentProduction: () => ({
        id: 'production-1',
        start_date: '2026-01-01',
        end_date: '2026-12-31',
        ...production
      }),
      personMap: () => new Map()
    }
  })

// The modal focuses its department field on opening.
const focusable = (name, emits) => ({
  name,
  emits,
  methods: { focus() {} },
  template: '<input />'
})

const mountModal = ({ budgetEntryToEdit = {}, production } = {}) =>
  shallowMount(EditBudgetEntryModal, {
    global: {
      plugins: [createBudgetStore(production)],
      renderStubDefaultSlot: true,
      stubs: {
        ComboboxDepartment: focusable('ComboboxDepartment', [
          'update:modelValue'
        ]),
        MonthField: false,
        TextField: focusable('TextField', ['enter', 'update:modelValue'])
      }
    },
    props: {
      active: true,
      budgetEntryToEdit,
      salaryScale: { d1: { artist: { junior: { salary: 300 } } } }
    }
  })

const pressEnterInDuration = wrapper =>
  wrapper.findAllComponents({ name: 'TextField' })[0].vm.$emit('enter')

describe('modals/EditBudgetEntryModal', () => {
  // The fields confirm on Enter, past the grayed confirm button.
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('does not confirm on Enter without a department', () => {
    const wrapper = mountModal()

    pressEnterInDuration(wrapper)

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('confirms on Enter once a department is picked', async () => {
    const wrapper = mountModal()

    await wrapper
      .findComponent({ name: 'ComboboxDepartment' })
      .vm.$emit('update:modelValue', 'd1')
    pressEnterInDuration(wrapper)

    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      department_id: 'd1',
      salary: 6000
    })
  })

  // Moment reads a Date in the time zone of the profile, a browser in the one of
  // the computer: the form holds the start month as a day, in neither.
  describe.each(['America/Los_Angeles', 'Europe/Paris', 'Asia/Tokyo'])(
    'months of an entry in %s',
    timezone => {
      const entry = {
        id: 'entry-1',
        department_id: 'd1',
        start_date: '2026-09-01',
        months_duration: 4
      }

      beforeEach(() => moment.tz.setDefault(timezone))
      afterEach(() => moment.tz.setDefault())

      const pickMonth = async (wrapper, name) => {
        const [, monthCombo] = wrapper.findAllComponents({
          name: 'ComboboxNumber'
        })
        const month = monthCombo
          .props('options')
          .find(({ label }) => label === name)
        await monthCombo.vm.$emit('update:modelValue', month.value)
        await flushPromises()
      }

      const mountNewEntry = async () => {
        const wrapper = mountModal({ production: { start_date: '2026-03-15' } })
        await wrapper
          .findComponent({ name: 'ComboboxDepartment' })
          .vm.$emit('update:modelValue', 'd1')
        await flushPromises()
        return wrapper
      }

      const typeDuration = (wrapper, months) =>
        wrapper
          .findAllComponents({ name: 'TextField' })[0]
          .vm.$emit('update:modelValue', months)

      const save = wrapper => {
        pressEnterInDuration(wrapper)
        return wrapper.emitted('confirm')[0][0]
      }

      const summary = wrapper =>
        wrapper.findAll('.salary-value').map(value => value.text())

      it('saves an entry left as it is with the same months', async () => {
        const wrapper = mountModal({ budgetEntryToEdit: entry })
        await flushPromises()

        expect(summary(wrapper)).toEqual(['2026-09', '2026-12', '6000', '24000'])
        expect(save(wrapper)).toMatchObject({
          months_duration: 4,
          start_date: '2026-09-01',
          total_salary: 24000
        })
      })

      it('counts in full the month an entry starts at the end of', async () => {
        const wrapper = mountModal({
          budgetEntryToEdit: {
            ...entry,
            start_date: '2026-08-31',
            months_duration: 5
          }
        })
        await flushPromises()

        expect(summary(wrapper)).toEqual(['2026-08', '2026-12', '6000', '30000'])
        expect(save(wrapper)).toMatchObject({
          months_duration: 5,
          start_date: '2026-08-31'
        })
      })

      it('ends an entry of one month on its start month', async () => {
        const wrapper = mountModal({
          budgetEntryToEdit: { ...entry, months_duration: 1 }
        })
        await flushPromises()

        expect(summary(wrapper)).toEqual(['2026-09', '2026-09', '6000', '6000'])
      })

      it('stops an entry moved later at the end of the production', async () => {
        const wrapper = mountModal({ budgetEntryToEdit: entry })
        await flushPromises()

        await pickMonth(wrapper, 'November')

        expect(summary(wrapper)).toEqual(['2026-11', '2026-12', '6000', '12000'])
        expect(save(wrapper)).toMatchObject({
          months_duration: 2,
          start_date: '2026-11-01'
        })
      })

      it('offers the months of the production', async () => {
        const wrapper = mountModal()
        await flushPromises()

        const [years, months] = wrapper
          .findAllComponents({ name: 'ComboboxNumber' })
          .map(combo => combo.props('options').map(({ value }) => value))
        expect(years).toEqual([2026])
        expect(months).toHaveLength(12)
      })

      it('starts a new entry on the first month of the production', async () => {
        const wrapper = await mountNewEntry()

        expect(summary(wrapper)).toEqual(['2026-03', '2026-03', '6000', '6000'])
        expect(save(wrapper).start_date).toBe('2026-03-01')
      })

      it('stops a new entry at the end of the production', async () => {
        const wrapper = await mountNewEntry()

        await typeDuration(wrapper, '20')

        expect(summary(wrapper)).toEqual([
          '2026-03',
          '2026-12',
          '6000',
          '60000'
        ])
        expect(save(wrapper).months_duration).toBe(10)
      })

      it('keeps every month in a production without an end', async () => {
        vi.setSystemTime(new Date(2026, 9, 15, 12))
        const wrapper = mountModal({
          budgetEntryToEdit: { ...entry, months_duration: 12 },
          production: { end_date: null }
        })
        await flushPromises()

        expect(summary(wrapper)).toEqual([
          '2026-09',
          '2027-08',
          '6000',
          '72000'
        ])
        expect(save(wrapper).months_duration).toBe(12)
      })

      it('ends on its start month while its duration is empty', async () => {
        const wrapper = await mountNewEntry()

        await typeDuration(wrapper, '')

        expect(summary(wrapper)).toEqual(['2026-03', '2026-03', '6000', '0'])
      })

      it('keeps a month to an entry after the end of the production', async () => {
        const wrapper = mountModal({
          budgetEntryToEdit: { ...entry, start_date: '2027-02-01' }
        })
        await flushPromises()

        expect(summary(wrapper)).toEqual(['2027-02', '2027-02', '6000', '6000'])
      })
    }
  )
})
