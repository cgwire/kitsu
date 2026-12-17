import { shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import DateField from '@/components/widgets/DateField.vue'
import PeriodStepper from '@/components/widgets/PeriodStepper.vue'

// The period of a page: a month, or a year, from the first year of the page
// up to now (November 2026 here).
describe('PeriodStepper', () => {
  let wrapper

  const mountStepper = props => {
    wrapper = shallowMount(PeriodStepper, {
      props: { firstYear: 2024, id: 'period', label: 'Month', ...props }
    })
    return wrapper
  }
  const fieldOf = () => wrapper.findComponent(DateField)
  const previousOf = () => wrapper.findComponent('.previous-period')
  const nextOf = () => wrapper.findComponent('.next-period')
  const changes = () => wrapper.emitted('change')

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 3, 12))
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
  })

  test('labels its field', () => {
    mountStepper({ picker: 'month', year: 2026, month: 10 })

    expect(wrapper.find('label').text()).toBe('Month')
    expect(wrapper.find('label').attributes('for')).toBe('period')
    expect(fieldOf().props('id')).toBe('period')
  })

  describe('month', () => {
    test('shows the month in its picker', () => {
      mountStepper({ picker: 'month', year: 2026, month: 10 })

      expect(fieldOf().props()).toMatchObject({
        maxDate: new Date(2026, 10, 3, 12),
        minDate: new Date(2024, 0, 1),
        modelValue: { month: 9, year: 2026 },
        picker: 'month'
      })
      expect(previousOf().attributes('title')).toBe('schedule.previous_month')
      expect(nextOf().attributes('title')).toBe('schedule.next_month')
    })

    test.each([
      ['previous', previousOf, { year: 2026, month: 9 }],
      ['next', nextOf, { year: 2026, month: 11 }]
    ])('steps to the %s month', (_, buttonOf, period) => {
      mountStepper({ picker: 'month', year: 2026, month: 10 })

      buttonOf().vm.$emit('click')

      expect(changes()).toEqual([[period]])
    })

    test.each([
      ['previous', previousOf, 2026, 1, { year: 2025, month: 12 }],
      ['next', nextOf, 2025, 12, { year: 2026, month: 1 }]
    ])(
      'steps to the %s month across a year',
      (_, buttonOf, year, month, period) => {
        mountStepper({ picker: 'month', year, month })

        buttonOf().vm.$emit('click')

        expect(changes()).toEqual([[period]])
      }
    )

    test('sends the month picked', () => {
      mountStepper({ picker: 'month', year: 2026, month: 10 })

      fieldOf().vm.$emit('update:model-value', { month: 2, year: 2025 })

      expect(changes()).toEqual([[{ year: 2025, month: 3 }]])
    })

    test.each([
      ['the first month of the first year', 2024, 1, true, false],
      ['the current month', 2026, 11, false, true],
      ['a month of the current year', 2026, 10, false, false],
      ['a month of the first year', 2024, 5, false, false],
      ['the second month of the first year', 2024, 2, false, false],
      ['the last month of a year', 2025, 12, false, false],
      // a URL can still name a period out of the bounds
      ['a month before the first year', 2023, 6, true, false],
      ['a month after the current one', 2026, 12, false, true],
      ['a month of a later year', 2027, 3, false, true]
    ])('steps from %s', (_, year, month, previousDisabled, nextDisabled) => {
      mountStepper({ picker: 'month', year, month })

      expect(previousOf().props('disabled')).toBe(previousDisabled)
      expect(nextOf().props('disabled')).toBe(nextDisabled)
    })
  })

  describe('year', () => {
    test('shows the year in its picker', () => {
      mountStepper({ picker: 'year', year: 2025, month: 10 })

      expect(fieldOf().props()).toMatchObject({
        modelValue: 2025,
        picker: 'year'
      })
      expect(fieldOf().classes()).toContain('year')
      expect(previousOf().attributes('title')).toBe('schedule.previous_year')
      expect(nextOf().attributes('title')).toBe('schedule.next_year')
    })

    test.each([
      ['previous', previousOf, { year: 2024, month: 10 }],
      ['next', nextOf, { year: 2026, month: 10 }]
    ])('steps to the %s year', (_, buttonOf, period) => {
      mountStepper({ picker: 'year', year: 2025, month: 10 })

      buttonOf().vm.$emit('click')

      expect(changes()).toEqual([[period]])
    })

    test('sends the year picked', () => {
      mountStepper({ picker: 'year', year: 2026, month: 10 })

      fieldOf().vm.$emit('update:model-value', 2024)

      expect(changes()).toEqual([[{ year: 2024, month: 10 }]])
    })

    test.each([
      ['the first year', 2024, true, false],
      ['the current year', 2026, false, true],
      ['a year between the bounds', 2025, false, false],
      ['a year before the first one', 2023, true, false],
      ['a year after the current one', 2027, false, true]
    ])('steps from %s', (_, year, previousDisabled, nextDisabled) => {
      mountStepper({ picker: 'year', year, month: 10 })

      expect(previousOf().props('disabled')).toBe(previousDisabled)
      expect(nextOf().props('disabled')).toBe(nextDisabled)
    })
  })
})
