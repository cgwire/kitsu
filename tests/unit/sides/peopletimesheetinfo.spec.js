import { shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'

const push = vi.fn()
vi.mock('vue-router', async importOriginal => ({
  ...(await importOriginal()),
  useRoute: () => ({ name: 'timesheets-month-person', params: {}, query: {} }),
  useRouter: () => ({ push })
}))
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

import PeopleTimesheetInfo from '@/components/sides/PeopleTimesheetInfo.vue'

describe('sides/PeopleTimesheetInfo', () => {
  let modal, wrapper

  beforeEach(() => {
    push.mockReset()
    wrapper = shallowMount(PeopleTimesheetInfo, {
      props: { person: { id: 'person-1' }, year: 2026, month: 10 },
      global: {
        plugins: [
          createStore({
            getters: {
              organisation: () => ({ hours_by_day: 8 }),
              use12HourClock: () => false
            }
          })
        ],
        stubs: { RouterLink: true }
      }
    })
  })

  afterEach(() => {
    wrapper.unmount()
    modal?.remove()
    modal = null
  })

  const pressEscape = () =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    )

  test('closes on Escape', () => {
    pressEscape()
    expect(push).toHaveBeenCalledTimes(1)
  })

  test('takes its level and close route from its props', async () => {
    const closeRoute = { query: { section: 'productivity' } }
    await wrapper.setProps({ level: 'week', week: 41, closeRoute })
    expect(wrapper.find('.info-date').text()).toContain('41')
    pressEscape()
    expect(push).toHaveBeenCalledWith(closeRoute)
  })

  // week 1 of 2026 starts in 2025
  test('names both months of a week that spans two', async () => {
    await wrapper.setProps({ level: 'week', week: 1 })
    const range = wrapper.find('.info-range')
    expect(range.text()).toBe('29 Dec 2025 - 4 Jan 2026')
    // keeps the day beside its month in Persian
    expect(range.attributes('dir')).toBe('auto')
  })

  test('stays open when the Escape closes a modal', () => {
    modal = document.createElement('div')
    modal.className = 'modal is-active'
    document.body.appendChild(modal)
    pressEscape()
    expect(push).not.toHaveBeenCalled()
  })

  // on the person page the person is already in the page header
  test('leaves the person out when asked to', async () => {
    expect(wrapper.findComponent({ name: 'PeopleAvatar' }).exists()).toBe(true)
    await wrapper.setProps({ withPerson: false })
    expect(wrapper.findComponent({ name: 'PeopleAvatar' }).exists()).toBe(
      false
    )
  })

  // a viewer Zou refuses the days off to would read a count of zero
  test('leaves the days off out when asked to', async () => {
    const dayOffStats = () =>
      wrapper
        .findAll('.info-stat-label')
        .filter(label => label.text() === 'days_off.nb_days_off')
    expect(dayOffStats()).toHaveLength(1)
    await wrapper.setProps({ withDaysOff: false })
    expect(dayOffStats()).toHaveLength(0)
    expect(wrapper.findAll('.info-stat')).toHaveLength(1)
  })

  // the days off of a load still running or failed are not known yet
  test('shows the days off count once loaded only', async () => {
    const dayOffValue = () =>
      wrapper
        .findAll('.info-stat')
        .find(stat => stat.text().includes('days_off.nb_days_off'))
        ?.find('.info-stat-value')
    await wrapper.setProps({ dayOffs: [{ date: '2026-10-05' }] })
    expect(dayOffValue().text()).toBe('1')

    await wrapper.setProps({ isLoading: true })
    expect(dayOffValue().classes()).toContain('skeleton')
    expect(dayOffValue().text()).toBe('')

    await wrapper.setProps({ isLoading: false, isLoadingError: true })
    expect(dayOffValue()).toBeUndefined()
  })
})
