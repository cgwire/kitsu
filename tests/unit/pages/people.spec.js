import { flushPromises, shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createStore } from 'vuex'

// Keys with their roles: the downgrade text names both of them.
const translate = vi.hoisted(
  () => (key, params) =>
    params?.newRole ? `${key}(${params.currentRole}->${params.newRole})` : key
)
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: translate })
}))
const routeHolder = vi.hoisted(() => ({ route: null }))
vi.mock('vue-router', () => ({
  useRoute: () => routeHolder.route,
  // The route follows the pushes of the page, as the router would.
  useRouter: () => ({
    push: location => {
      routeHolder.route.query = location.query
    }
  })
}))

// Pre-load the real store to avoid circular-import race from child components.
import '@/lib/auth'

import PeopleList from '@/components/lists/PeopleList.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import EditPersonModal from '@/components/modals/EditPersonModal.vue'
import HardDeleteModal from '@/components/modals/HardDeleteModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import People from '@/components/pages/People.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import RouteTabs from '@/components/widgets/RouteTabs.vue'

import {
  BrokenFileReader,
  GoneFileReader,
  TextFileReader
} from '../fixtures/file-reader'
import { importModalStub } from '../fixtures/import-modal'

const currentUser = { id: 'person-1', role: 'admin' }

const mountPage = async ({
  user = currentUser,
  query = {},
  getters = {},
  stubs = {}
} = {}) => {
  routeHolder.route = reactive({
    name: 'people',
    params: {},
    path: '/people',
    query
  })
  const resolved = () => vi.fn(() => Promise.resolve())
  const actions = {
    deletePeople: resolved(),
    editPerson: resolved(),
    getResetPasswordLink: resolved(),
    invitePerson: resolved(),
    loadGuests: resolved(),
    loadPeople: resolved(),
    newPerson: resolved(),
    setPeopleSearch: vi.fn(),
    uploadPersonFile: resolved()
  }
  const store = createStore({
    getters: {
      activePeopleWithoutBot: () => [],
      displayedPeople: () => [],
      guests: () => [],
      isCurrentUserAdmin: () => true,
      isGuestsLoaded: () => false,
      isGuestsLoading: () => false,
      isGuestsLoadingError: () => false,
      isImportPeopleLoading: () => false,
      isPeopleLoading: () => false,
      isPeopleLoadingError: () => false,
      mainConfig: () => ({ is_self_hosted: true }),
      peopleSearchQueries: () => [],
      personCsvFormData: () => null,
      studioMap: () => new Map(),
      user: () => user,
      userLimit: () => 10,
      ...getters
    },
    actions,
    mutations: { PERSON_CSV_FILE_SELECTED: () => {} }
  })
  const wrapper = shallowMount(People, {
    global: {
      plugins: [store],
      mocks: { $t: translate },
      // The page drives its search field through a ref.
      stubs: {
        PanelLayout: false,
        SearchField: {
          name: 'SearchField',
          template: '<div />',
          data: () => ({ value: '' }),
          methods: {
            getValue() {
              return this.value
            },
            setValue(value) {
              this.value = value
            }
          }
        },
        ...stubs
      }
    }
  })
  await flushPromises()

  // Opens the edit modal on a person and submits the form.
  const submitEdit = async (person, form) => {
    await wrapper.findComponent(PeopleList).vm.$emit('edit-clicked', person)
    await wrapper.findComponent(EditPersonModal).vm.$emit('confirm', form)
    await flushPromises()
  }
  const downgradeModal = () => wrapper.findComponent(ConfirmModal)
  const payloadOf = action => action.mock.calls.at(-1)[1]
  return { wrapper, actions, submitEdit, downgradeModal, payloadOf }
}

