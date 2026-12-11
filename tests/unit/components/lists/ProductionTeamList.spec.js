import { shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

import ProductionTeamList from '@/components/lists/ProductionTeamList.vue'
import Combobox from '@/components/widgets/Combobox.vue'

const ann = { id: 'ann', name: 'Ann', role: 'user', departments: [] }

// Both manager getters follow the role held on the production, which may
// differ from the global role of the user.
const createTeamStore = ({
  role = 'manager',
  isProductionManager = true
} = {}) =>
  createStore({
    getters: {
      isCurrentUserManager: () => isProductionManager,
      isCurrentUserProductionManager: () => isProductionManager,
      user: () => ({ id: 'me', role })
    }
  })

const mountList = (
  entries,
  { store = createTeamStore(), stubs = {}, emails } = {}
) =>
  shallowMount(ProductionTeamList, {
    props: { entries, emails },
    global: { plugins: [store], stubs }
  })

describe('ProductionTeamList', () => {
  it.each([
    ['a global admin', { role: 'admin' }],
    ['a global manager', { role: 'manager' }],
    [
      'a global manager with a lower role on the production',
      { role: 'manager', isProductionManager: false }
    ]
  ])('shows the emails and contracts to %s', (name, rights) => {
    const member = {
      ...ann,
      email: 'ann@example.com',
      contract_type: 'freelance'
    }
    const wrapper = mountList([member], { store: createTeamStore(rights) })

    expect(wrapper.find('th.email').text()).toBe('people.list.email')
    expect(wrapper.find('td.email').text()).toBe('ann@example.com')
    expect(wrapper.find('th.contract').text()).toBe('people.list.contract')
    expect(wrapper.find('td.contract').text()).toBe('people.contract.freelance')
  })

  // The persons of the studio reach a production manager without these two
  // fields: the emails come with the team, the contracts stay out.
  it('shows the emails, not the contracts, to a production manager', () => {
    const wrapper = mountList([ann, { ...ann, id: 'bob' }], {
      emails: { ann: 'ann@example.com' },
      store: createTeamStore({ role: 'user' })
    })
    const cells = wrapper.findAll('td.email')

    expect(wrapper.find('th.email').text()).toBe('people.list.email')
    expect(cells.map(cell => cell.text())).toEqual(['ann@example.com', ''])
    expect(cells.map(cell => cell.attributes('data-label'))).toEqual([
      'people.list.email',
      undefined
    ])
    expect(wrapper.find('.contract').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('people.contract')
    expect(wrapper.findComponent(Combobox).exists()).toBe(true)
    expect(wrapper.find('td.actions button').text()).toBe('main.remove')
  })

  it('shows no email and no contract to the rest of the team', () => {
    const wrapper = mountList([ann], {
      store: createTeamStore({ role: 'user', isProductionManager: false })
    })

    expect(wrapper.find('.email').exists()).toBe(false)
    expect(wrapper.find('.contract').exists()).toBe(false)
  })

  it('shows the role of a client as text, without a role select', () => {
    const wrapper = mountList([
      { id: 'cli', name: 'Cli', role: 'client', departments: [] }
    ])

    expect(wrapper.findComponent(Combobox).exists()).toBe(false)
    expect(wrapper.find('td.role').text()).toContain('people.role.client')
  })

  it('offers a role select for a team member', () => {
    const wrapper = mountList([
      { id: 'ann', name: 'Ann', role: 'user', departments: [] }
    ])

    expect(wrapper.findComponent(Combobox).exists()).toBe(true)
  })

  // The page tells a removal Zou refuses.
  it('leaves the removal of a member to the page', async () => {
    const store = createTeamStore()
    vi.spyOn(store, 'dispatch')
    const wrapper = mountList([ann], { store })

    await wrapper.find('td.actions button').trigger('click')

    expect(wrapper.emitted('remove-person')).toEqual([[ann]])
    expect(store.dispatch).not.toHaveBeenCalled()
  })

  // Vue patches a selected option only when its value changes: a role Zou
  // refuses stays chosen until the select is drawn again.
  it('draws the role select again with the stored role', async () => {
    const wrapper = mountList([ann], { stubs: { Combobox: false } })
    const select = () => wrapper.find('td.role select')

    await select().setValue('people.role.manager')
    expect(wrapper.emitted('update-role')).toEqual([
      [{ person: ann, role: 'manager' }]
    ])
    await wrapper.setProps({ roleRedraws: { ann: 1 } })

    expect(select().element.value).toBe('people.role.user')
  })
})
