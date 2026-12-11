import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import moment from 'moment-timezone'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

// Importing the people module transitively pulls in the root store: stub it so
// no Vuex store is built.
vi.mock('@/composables/tours/intro', () => ({ useIntroTour: vi.fn() }))
vi.mock('@/store', () => ({ default: {} }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
vi.mock('@/lib/lang', async () => {
  const { ref } = await import('vue')
  return { localeCode: ref('en') }
})

import { localeCode } from '@/lib/lang'
import peopleStore from '@/store/modules/people'

import Settings from '@/components/pages/Settings.vue'
import TextField from '@/components/widgets/TextField.vue'

const mountSettings = (workingDays = [1, 1, 1, 1, 1, 0, 0]) => {
  const saveOrganisation = vi.fn()
  const store = createStore({
    getters: {
      organisation: () => ({
        id: 'organisation-1',
        name: 'Studio',
        hours_by_day: 8,
        working_days: workingDays
      }),
      organisationLogoPath: () => null
    },
    actions: {
      deleteOrganisationLogo: vi.fn(),
      saveOrganisation,
      uploadOrganisationLogo: vi.fn()
    }
  })
  const wrapper = mount(Settings, {
    global: {
      plugins: [store],
      stubs: { ChangeAvatarModal: true, RouterLink: RouterLinkStub }
    }
  })
  return { saveOrganisation, wrapper }
}

const dayFields = wrapper => wrapper.findAll('.working-days .bool-field')

describe('Settings page, working days', () => {
  afterEach(() => {
    moment.locale('en')
    localeCode.value = 'en'
  })

  it('lists the days of the week from Monday, set from the studio', () => {
    const { wrapper } = mountSettings([1, 1, 1, 1, 0, 0, 1])

    expect(wrapper.find('#working-days-label').text()).toBe(
      'settings.fields.working_days'
    )
    expect(wrapper.find('.working-days').attributes()).toMatchObject({
      role: 'group',
      'aria-labelledby': 'working-days-label'
    })
    expect(dayFields(wrapper).map(field => field.text())).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun'
    ])
    expect(
      dayFields(wrapper).map(field => field.classes('is-true'))
    ).toEqual([true, true, true, true, false, false, true])
    wrapper.unmount()
  })

  // lib/lang switches moment and localeCode first, then vue-i18n once the
  // messages of the language are loaded.
  it('names the days in the language of the user', async () => {
    const { wrapper } = mountSettings()

    moment.locale('fr')
    localeCode.value = 'fr'
    await nextTick()

    expect(dayFields(wrapper).map(field => field.text())).toEqual([
      'lun.',
      'mar.',
      'mer.',
      'jeu.',
      'ven.',
      'sam.',
      'dim.'
    ])
    wrapper.unmount()
  })

  // A language whose messages fail to load puts moment and localeCode back,
  // and never reaches vue-i18n.
  it('names the days back in English when French fails to load', async () => {
    moment.locale('fr')
    localeCode.value = 'fr'
    const { wrapper } = mountSettings()

    moment.locale('en')
    localeCode.value = 'en'
    await nextTick()

    expect(dayFields(wrapper).map(field => field.text())).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun'
    ])
    wrapper.unmount()
  })

  // The settings hold the week, the Closure Days page its exceptions
  it('links the working days to the closure days', () => {
    const { wrapper } = mountSettings()

    const help = wrapper.find('#working-days-help')
    expect(help.text()).toBe(
      'settings.fields.working_days_closures closures.title'
    )
    expect(help.findComponent(RouterLinkStub).props('to')).toEqual({
      name: 'closures'
    })
    expect(wrapper.find('.working-days').attributes()).toMatchObject({
      'aria-describedby': 'working-days-help'
    })
    wrapper.unmount()
  })

  // A week without a working day has no business day to count dates on.
  it('keeps the last working day on', () => {
    const { wrapper } = mountSettings([0, 0, 0, 0, 0, 0, 1])

    expect(
      dayFields(wrapper).map(
        field => field.attributes('disabled') !== undefined
      )
    ).toEqual([false, false, false, false, false, false, true])
    wrapper.unmount()
  })

  it('keeps the week of the studio until the save', async () => {
    const week = [1, 1, 1, 1, 1, 0, 0]
    const { wrapper } = mountSettings(week)

    await dayFields(wrapper)[0].trigger('click')

    expect(dayFields(wrapper)[0].classes('is-true')).toBe(false)
    expect(week).toEqual([1, 1, 1, 1, 1, 0, 0])
    wrapper.unmount()
  })

  // The read that follows a socket drop gives back the same studio.
  it('keeps the edits not saved yet when the studio is read again unchanged', async () => {
    const read = () => ({
      id: 'organisation-1',
      name: 'Studio',
      hours_by_day: 8,
      working_days: [1, 1, 1, 1, 1, 0, 0]
    })
    const store = createStore({ modules: { people: peopleStore } })
    store.commit('SET_ORGANISATION', read())
    const wrapper = mount(Settings, {
      global: {
        plugins: [store],
        stubs: { ChangeAvatarModal: true, RouterLink: RouterLinkStub }
      }
    })
    const nameInput = wrapper
      .findAllComponents(TextField)
      .find(field => field.props('label') === 'settings.fields.name')
      .find('input')
    await nameInput.setValue('Studio renamed')
    await dayFields(wrapper)[5].trigger('click')

    store.commit('SET_ORGANISATION', read())
    await nextTick()

    expect(nameInput.element.value).toBe('Studio renamed')
    expect(dayFields(wrapper)[5].classes('is-true')).toBe(true)
    wrapper.unmount()
  })

  it('saves the working days with the studio', async () => {
    const { saveOrganisation, wrapper } = mountSettings()

    await dayFields(wrapper)[0].trigger('click')
    await dayFields(wrapper)[5].trigger('keydown.space')
    await wrapper.find('.card .save-button').trigger('click')
    await flushPromises()

    expect(saveOrganisation).toHaveBeenCalledTimes(1)
    expect(saveOrganisation.mock.calls[0][1].working_days).toEqual([
      0, 1, 1, 1, 1, 1, 0
    ])
    wrapper.unmount()
  })
})
