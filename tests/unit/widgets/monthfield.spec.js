import { flushPromises } from '@vue/test-utils'

import MonthField from '@/components/widgets/MonthField.vue'

import { mountWithI18n } from '../fixtures/i18n'

describe('widgets/MonthField', () => {
  const mountField = async (modelValue, bounds) => {
    const wrapper = mountWithI18n(MonthField, {
      props: {
        maxDate: '2028-02-10',
        minDate: '2026-09-15',
        modelValue,
        ...bounds
      }
    })
    await flushPromises()
    return wrapper
  }

  const labels = select => select.findAll('option').map(option => option.text())

  const pick = (wrapper, label) =>
    wrapper
      .findAll('option')
      .find(option => option.text() === label)
      .setValue()

  const shown = wrapper =>
    wrapper.findAll('option:checked').map(option => option.text())

  it('shows the month of a day', async () => {
    const wrapper = await mountField('2026-11-01')
    expect(shown(wrapper)).toEqual(['2026', 'November'])

    await wrapper.setProps({ modelValue: '2026-10-31' })

    expect(shown(wrapper)).toEqual(['2026', 'October'])
  })

  it.each([
    ['2026-11-01', ['September', 'October', 'November', 'December']],
    ['2028-01-01', ['January', 'February']]
  ])('offers the months between its two dates around %s', async (day, months) => {
    const wrapper = await mountField(day)
    const [years, monthsOfYear] = wrapper.findAll('select')

    expect(labels(years)).toEqual(['2026', '2027', '2028'])
    expect(labels(monthsOfYear)).toEqual(months)
  })

  // A budget entry can start before its production.
  it.each([
    ['2026-08-31', ['2026', 'August']],
    ['2025-12-31', ['2025', 'December']],
    ['2028-03-01', ['2028', 'March']]
  ])('still shows the month of %s, out of its two dates', async (day, month) => {
    const wrapper = await mountField(day)
    expect(shown(wrapper)).toEqual(month)

    await pick(wrapper, '2027')
    await flushPromises()

    expect(wrapper.emitted('update:model-value').at(-1)).toEqual(['2027-01-01'])
    await wrapper.setProps({ modelValue: '2027-01-01' })
    expect(labels(wrapper.find('select'))).toEqual(['2026', '2027', '2028'])
  })

  it('goes from a month out of its two dates to the first one between them', async () => {
    const wrapper = await mountField('2025-10-01')
    const [years, months] = wrapper.findAll('select')
    expect(labels(years)).toEqual(['2025', '2026', '2027', '2028'])
    expect(labels(months)).toEqual(['October'])

    await pick(wrapper, '2026')
    await flushPromises()

    expect(wrapper.emitted('update:model-value').at(-1)).toEqual(['2026-09-01'])
  })

  // A production without an end date stops today, even before its start.
  it.each([
    [null, ['March']],
    ['2027-03-01', ['March']],
    ['2027-02-28', ['February', 'March']]
  ])('offers its first month when it ends before it starts, from %s', async (day, offered) => {
    const wrapper = await mountField(day, {
      maxDate: '2026-10-15',
      minDate: '2027-03-01'
    })
    const [years, months] = wrapper.findAll('select')

    expect(labels(years)).toEqual(['2027'])
    expect(labels(months)).toEqual(offered)
  })

  it('gives the first day of the picked month', async () => {
    const wrapper = await mountField('2026-11-01')

    await pick(wrapper, 'December')

    expect(wrapper.emitted('update:model-value')).toEqual([['2026-12-01']])
  })

  it.each([
    ['2027-05-01', ['2026', 'September'], '2026-09-01'],
    ['2027-01-01', ['2028', 'January'], '2028-01-01']
  ])('goes from %s to the first month offered in %s', async (day, picked, given) => {
    const wrapper = await mountField(day)

    await pick(wrapper, picked[0])
    await flushPromises()

    expect(wrapper.emitted('update:model-value').at(-1)).toEqual([given])
    expect(shown(wrapper)).toEqual(picked)
  })
})
