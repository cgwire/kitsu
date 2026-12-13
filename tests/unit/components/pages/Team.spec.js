import { useHead } from '@unhead/vue'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import Team from '@/components/pages/Team.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'

import { mountEntityPage } from '../../fixtures/entity-page'
import { buildRefusal } from '../../fixtures/refusal'
import { recordUnhandledRejections } from '../../fixtures/unhandled-rejections'

enableAutoUnmount(afterEach)

const people = [
  { id: 'ann', name: 'Ann', role: 'user', departments: ['anim'] },
  { id: 'bob', name: 'Bob', role: 'manager', departments: ['comp'] },
  { id: 'cat', name: 'Cat', role: 'user', departments: ['anim', 'comp'] }
]
// Out of the team.
const dan = {
  id: 'dan',
  name: 'Dan',
  role: 'user',
  departments: ['anim'],
  active: true
}

const mountTeam = (query = {}, { actions = {}, getters = {} } = {}) =>
  mountEntityPage(Team, {
    listName: 'ProductionTeamList',
    query,
    actions,
    getters: {
      currentProduction: {
        id: 'production-1',
        name: 'Production',
        team: people.map(({ id }) => id)
      },
      personMap: new Map([...people, dan].map(person => [person.id, person])),
      // Cat supervises this production
      productionTeamEmails: { ann: 'ann@example.com' },
      productionTeamRoles: { cat: 'supervisor' },
      activePeople: [...people, dan],
      openProductions: [],
      ...getters
    },
    messages: {
      main: {
        cell_save_error: '"{name}" not saved.',
        cells_save_error: 'Some changes not saved.'
      }
    },
    stubs: {
      TransferListItem: false,
      PanelLayout: false,
      ProductionTeamList: {
        name: 'ProductionTeamList',
        props: ['emails', 'entries', 'roleRedraws'],
        template: '<div>{{ roleRedraws }}</div>'
      }
    }
  })

const teamList = wrapper => wrapper.findComponent({ name: 'ProductionTeamList' })

// The page bumps the counts in place: only what the list rendered tells
// whether the list saw them.
const renderedRoleRedraws = wrapper => JSON.parse(teamList(wrapper).text())

const listedNames = wrapper =>
  teamList(wrapper)
    .props('entries')
    .map(({ name }) => name)

