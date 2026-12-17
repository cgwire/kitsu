import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

import { setClosures } from '@/lib/time'

import BaseModal from '@/components/modals/BaseModal.vue'
import EditClosureModal from '@/components/modals/EditClosureModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import DateField from '@/components/widgets/DateField.vue'
import TextField from '@/components/widgets/TextField.vue'

// The count of working days shows its count next to its key
const $t = (key, params) =>
  params?.count === undefined ? key : `${key}:${params.count}`

const mountModal = props =>
  mount(EditClosureModal, {
    props: { active: true, ...props },
    global: {
      mocks: { $t },
      stubs: { DateField: true, TextField: true }
    }
  })

const fieldDates = wrapper =>
  wrapper.findAllComponents(DateField).map(field => field.props('modelValue'))

// A utc date field emits the picked day at UTC midnight
const utcDay = day => new Date(`${day}T00:00:00.000Z`)

const pickDate = (wrapper, fieldIndex, day) =>
  wrapper
    .findAllComponents(DateField)
    .at(fieldIndex)
    .vm.$emit('update:model-value', utcDay(day))

const submit = async wrapper => {
  await wrapper.find('form').trigger('submit')
  return wrapper.emitted('confirm')
}

// From Monday 3 to Friday 21 August 2026
const summer = {
  id: 'closure-2',
  date: '2026-08-03',
  end_date: '2026-08-21',
  description: 'Summer closure'
}