describe('People page', () => {
  it('names its tabs as lists of people, each with its capital', async () => {
    const { wrapper } = await mountPage()

    expect(
      wrapper.findComponent(RouteTabs).props('tabs').map(tab => tab.label)
    ).toEqual([
      'people.active (0)',
      'people.unactive (0)',
      'people.guests_title',
      'people.archived_guests'
    ])
  })

  describe('panel layout', () => {
    it('lays its filters and its list out in the two panels', async () => {
      const { wrapper } = await mountPage()
      const filters = wrapper.find('.filters-panel')
      const list = wrapper.find('.list-panel')

      expect(filters.findComponent({ name: 'SearchField' }).exists()).toBe(true)
      expect(filters.findComponent(ComboboxStyled).exists()).toBe(true)
      expect(list.findComponent({ name: 'SearchQueryList' }).exists()).toBe(
        true
      )
      expect(list.findComponent(PeopleList).exists()).toBe(true)
    })

    // a phone gets the search and a funnel on one line, as on All Tasks: the
    // other filters unfold behind the funnel that counts them, without the
    // editing buttons
    it('folds its filters behind a funnel on a phone', async () => {
      const { wrapper } = await mountPage({
        query: { department: 'd-1', role: 'admin', studio: 's-1' }
      })
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      expect(panel.find('.phone-toggle').exists()).toBe(true)
      expect(wrapper.findComponent({ name: 'PanelLayout' }).props('phoneFoldCount')).toBe(3)
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      // a tablet folds them too, and keeps the editing buttons on its line
      expect(panel.classes()).toContain('tablet-fold')
      expect(
        panel.findAll('.phone-keep').map(button => button.attributes('icon'))
      ).toEqual(['import', 'export', 'plus'])
      expect(panel.find('.filter-actions').classes()).toContain('phone-row')
      expect(
        panel.findAll('.is-hidden-mobile').map(button => button.attributes('icon'))
      ).toEqual(['import', 'export', 'plus'])
    })
  })

  describe('saved searches', () => {
    const savedSearches = wrapper =>
      wrapper.findComponent({ name: 'SearchQueryList' })

    it('saves the filters of the URL, whatever the tab', async () => {
      const { wrapper } = await mountPage()

      expect(savedSearches(wrapper).props()).toMatchObject({
        keptQueryKeys: ['tab'],
        type: 'people',
        withRouteQuery: true
      })
    })

    // Before the filters went to the URL, a search held the text of the
    // search field, where department=Modeling names a department.
    it('reads a search saved as text as the text of the field', async () => {
      const departmentId = '3a2e0f8c-7b1d-4c5e-9f60-1a2b3c4d5e6f'
      const queries = [
        { id: '1', name: 'Ada', search_query: 'ada lovelace' },
        { id: '2', name: 'Modeling', search_query: 'department=Modeling' },
        { id: '3', name: 'Admins', search_query: 'role=admin&studio=s-1' },
        { id: '4', name: 'Anim', search_query: `department=${departmentId}` }
      ]
      const { wrapper } = await mountPage({
        getters: { peopleSearchQueries: () => queries }
      })

      expect(
        savedSearches(wrapper)
          .props('queries')
          .map(query => query.search_query)
      ).toEqual([
        'search=ada+lovelace',
        'search=department%3DModeling',
        'role=admin&studio=s-1',
        `department=${departmentId}`
      ])
    })

    // A saved search, or the back button, sets a query the page did not
    // write.
    it('follows the filters of the URL', async () => {
      const { wrapper } = await mountPage()

      routeHolder.route.query = { role: 'admin' }
      await flushPromises()

      expect(wrapper.findComponent(ComboboxStyled).props('modelValue')).toBe(
        'admin'
      )
    })
  })

  describe('filters reset', () => {
    const resetButton = wrapper =>
      wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.props('icon') === 'remove')

    it('shows only when a filter is set', async () => {
      const { wrapper } = await mountPage({ query: { tab: 'guests' } })
      expect(resetButton(wrapper)).toBeUndefined()

      routeHolder.route.query = { tab: 'guests', search: 'ada' }
      await flushPromises()

      expect(resetButton(wrapper).exists()).toBe(true)
    })

    it('clears the filters and keeps the tab', async () => {
      const { wrapper } = await mountPage({
        query: { tab: 'guests', role: 'client', studio: 's-1' }
      })

      await resetButton(wrapper).vm.$emit('click')
      await flushPromises()

      expect(routeHolder.route.query).toEqual({ tab: 'guests' })
      expect(wrapper.findComponent(ComboboxStyled).props('modelValue')).toBe(
        'all'
      )
    })
  })

  describe('edit confirmation', () => {
    it('asks for a confirmation when the admin lowers their own role', async () => {
      const { actions, submitEdit, downgradeModal } = await mountPage()

      await submitEdit(currentUser, { role: 'user' })

      expect(downgradeModal().exists()).toBe(true)
      expect(actions.editPerson).not.toHaveBeenCalled()
    })

    it('saves right away when the admin keeps their own role', async () => {
      const { actions, submitEdit, downgradeModal, payloadOf } =
        await mountPage()

      await submitEdit(currentUser, { role: 'admin' })

      expect(downgradeModal().exists()).toBe(false)
      expect(payloadOf(actions.editPerson)).toEqual({
        id: currentUser.id,
        role: 'admin'
      })
    })

    it('saves right away when another user is demoted', async () => {
      const { actions, submitEdit, downgradeModal, payloadOf } =
        await mountPage()

      await submitEdit({ id: 'person-2', role: 'admin' }, { role: 'user' })

      expect(downgradeModal().exists()).toBe(false)
      expect(payloadOf(actions.editPerson)).toEqual({
        id: 'person-2',
        role: 'user'
      })
    })

    // A new person has no id yet, which must not match a missing user id.
    it('saves right away when a person is created', async () => {
      const { actions, submitEdit, downgradeModal, payloadOf } =
        await mountPage({ user: null })

      await submitEdit({ role: 'user' }, { role: 'user' })

      expect(downgradeModal().exists()).toBe(false)
      expect(payloadOf(actions.newPerson)).toEqual({ role: 'user' })
    })
  })

  describe('save errors', () => {
    afterEach(() => vi.restoreAllMocks())

    // Where the instance checks deliverability, Zou refuses a dotless
    // domain with a message that does not say "domain name".
    it('flags the email domain when Zou refuses a dotless domain', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, actions, submitEdit } = await mountPage()
      actions.editPerson.mockRejectedValueOnce({
        body: {
          message:
            'The part after the @-sign is not valid. It should have a period.'
        }
      })

      await submitEdit({ id: 'person-2', role: 'user' }, { role: 'user' })

      const modal = wrapper.findComponent(EditPersonModal)
      expect(modal.props('isEmailDomainError')).toBe(true)
      expect(modal.props('isError')).toBe(false)
      expect(console.error).toHaveBeenCalled()
    })

    // The form lets through addresses Zou refuses for their format, and a
    // DNS fault of the server names the domain without blaming it.
    it.each([
      [
        'a bracketed IP address',
        'A bracketed IP address after the @-sign is not allowed here.',
        { isEmailFormatError: true, isEmailDomainError: false, isError: false }
      ],
      [
        'a DNS fault of the server',
        'There was an error while checking if the domain name in the email ' +
          'address is deliverable: The DNS query name is too long.',
        { isEmailFormatError: false, isEmailDomainError: false, isError: true }
      ]
    ])('tells %s apart from a bad domain', async (_, message, expected) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, actions, submitEdit } = await mountPage()
      actions.editPerson.mockRejectedValueOnce({ body: { message } })

      await submitEdit({ id: 'person-2', role: 'user' }, { role: 'user' })

      const modal = wrapper.findComponent(EditPersonModal)
      Object.entries(expected).forEach(([prop, value]) => {
        expect(modal.props(prop)).toBe(value)
      })
      expect(console.error).toHaveBeenCalled()
    })

    // The form checks the addresses of the people it knows, not those of
    // the guests.
    it('shows an address already in use under the email field', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, actions, submitEdit } = await mountPage()
      actions.newPerson.mockRejectedValueOnce({
        body: { message: 'Email already in use.' }
      })

      await submitEdit({ role: 'user' }, { role: 'user' })

      const modal = wrapper.findComponent(EditPersonModal)
      expect(modal.props('isEmailInUseError')).toBe(true)
      expect(modal.props('isError')).toBe(false)
      expect(console.error).toHaveBeenCalled()
    })

    it.each([
      ['isEmailFormatError', 'An email address must have an @-sign.'],
      ['isEmailInUseError', 'Email already in use.']
    ])('clears %s when the form reports a new email', async (prop, message) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, actions, submitEdit } = await mountPage()
      actions.editPerson.mockRejectedValueOnce({ body: { message } })
      await submitEdit({ id: 'person-2', role: 'user' }, { role: 'user' })
      const modal = wrapper.findComponent(EditPersonModal)
      expect(modal.props(prop)).toBe(true)
      expect(console.error).toHaveBeenCalled()

      await modal.vm.$emit('reset-error', 'email')

      expect(modal.props(prop)).toBe(false)
    })

    it.each([
      ['domain', 'The domain name gmial.com does not exist.'],
      ['format', 'An email address must have an @-sign.'],
      ['in-use', 'Email already in use.']
    ])(
      'clears the %s refusal when the form opens on another person',
      async (_, message) => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const { wrapper, actions, submitEdit } = await mountPage()
        actions.editPerson.mockRejectedValueOnce({ body: { message } })
        await submitEdit({ id: 'person-2', role: 'user' }, { role: 'user' })
        expect(console.error).toHaveBeenCalled()

        await wrapper.findComponent(EditPersonModal).vm.$emit('cancel')
        await wrapper
          .findComponent(PeopleList)
          .vm.$emit('edit-clicked', { id: 'person-3', role: 'user' })

        const modal = wrapper.findComponent(EditPersonModal)
        expect(modal.props('isEmailDomainError')).toBe(false)
        expect(modal.props('isEmailFormatError')).toBe(false)
        expect(modal.props('isEmailInUseError')).toBe(false)
      }
    )
  })

  describe('user limit', () => {
    const activePeople = [{ id: 'person-1' }, { id: 'person-2' }]
    const openNewPersonModal = async wrapper => {
      await wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.props('text') === 'people.new_person')
        .vm.$emit('click')
      return wrapper.findComponent(EditPersonModal)
    }

    // An instance moved to a smaller plan can hold more active accounts
    // than its limit.
    it.each([
      ['no seat is left', 2, true],
      ['the instance is past its limit', 1, true],
      ['a seat is left', 3, false]
    ])('tells the form when %s', async (_, userLimit, isReached) => {
      const { wrapper } = await mountPage({
        getters: {
          activePeopleWithoutBot: () => activePeople,
          mainConfig: () => ({ is_self_hosted: false }),
          userLimit: () => userLimit
        }
      })

      const modal = await openNewPersonModal(wrapper)

      expect(modal.props('isUserLimitReached')).toBe(isReached)
    })

    // Accounts are set active again from the Inactive tab, where the list
    // shows no seat count.
    it('tells the form on the Inactive tab too', async () => {
      const { wrapper } = await mountPage({
        query: { tab: 'unactive' },
        getters: {
          activePeopleWithoutBot: () => activePeople,
          mainConfig: () => ({ is_self_hosted: false }),
          userLimit: () => 2
        }
      })

      await wrapper
        .findComponent(PeopleList)
        .vm.$emit('edit-clicked', { id: 'person-3', active: false })

      const modal = wrapper.findComponent(EditPersonModal)
      expect(modal.props('isUserLimitReached')).toBe(true)
    })

    // The page counts no seat on a self-hosted instance: Zou's refusal
    // after the save stays the only message there.
    it('tells nothing on a self-hosted instance', async () => {
      const { wrapper } = await mountPage({
        getters: {
          activePeopleWithoutBot: () => activePeople,
          mainConfig: () => ({ is_self_hosted: true }),
          userLimit: () => 2
        }
      })

      const modal = await openNewPersonModal(wrapper)

      expect(modal.props('isUserLimitReached')).toBe(false)
    })
  })

  describe('deletion', () => {
    afterEach(() => vi.restoreAllMocks())

    // Regression: a deletion failing after Cancel showed its error on the
    // next opening, for another person.
    it('opens without the error of a deletion failed after Cancel', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, actions } = await mountPage()
      let fail
      actions.deletePeople.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            fail = reject
          })
      )
      const list = wrapper.findComponent(PeopleList)
      const modal = () => wrapper.findComponent(HardDeleteModal)
      await list.vm.$emit('delete-clicked', { id: 'person-2' })
      await modal().vm.$emit('confirm')
      await modal().vm.$emit('cancel')
      const error = new Error('Bad Request')
      fail(error)
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(error)

      await list.vm.$emit('delete-clicked', { id: 'person-3' })

      expect(modal().props('isError')).toBe(false)
    })
  })

  describe('invitation link', () => {
    afterEach(() => vi.restoreAllMocks())

    const person = { id: 'person-2', role: 'admin', email: 'ada@studio.com' }
    // Zou's only 400 on this route: another admin who has a password, or a
    // protected account.
    const refusal = {
      status: 400,
      body: { message: "An admin can't change another admin's password." }
    }

    const openPersonModal = async () => {
      const page = await mountPage()
      await page.wrapper
        .findComponent(PeopleList)
        .vm.$emit('edit-clicked', person)
      const modal = () => page.wrapper.findComponent(EditPersonModal)
      const click = async event => {
        await modal().vm.$emit(event, { ...person })
        await flushPromises()
      }
      return { ...page, modal, click }
    }

    it('says why Zou refuses the link', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { actions, modal, click } = await openPersonModal()
      actions.getResetPasswordLink.mockRejectedValueOnce(refusal)

      await click('copy-invite-link')

      expect(modal().props('isInviteLinkRefused')).toBe(true)
      expect(modal().props('isInviteLinkError')).toBe(false)
      expect(console.error).toHaveBeenCalledWith(refusal)
    })

    it('keeps the generic error for any other failure', async () => {
      const failure = { status: 500, body: '' }
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { actions, modal, click } = await openPersonModal()
      actions.getResetPasswordLink.mockRejectedValueOnce(failure)

      await click('copy-invite-link')

      expect(modal().props('isInviteLinkError')).toBe(true)
      expect(modal().props('isInviteLinkRefused')).toBe(false)
      expect(console.error).toHaveBeenCalledWith(failure)
    })

    // The refusal points to the invitation: sending it answers the refusal.
    it('clears the refusal once the invitation is sent', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { actions, modal, click } = await openPersonModal()
      actions.getResetPasswordLink.mockRejectedValueOnce(refusal)
      await click('copy-invite-link')

      await click('invite')

      expect(actions.invitePerson).toHaveBeenCalled()
      expect(modal().props('isInvitationSuccess')).toBe(true)
      expect(modal().props('isInviteLinkRefused')).toBe(false)
      expect(console.error).toHaveBeenCalledWith(refusal)
    })

    // A failed invitation left its error next to the refusal, which then
    // pointed to the email that had just failed.
    it('clears the invitation error once the link is asked', async () => {
      const failure = { status: 500, body: '' }
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { actions, modal, click } = await openPersonModal()
      actions.invitePerson.mockRejectedValueOnce(failure)
      await click('invite')
      expect(modal().props('isInvitationError')).toBe(true)
      actions.getResetPasswordLink.mockRejectedValueOnce(refusal)

      await click('copy-invite-link')

      expect(modal().props('isInvitationError')).toBe(false)
      expect(modal().props('isInviteLinkRefused')).toBe(true)
      expect(console.error).toHaveBeenCalledWith(failure)
      expect(console.error).toHaveBeenCalledWith(refusal)
    })
  })

  describe('self role downgrade', () => {
    it('names both the current and the new role', async () => {
      const { submitEdit, downgradeModal } = await mountPage()

      await submitEdit(currentUser, { role: 'user' })

      expect(downgradeModal().props('text')).toBe(
        'people.self_role_downgrade_confirm(people.role.admin->people.role.user)'
      )
    })

    it('saves the pending form and closes the confirmation', async () => {
      const { actions, submitEdit, downgradeModal, payloadOf } =
        await mountPage()
      await submitEdit(currentUser, { role: 'user' })

      await downgradeModal().vm.$emit('confirm')
      await flushPromises()

      expect(payloadOf(actions.editPerson)).toEqual({
        id: currentUser.id,
        role: 'user'
      })
      expect(downgradeModal().exists()).toBe(false)
    })

    it('drops the pending form without saving it', async () => {
      const { actions, submitEdit, downgradeModal } = await mountPage()
      await submitEdit(currentUser, { role: 'user' })

      await downgradeModal().vm.$emit('cancel')
      await flushPromises()

      expect(actions.editPerson).not.toHaveBeenCalled()
      expect(downgradeModal().exists()).toBe(false)
    })
  })

  describe('toolbar filters', () => {
    // The filters rewrite the query of the URL: they used to drop its tab,
    // which sent the page back to the active people.
    it('keeps the unset filters out of the URL', async () => {
      const { wrapper } = await mountPage()
      const pickRole = async role => {
        await wrapper
          .findComponent(ComboboxStyled)
          .vm.$emit('update:modelValue', role)
        await flushPromises()
      }

      await pickRole('user')
      expect(routeHolder.route.query).toEqual({ role: 'user' })

      await pickRole('all')
      expect(routeHolder.route.query).toEqual({})
    })

    it('stays on the guests tab when a filter applies', async () => {
      const { wrapper } = await mountPage({
        query: { tab: 'guests', role: 'client' }
      })
      const list = () => wrapper.findComponent(PeopleList)
      expect(list().props('isGuests')).toBe(true)

      await wrapper
        .findComponent(ComboboxStyled)
        .vm.$emit('update:modelValue', 'user')
      await flushPromises()

      expect(list().props('isGuests')).toBe(true)
      expect(routeHolder.route.query).toMatchObject({
        tab: 'guests',
        role: 'user'
      })
    })
  })

  describe('CSV import', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    const buildFormData = () => {
      const formData = new FormData()
      formData.append('file', new File(['First Name;Last Name'], 'import.csv'))
      return formData
    }

    const clickImport = wrapper =>
      wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.props('icon') === 'import')
        .vm.$emit('click')

    const openImportModal = async options => {
      const { wrapper, actions } = await mountPage(options)
      await clickImport(wrapper)
      return {
        wrapper,
        actions,
        importModal: () => wrapper.findComponent(ImportModal)
      }
    }

    // The import modal reads the file, then gives way to its preview.
    const previewFile = async (wrapper, importModal) => {
      vi.stubGlobal('FileReader', TextFileReader)
      await importModal().vm.$emit('confirm', buildFormData(), 'file')
      await flushPromises()
      return wrapper.findComponent(ImportRenderModal)
    }

    const entries = [
      ['First Name', 'Last Name'],
      ['Ada', 'Lovelace']
    ]

    // The import modal opens on them to edit them; a new import starts
    // empty.
    it('takes pasted data back from their preview', async () => {
      const { wrapper, importModal } = await openImportModal({
        stubs: { ImportModal: importModalStub }
      })
      const data = 'First Name;Last Name\nAda;Lovelace'

      await importModal().vm.$emit('confirm', data, 'text')
      await flushPromises()
      const preview = wrapper.findComponent(ImportRenderModal)
      expect(preview.props('isPasted')).toBe(true)

      await preview.vm.$emit('reupload')
      expect(importModal().props('pastedData')).toBe(data)

      await importModal().vm.$emit('cancel')
      await clickImport(wrapper)
      expect(importModal().props('pastedData')).toBe('')
    })

    // Zou refuses a file without the names.
    it('previews the missing columns as the import asks for them', async () => {
      const { wrapper, importModal } = await openImportModal({
        stubs: { BaseModal: false, ImportRenderModal: false }
      })

      await importModal().vm.$emit('confirm', 'Phone\n0102030405', 'text')
      await flushPromises()

      expect(
        wrapper.findAll('th.required-header').map(header => header.text())
      ).toEqual(['Email', 'First Name', 'Last Name'])
    })

    it('keeps the import modal open on an error when the CSV cannot be read', async () => {
      vi.stubGlobal('FileReader', GoneFileReader)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { importModal } = await openImportModal()
      expect(importModal().props('isError')).toBe(false)

      await importModal().vm.$emit('confirm', buildFormData(), 'file')
      await flushPromises()

      expect(importModal().props('isError')).toBe(true)
    })

    it('shows the error of a failed upload in its preview', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, actions, importModal } = await openImportModal()
      const error = new Error('Bad Request')
      actions.uploadPersonFile.mockRejectedValueOnce(error)
      const preview = await previewFile(wrapper, importModal)

      await preview.vm.$emit('confirm', entries, false)
      await flushPromises()

      expect(preview.props()).toMatchObject({
        isError: true,
        importError: error
      })
      expect(consoleError).toHaveBeenCalledWith(error)
    })

    // Regression: the preview of the next file showed the error of the
    // last failed upload, one failing after Cancel included. The import
    // modal only says that a file could not be read.
    it('opens the next preview without the error of an upload failed after Cancel', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, actions, importModal } = await openImportModal()
      let fail
      actions.uploadPersonFile.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            fail = reject
          })
      )
      const preview = await previewFile(wrapper, importModal)
      await preview.vm.$emit('confirm', entries, false)
      await preview.vm.$emit('cancel')
      const error = new Error('Bad Request')
      fail(error)
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(error)

      await clickImport(wrapper)
      expect(importModal().props('isError')).toBe(false)
      const nextPreview = await previewFile(wrapper, importModal)

      expect(nextPreview.props()).toMatchObject({
        isError: false,
        importError: null
      })
    })

    it('shows the error of a bug, left to the error handler', async () => {
      vi.stubGlobal('FileReader', BrokenFileReader)
      const { wrapper, importModal } = await openImportModal()
      const errorHandler = vi.fn()
      wrapper.vm.$.appContext.config.errorHandler = errorHandler

      await importModal().vm.$emit('confirm', buildFormData(), 'file')
      await flushPromises()

      expect(importModal().props('isError')).toBe(true)
      expect(errorHandler).toHaveBeenCalledWith(
        expect.any(TypeError),
        expect.anything(),
        expect.anything()
      )
    })
  })
})