describe('Team page', () => {
  // A link to a closed production, followed with no production open, mounts
  // the page before the topbar sets the production.
  test('titles the page before the production comes', async () => {
    useHead.mockClear()
    await mountTeam({}, { getters: { currentProduction: null } })
    const title = useHead.mock.calls.at(-1)[0].title
    expect(title.value).toBe(' | people.team - Kitsu')
  })

  test('lists the whole team', async () => {
    const { wrapper } = await mountTeam()

    expect(listedNames(wrapper)).toEqual(['Ann', 'Bob', 'Cat'])
  })

  test('hands the emails of the team to the list', async () => {
    const { wrapper } = await mountTeam()

    expect(teamList(wrapper).props('emails')).toEqual({
      ann: 'ann@example.com'
    })
  })

  test('filters the team on a department', async () => {
    const { wrapper } = await mountTeam({ department: 'comp' })

    expect(listedNames(wrapper)).toEqual(['Bob', 'Cat'])
  })

  test('filters the team on the role held in the production', async () => {
    const { wrapper } = await mountTeam({ role: 'user' })

    expect(listedNames(wrapper)).toEqual(['Ann'])
  })

  test('writes the chosen filters in the URL', async () => {
    const { wrapper, router } = await mountTeam()

    await wrapper
      .findComponent({ name: 'ComboboxDepartment' })
      .vm.$emit('update:modelValue', 'anim')
    await flushPromises()
    await wrapper
      .findComponent({ name: 'ComboboxStyled' })
      .vm.$emit('update:modelValue', 'supervisor')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({
      department: 'anim',
      role: 'supervisor'
    })
    expect(listedNames(wrapper)).toEqual(['Cat'])
  })

  test('adds a person out of the team on a click, Enter, or Space', async () => {
    const { wrapper, dispatched } = await mountTeam(
      {},
      {
        getters: { isCurrentUserProductionManager: true },
        actions: { addPersonToTeam: () => Promise.resolve() }
      }
    )
    const row = wrapper.find('.person-to-add')

    expect(row.attributes('title')).toBe('main.click_to_add')
    await row.trigger('click')
    await row.trigger('keydown', { key: 'Enter' })
    await row.trigger('keydown', { key: ' ' })
    await flushPromises()

    expect(dispatched('addPersonToTeam')).toEqual([
      ['addPersonToTeam', dan],
      ['addPersonToTeam', dan],
      ['addPersonToTeam', dan]
    ])
  })

  describe('panel layout', () => {
    test('lays its filters and its list out in the two panels', async () => {
      const { wrapper } = await mountTeam()
      const filters = wrapper.find('.filters-panel')
      const list = wrapper.find('.list-panel')

      expect(filters.findComponent({ name: 'ComboboxStyled' }).exists()).toBe(
        true
      )
      expect(list.findComponent({ name: 'SearchQueryList' }).exists()).toBe(
        true
      )
      expect(teamList(list).exists()).toBe(true)
    })

    // a phone gets these two on one line, and nothing to unfold
    test('keeps one line of filters on a phone, without a funnel', async () => {
      const { wrapper } = await mountTeam()
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      expect(panel.classes()).not.toContain('phone-unfolded')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      expect(panel.findComponent({ name: 'ComboboxStyled' }).classes()).toContain('phone-keep')
    })

    test('keeps the import panel for the production managers', async () => {
      const { wrapper } = await mountTeam()
      expect(wrapper.find('.side-column').exists()).toBe(false)

      const { wrapper: managed } = await mountTeam(
        {},
        { getters: { isCurrentUserProductionManager: true } }
      )
      expect(managed.find('.side-column .importers').exists()).toBe(true)
      // on a tablet it is a drawer, behind the handle of the layout
      expect(managed.find('.side-handle').exists()).toBe(true)
    })
  })

  test('saves the filters of the URL, by production', async () => {
    const { wrapper } = await mountTeam()

    expect(
      wrapper.findComponent({ name: 'SearchQueryList' }).props()
    ).toMatchObject({
      productionId: 'production-1',
      type: 'team',
      withRouteQuery: true
    })
  })

  describe('filters reset', () => {
    const resetButton = wrapper =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.props('icon') === 'remove')

    test('shows only when a filter is set', async () => {
      const { wrapper } = await mountTeam()
      expect(resetButton(wrapper)).toBeUndefined()

      const { wrapper: filtered } = await mountTeam({ role: 'user' })
      expect(resetButton(filtered).exists()).toBe(true)
    })

    test('clears the filters of the URL', async () => {
      const { wrapper, router } = await mountTeam({
        department: 'comp',
        role: 'user'
      })

      await resetButton(wrapper).vm.$emit('click')
      await flushPromises()

      expect(router.currentRoute.value.query).toEqual({})
      expect(listedNames(wrapper)).toEqual(['Ann', 'Bob', 'Cat'])
    })
  })

  describe('team load', () => {
    const loadingTeam = load => ({ actions: { loadProductionTeam: load } })

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    test('logs a failed team load', async () => {
      const failure = buildRefusal(502)
      const rejections = await recordUnhandledRejections(() =>
        mountTeam({}, loadingTeam(() => Promise.reject(failure)))
      )
      expect(rejections).toEqual([])
      expect(console.error.mock.calls).toEqual([[failure]])
    })

    // The API client reports a failed request: anything else is a bug, which
    // must reach Sentry.
    test('leaves a bug of the team load to Sentry', async () => {
      const bug = new TypeError("Cannot read properties of null (reading 'id')")
      const rejections = await recordUnhandledRejections(() =>
        mountTeam({}, loadingTeam(() => Promise.reject(bug)))
      )
      expect(rejections).toEqual([bug])
      expect(console.error).not.toHaveBeenCalled()
    })
  })

  // The store has put the team back: the page tells it.
  describe('changes Zou refuses', () => {
    const asManager = { isCurrentUserProductionManager: true }
    const message = wrapper => wrapper.findComponent(ErrorText)

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    test('tells an addition Zou refuses', async () => {
      const { wrapper, dispatched } = await mountTeam(
        {},
        {
          getters: asManager,
          actions: { addPersonToTeam: () => Promise.reject(buildRefusal(403)) }
        }
      )
      expect(message(wrapper).exists()).toBe(false)

      await wrapper.find('.person-to-add').trigger('click')
      await flushPromises()

      expect(dispatched('addPersonToTeam')).toEqual([['addPersonToTeam', dan]])
      expect(message(wrapper).props('text')).toBe('"Dan" not saved.')
      expect(console.error.mock.calls).toEqual([[buildRefusal(403)]])
    })

    test('tells a removal Zou refuses', async () => {
      const [ann] = people
      const { wrapper, dispatched } = await mountTeam(
        {},
        {
          getters: asManager,
          actions: {
            removePersonFromTeam: () => Promise.reject(buildRefusal(403))
          }
        }
      )

      teamList(wrapper).vm.$emit('remove-person', ann)
      await flushPromises()

      expect(dispatched('removePersonFromTeam')).toEqual([
        ['removePersonFromTeam', ann]
      ])
      expect(message(wrapper).props('text')).toBe('"Ann" not saved.')
      expect(console.error.mock.calls).toEqual([[buildRefusal(403)]])
    })

    test('tells a role change Zou refuses and draws the role again', async () => {
      const [ann] = people
      const { wrapper, dispatched } = await mountTeam(
        {},
        {
          getters: asManager,
          actions: {
            setTeamMemberRole: () => Promise.reject(buildRefusal(403))
          }
        }
      )

      teamList(wrapper).vm.$emit('update-role', { person: ann, role: 'manager' })
      await flushPromises()

      expect(dispatched('setTeamMemberRole')).toEqual([
        ['setTeamMemberRole', { personId: 'ann', role: 'manager' }]
      ])
      expect(message(wrapper).props('text')).toBe('"Ann" not saved.')
      expect(renderedRoleRedraws(wrapper)).toEqual({ ann: 1 })
      expect(console.error.mock.calls).toEqual([[buildRefusal(403)]])
    })

    // A select drawn again loses the keyboard focus: only a refusal redraws it.
    test('draws the role again only after a refusal', async () => {
      const [ann] = people
      const { wrapper, dispatched } = await mountTeam(
        {},
        {
          getters: asManager,
          actions: {
            setTeamMemberRole: vi
              .fn()
              .mockRejectedValueOnce(buildRefusal(403))
              .mockResolvedValueOnce()
          }
        }
      )

      teamList(wrapper).vm.$emit('update-role', { person: ann, role: 'manager' })
      await flushPromises()
      expect(renderedRoleRedraws(wrapper)).toEqual({ ann: 1 })

      teamList(wrapper).vm.$emit('update-role', { person: ann, role: 'manager' })
      await flushPromises()

      expect(dispatched('setTeamMemberRole')).toEqual([
        ['setTeamMemberRole', { personId: 'ann', role: 'manager' }],
        ['setTeamMemberRole', { personId: 'ann', role: 'manager' }]
      ])
      expect(renderedRoleRedraws(wrapper)).toEqual({ ann: 1 })
      expect(console.error.mock.calls).toEqual([[buildRefusal(403)]])
    })

    test('tells the refusals of an import at once', async () => {
      const { wrapper, dispatched } = await mountTeam(
        {},
        {
          getters: asManager,
          actions: { addPersonToTeam: () => Promise.reject(buildRefusal(403)) }
        }
      )

      await wrapper
        .findAllComponents({ name: 'ComboboxDepartment' })
        .at(-1)
        .vm.$emit('update:modelValue', 'anim')
      wrapper.findComponent({ name: 'ButtonSimple' }).vm.$emit('click')
      await flushPromises()

      expect(dispatched('addPersonToTeam')).toHaveLength(3)
      expect(message(wrapper).props('text')).toBe('Some changes not saved.')
      const refusal = buildRefusal(403)
      expect(console.error.mock.calls).toEqual([[refusal], [refusal], [refusal]])
    })
  })
})