describe('EditClosureModal', () => {
  // 00:30 local: east of UTC, the UTC day is still the day before
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 6, 0, 30))
  })

  afterEach(() => {
    vi.useRealTimers()
    setClosures([])
  })

  it('opens a new closure on the day of the user', async () => {
    const wrapper = mountModal({ closureToEdit: {} })
    const today = utcDay('2026-10-06')

    expect(fieldDates(wrapper)).toEqual([today, today])
    expect(await submit(wrapper)).toEqual([
      [{ date: today, end_date: today, description: null }]
    ])
  })

  it('keeps the dates and the description of the closure to edit', async () => {
    const wrapper = mountModal({ closureToEdit: summer })

    expect(fieldDates(wrapper)).toEqual([
      utcDay('2026-08-03'),
      utcDay('2026-08-21')
    ])
    expect(wrapper.findComponent(TextField).props('modelValue')).toBe(
      'Summer closure'
    )
    expect(await submit(wrapper)).toEqual([
      [
        {
          date: utcDay('2026-08-03'),
          end_date: utcDay('2026-08-21'),
          description: 'Summer closure'
        }
      ]
    ])
  })

  // Zou refuses a closure that ends before it starts
  it('moves the end to a start picked after it', async () => {
    const wrapper = mountModal({ closureToEdit: summer })

    await pickDate(wrapper, 0, '2026-08-24')

    expect(fieldDates(wrapper)).toEqual([
      utcDay('2026-08-24'),
      utcDay('2026-08-24')
    ])
  })

  it('moves the start to an end picked before it', async () => {
    const wrapper = mountModal({ closureToEdit: summer })

    await pickDate(wrapper, 1, '2026-07-31')

    expect(fieldDates(wrapper)).toEqual([
      utcDay('2026-07-31'),
      utcDay('2026-07-31')
    ])
  })

  // An edit must not count its own days out
  it('counts the working days of the studio week, closures included', async () => {
    setClosures([summer])
    const wrapper = mountModal({ closureToEdit: summer })
    const count = () => wrapper.find('.closure-count').text()

    expect(count()).toBe('closures.nb_working_days:15')

    await pickDate(wrapper, 1, '2026-08-09')
    expect(count()).toBe('closures.nb_working_days:5')
  })

  // The closure form may cover a closed day or a weekend
  it('leaves every day pickable', () => {
    const wrapper = mountModal({ closureToEdit: summer })

    wrapper.findAllComponents(DateField).forEach(field => {
      expect(field.props('weekDaysDisabled')).toBe(false)
      expect(field.props('canDelete')).toBe(false)
      expect(field.props('utc')).toBe(true)
    })
  })

  it.each([
    ['a new closure', {}, 'closures.add', 'closures.add'],
    [
      'a closure to edit',
      summer,
      'closures.edit_title',
      'main.save_changes'
    ]
  ])('names the form of %s', (_, closureToEdit, title, confirmLabel) => {
    const wrapper = mountModal({ closureToEdit })

    expect(wrapper.findComponent(BaseModal).props('title')).toBe(title)
    expect(wrapper.findComponent(ModalFooter).props('confirmLabel')).toBe(
      confirmLabel
    )
  })

  it('shows the error of the last save', () => {
    const wrapper = mountModal({ closureToEdit: summer, isError: true })
    const footer = wrapper.findComponent(ModalFooter)

    expect(footer.props('isError')).toBe(true)
    expect(footer.props('errorText')).toBe('closures.edit_error')
  })

  it('confirms from the footer button too', async () => {
    const wrapper = mountModal({ closureToEdit: summer })

    await wrapper.findComponent(ModalFooter).vm.$emit('confirm')

    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  // The form has no submit button and several text inputs: the browser
  // sends nothing on Enter
  it('confirms on Enter in the description', async () => {
    const wrapper = mountModal({ closureToEdit: summer })

    await wrapper.findComponent(TextField).vm.$emit('enter', 'Summer closure')

    expect(wrapper.emitted('confirm')).toEqual([
      [
        {
          date: utcDay('2026-08-03'),
          end_date: utcDay('2026-08-21'),
          description: 'Summer closure'
        }
      ]
    ])
  })

  it('sends nothing while a save runs', async () => {
    const wrapper = mountModal({ closureToEdit: summer, isLoading: true })

    await wrapper.findComponent(TextField).vm.$emit('enter', 'Summer closure')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  // Zou refuses a closure of more than 366 days
  it('sends no closure of more than 366 days', async () => {
    const wrapper = mountModal({ closureToEdit: {} })
    const footer = wrapper.findComponent(ModalFooter)

    await pickDate(wrapper, 0, '2028-01-01')
    await pickDate(wrapper, 1, '2028-12-31')
    expect(footer.props('isDisabled')).toBe(false)
    expect(footer.props('isError')).toBe(false)

    await pickDate(wrapper, 1, '2029-01-01')
    expect(footer.props('isDisabled')).toBe(true)
    expect(footer.props('isError')).toBe(true)
    expect(footer.props('errorText')).toBe('closures.too_long:366')
    expect(wrapper.find('.closure-count').exists()).toBe(false)

    await wrapper.findComponent(TextField).vm.$emit('enter', '')
    expect(await submit(wrapper)).toBeUndefined()
  })

  // The cap says why the button is disabled: the failed save came before
  it('names the cap over the error of the last save', async () => {
    const wrapper = mountModal({ closureToEdit: summer, isError: true })
    const footer = wrapper.findComponent(ModalFooter)

    await pickDate(wrapper, 1, '2027-08-04')

    expect(footer.props('errorText')).toBe('closures.too_long:366')
    expect(footer.props('isDisabled')).toBe(true)
  })

  // a day picked in the header of the main schedule
  it('opens a new closure on the day it is given', async () => {
    const wrapper = mountModal({ closureToEdit: { date: '2026-08-04' } })
    const day = utcDay('2026-08-04')

    expect(fieldDates(wrapper)).toEqual([day, day])
    expect(wrapper.find('.delete-closure').exists()).toBe(false)
    expect(await submit(wrapper)).toEqual([
      [{ date: day, end_date: day, description: null }]
    ])
  })

  it('says what a closure implies when it adds one', () => {
    const wrapper = mountModal({ closureToEdit: {} })
    expect(wrapper.find('.explanation').text()).toBe('closures.explanation')
  })

  it('leaves the explanation out of an edit', () => {
    const wrapper = mountModal({ closureToEdit: summer })
    expect(wrapper.find('.explanation').exists()).toBe(false)
  })

  // only the main schedule deletes from the form: the Closures page asks
  // for a confirmation from its list
  it('offers to delete the closure it edits when deletable', async () => {
    const wrapper = mountModal({ closureToEdit: summer, deletable: true })

    await wrapper.find('.delete-closure').trigger('click')

    expect(wrapper.emitted('delete')).toEqual([[summer]])
    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('offers no deletion of a new closure', () => {
    const wrapper = mountModal({ closureToEdit: {}, deletable: true })
    expect(wrapper.find('.delete-closure').exists()).toBe(false)
  })

  it('offers no deletion unless deletable', () => {
    const wrapper = mountModal({ closureToEdit: summer })
    expect(wrapper.find('.delete-closure').exists()).toBe(false)
  })

  it('deletes nothing while a request runs', async () => {
    const wrapper = mountModal({
      closureToEdit: summer,
      deletable: true,
      isLoading: true
    })

    await wrapper.find('.delete-closure').trigger('click')

    expect(wrapper.emitted('delete')).toBeUndefined()
  })

  it('shows the error of a failed deletion', () => {
    const wrapper = mountModal({ closureToEdit: summer, isDeleteError: true })
    const footer = wrapper.findComponent(ModalFooter)

    expect(footer.props('isError')).toBe(true)
    expect(footer.props('errorText')).toBe('closures.delete_error')
  })

  // the deletion failed: the length of the range does not matter to it
  it('names a failed deletion over a range too long', async () => {
    const wrapper = mountModal({ closureToEdit: summer, isDeleteError: true })
    const footer = wrapper.findComponent(ModalFooter)

    await pickDate(wrapper, 1, '2029-01-01')

    expect(footer.props('errorText')).toBe('closures.delete_error')
  })

  it('resets the form each time it opens', async () => {
    const wrapper = mountModal({ closureToEdit: summer })

    await pickDate(wrapper, 0, '2026-08-10')
    await wrapper.findComponent(TextField).vm.$emit('update:model-value', 'Trip')
    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })

    expect(fieldDates(wrapper)).toEqual([
      utcDay('2026-08-03'),
      utcDay('2026-08-21')
    ])
    expect(wrapper.findComponent(TextField).props('modelValue')).toBe(
      'Summer closure'
    )
  })
})
