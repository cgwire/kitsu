import { flushPromises, shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

import ClientAccessSettings from '@/components/pages/production/ClientAccessSettings.vue'
import ProductionClients from '@/components/pages/production/ProductionClients.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

import { buildRefusal } from '../../fixtures/refusal'
import { recordUnhandledRejections } from '../../fixtures/unhandled-rejections'

const iso = date => date.toISOString().slice(0, 19)
const inOneHour = () => iso(new Date(Date.now() + 3600 * 1000))

const mountClients = async ({
  config = {},
  enabled = true,
  responses = {},
  production = { id: 'prod-1' },
  getters = {},
  stubs = {}
} = {}) => {
  const store = createStore({
    getters: {
      currentProduction: () => production,
      mainConfig: () => ({ preview_accounts_enabled: enabled }),
      ...getters
    }
  })
  store.dispatch = vi.fn(async name => {
    const response = responses[name]
    return typeof response === 'function' ? response() : (response ?? null)
  })
  const wrapper = shallowMount(ProductionClients, {
    global: {
      config,
      plugins: [store],
      mocks: { $t: (k, p) => k + (p?.time || '') },
      // The client access sections live in this child: render it for real
      stubs: { ClientAccessSettings: false, ...stubs }
    }
  })
  await flushPromises()
  return { wrapper, store }
}

const account = (until = null) => ({
  id: 'a1',
  email: 'preview@example.com',
  preview_open_until: until
})

const hold = () => {
  const held = {}
  held.promise = new Promise((resolve, reject) => {
    held.resolve = resolve
    held.reject = reject
  })
  return held
}

describe('ProductionClients', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('shows create button when no account', async () => {
    const { wrapper } = await mountClients()
    expect(wrapper.find('.create-button').exists()).toBe(true)
  })

  it('shows password once after creation', async () => {
    const { wrapper, store } = await mountClients({
      responses: { createPreviewAccount: { ...account(), password: 'abc' } }
    })
    store.dispatch.mockImplementation(async name =>
      name === 'createPreviewAccount'
        ? { ...account(), password: 'abc' }
        : account()
    )
    wrapper.findComponent('.create-button').vm.$emit('click')
    await flushPromises()
    expect(wrapper.findComponent('.password-value').props('modelValue')).toBe('abc')
    expect(wrapper.find('.copy-password').exists()).toBe(true)
    expect(store.dispatch).toHaveBeenCalledWith('getPreviewAccount', 'prod-1')

    wrapper.findComponent('.open-button').vm.$emit('click')
    await flushPromises()
    expect(wrapper.find('.password-value').exists()).toBe(false)
  })

  it('shows open until time and block button when open', async () => {
    const { wrapper } = await mountClients({
      responses: { getPreviewAccount: account(inOneHour()) }
    })
    expect(wrapper.find('.state-tag').text()).toContain('productions.clients.open_until')
    expect(wrapper.findComponent('.block-button').exists()).toBe(true)
  })

  it('flips to blocked once the window expires', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const { wrapper } = await mountClients({
      responses: { getPreviewAccount: account(inOneHour()) }
    })
    expect(wrapper.find('.state-tag').text()).toContain('productions.clients.open_until')
    vi.advanceTimersByTime(61 * 60 * 1000)
    await nextTick()
    expect(wrapper.find('.state-tag').text()).toBe('productions.clients.blocked')
    expect(wrapper.findComponent('.block-button').exists()).toBe(false)
  })

  it('keeps the create button from a failed account load', async () => {
    const error = buildRefusal(502)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountClients({
      responses: {
        getPreviewAccount: () => {
          throw error
        }
      }
    })
    expect(consoleError).toHaveBeenCalledWith(error)
    expect(wrapper.find('.preview .error').exists()).toBe(true)
    expect(wrapper.findComponent('.create-button').exists()).toBe(false)
  })

  it('shows blocked when the window is past', async () => {
    const { wrapper } = await mountClients({
      responses: { getPreviewAccount: account('2000-01-01T00:00:00') }
    })
    expect(wrapper.find('.state-tag').text()).toBe('productions.clients.blocked')
    expect(wrapper.findComponent('.block-button').exists()).toBe(false)
  })

  it('copies the email with an icon button', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
    const { wrapper } = await mountClients({
      responses: { getPreviewAccount: account('2000-01-01T00:00:00') }
    })
    expect(wrapper.findComponent('.email').props('modelValue')).toBe(
      account('2000-01-01T00:00:00').email
    )
    await wrapper.find('.copy-email').trigger('click')
    expect(writeText).toHaveBeenCalledWith(account('2000-01-01T00:00:00').email)
  })

  it('open and block dispatch setPreviewAccountOpen', async () => {
    const { wrapper, store } = await mountClients({
      responses: { getPreviewAccount: account(inOneHour()) }
    })
    wrapper.findComponent('.open-button').vm.$emit('click')
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('setPreviewAccountOpen', {
      productionId: 'prod-1',
      isOpen: true
    })
    wrapper.findComponent('.block-button').vm.$emit('click')
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('setPreviewAccountOpen', {
      productionId: 'prod-1',
      isOpen: false
    })
  })

  it('delete asks confirmation before dispatching', async () => {
    const { wrapper, store } = await mountClients({
      responses: { getPreviewAccount: account() }
    })
    wrapper.findComponent('.delete-button').vm.$emit('click')
    await flushPromises()
    expect(store.dispatch).not.toHaveBeenCalledWith(
      'deletePreviewAccount',
      'prod-1'
    )
    expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(true)
    wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('deletePreviewAccount', 'prod-1')
  })

  it('shows disabled explanation when preview_accounts_enabled is false', async () => {
    const { wrapper } = await mountClients({ enabled: false })
    expect(wrapper.find('.unavailable').exists()).toBe(true)
    expect(wrapper.findAllComponents(ButtonSimple)).toHaveLength(0)
  })

  // App.vue reads the config while the page loads.
  describe('config coming late', () => {
    const mountBeforeConfig = async ({ getters = {}, ...options } = {}) => {
      const enabled = ref(false)
      const mounted = await mountClients({
        getters: {
          mainConfig: () => ({ preview_accounts_enabled: enabled.value }),
          ...getters
        },
        ...options
      })
      return { ...mounted, enabled }
    }

    const accountReads = store =>
      store.dispatch.mock.calls.filter(([name]) => name === 'getPreviewAccount')

    it('reads the account once the config enables preview accounts', async () => {
      const { wrapper, enabled } = await mountBeforeConfig({
        responses: { getPreviewAccount: account() }
      })
      expect(wrapper.find('.unavailable').exists()).toBe(true)
      enabled.value = true
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(true)
    })

    it('keeps the refusal of a save sent before the config came', async () => {
      const edit = hold()
      const error = buildRefusal(502)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store, enabled } = await mountBeforeConfig({
        stubs: { Checkbox: false }
      })
      store.dispatch.mockImplementation(async name =>
        name === 'editProduction' ? edit.promise : null
      )
      const isolation = () => wrapper.find('.isolation input')
      await isolation().setChecked(true)
      await flushPromises()
      enabled.value = true
      await flushPromises()
      edit.reject(error)
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(isolation().element.checked).toBe(false)
      expect(wrapper.find('.save-error').exists()).toBe(true)
    })

    it('loads the team once', async () => {
      const { store, enabled } = await mountBeforeConfig()
      enabled.value = true
      await flushPromises()
      expect(
        store.dispatch.mock.calls.filter(
          ([name]) => name === 'loadProductionTeam'
        )
      ).toHaveLength(1)
    })

    it('reads the account once when the production comes with it', async () => {
      const production = ref(null)
      const { store, enabled } = await mountBeforeConfig({
        getters: { currentProduction: () => production.value }
      })
      production.value = { id: 'prod-1' }
      enabled.value = true
      await flushPromises()
      expect(accountReads(store)).toEqual([['getPreviewAccount', 'prod-1']])
    })

    it('reads no account without a production', async () => {
      const { store, enabled } = await mountBeforeConfig({ production: null })
      enabled.value = true
      await flushPromises()
      expect(accountReads(store)).toEqual([])
    })

    it('reads no account when the config turns preview accounts off', async () => {
      const { store, enabled } = await mountBeforeConfig()
      enabled.value = true
      await flushPromises()
      enabled.value = false
      await flushPromises()
      expect(accountReads(store)).toEqual([['getPreviewAccount', 'prod-1']])
    })
  })

  it('isolation toggle dispatches editProduction with is_clients_isolated', async () => {
    const { wrapper, store } = await mountClients()
    wrapper.findComponent(Checkbox).vm.$emit('change', true)
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('editProduction', {
      id: 'prod-1',
      is_clients_isolated: true
    })
  })

  it('shows a save error when editProduction fails', async () => {
    const { wrapper, store } = await mountClients()
    const error = buildRefusal(502)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    store.dispatch.mockRejectedValue(error)
    wrapper.findComponent(Checkbox).vm.$emit('change', true)
    await flushPromises()
    expect(consoleError).toHaveBeenCalledWith(error)
    expect(wrapper.find('.save-error').exists()).toBe(true)
    expect(wrapper.find('.preview .error').exists()).toBe(false)
  })

  // The studio default of the statuses sends one save per status.
  it('keeps the saving state until the last save of the load ends', async () => {
    const first = hold()
    const second = hold()
    const edits = [first, second]
    const { wrapper, store } = await mountClients()
    store.dispatch.mockImplementation(async name =>
      name === 'editProduction' ? edits.shift().promise : null
    )
    const isSaving = () =>
      wrapper.findComponent(ClientAccessSettings).props('isSaving')
    wrapper.findComponent('.access-stats').vm.$emit('change', false)
    await flushPromises()
    wrapper.findComponent('.access-task-list').vm.$emit('change', false)
    await flushPromises()
    first.resolve()
    await flushPromises()
    expect(isSaving()).toBe(true)
    second.resolve()
    await flushPromises()
    expect(isSaving()).toBe(false)
  })

  it('renders the other sections when preview accounts are disabled', async () => {
    const { wrapper } = await mountClients({ enabled: false })
    expect(wrapper.find('.isolation').exists()).toBe(true)
    expect(wrapper.find('.statuses').exists()).toBe(true)
    expect(wrapper.find('.metadata').exists()).toBe(true)
    expect(wrapper.find('.team-clients').exists()).toBe(true)
  })

  it('shows an override equal to the studio value as the default', async () => {
    const { wrapper } = await mountClients({
      production: {
        id: 'prod-1',
        task_statuses_link: { s1: { priority: 1, is_client_allowed: true } }
      },
      getters: {
        productionTaskStatuses: () => [
          { id: 's1', name: 'Valid', priority: 5, is_client_allowed: true }
        ]
      }
    })
    expect(wrapper.find('.status-item').classes()).not.toContain(
      'is-overridden'
    )
    expect(wrapper.find('.statuses-reset').exists()).toBe(false)
  })

  it('lists every production status with its effective client value', async () => {
    const { wrapper, store } = await mountClients({
      production: {
        id: 'prod-1',
        task_statuses_link: {
          s1: { priority: 2, is_client_allowed: true },
          s2: { priority: 1, is_client_allowed: null }
        }
      },
      getters: {
        productionTaskStatuses: () => [
          { id: 's1', name: 'Todo', priority: 5, is_client_allowed: false },
          { id: 's2', name: 'Valid', priority: 5, is_client_allowed: true }
        ]
      }
    })
    const items = wrapper.findAll('.status-item')
    expect(items).toHaveLength(2)
    // Production order: s2 has the lower production priority
    expect(items[0].findComponent(ValidationTag).props('task')).toEqual({
      task_status_id: 's2'
    })
    const [valid, todo] = items
    expect(valid.findComponent('.status-client-allowed').props('modelValue')).toBe(true)
    expect(valid.classes()).not.toContain('is-overridden')
    expect(wrapper.find('.statuses-reset').exists()).toBe(true)
    expect(todo.findComponent('.status-client-allowed').props('modelValue')).toBe(true)
    expect(todo.classes()).toContain('is-overridden')

    // Back to the studio value (false) clears the override
    todo.findComponent('.status-client-allowed').vm.$emit('change', false)
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('setTaskStatusClientAllowed', {
      taskStatusId: 's1',
      isClientAllowed: null
    })
    // Away from the studio value (true) sets it for the production
    valid.findComponent('.status-client-allowed').vm.$emit('change', false)
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('setTaskStatusClientAllowed', {
      taskStatusId: 's2',
      isClientAllowed: false
    })
    store.dispatch.mockClear()
    await wrapper.find('.statuses-reset').trigger('click')
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('setTaskStatusClientAllowed', {
      taskStatusId: 's1',
      isClientAllowed: null
    })
    // Statuses already on the studio value are not sent again
    expect(store.dispatch).not.toHaveBeenCalledWith(
      'setTaskStatusClientAllowed',
      { taskStatusId: 's2', isClientAllowed: null }
    )
  })

  it('metadata toggle sends the full descriptor', async () => {
    const descriptor = {
      id: 'd1',
      name: 'Notes',
      entity_type: 'Asset',
      data_type: 'list',
      choices: ['a', 'b'],
      departments: [],
      for_client: false
    }
    const { wrapper, store } = await mountClients({
      getters: { assetMetadataDescriptors: () => [descriptor] }
    })
    wrapper
      .findAllComponents(Checkbox)
      .find(c => c.props('label').startsWith('Notes'))
      .vm.$emit('change', true)
    await flushPromises()
    expect(store.dispatch).toHaveBeenCalledWith('addMetadataDescriptor', {
      ...descriptor,
      values: descriptor.choices,
      for_client: true
    })
  })

  it('team clients skips ids missing from personMap', async () => {
    const { wrapper } = await mountClients({
      production: { id: 'prod-1', team: ['c1', 'preview-1', 'a1'] },
      getters: {
        personMap: () =>
          new Map([
            ['c1', { id: 'c1', full_name: 'Cli', role: 'client' }],
            ['a1', { id: 'a1', full_name: 'Art', role: 'client' }]
          ]),
        productionTeamRoles: () => ({ a1: 'user' })
      }
    })
    const rows = wrapper.findAll('.team-client')
    expect(rows).toHaveLength(1)
    expect(rows[0].findComponent(PeopleName).props('person').full_name).toBe(
      'Cli'
    )
  })

  it('keeps the delete modal open on failure', async () => {
    const { wrapper, store } = await mountClients({
      responses: { getPreviewAccount: account() }
    })
    const error = buildRefusal(502)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    wrapper.findComponent('.delete-button').vm.$emit('click')
    store.dispatch.mockImplementation(async name => {
      if (name === 'deletePreviewAccount') throw error
      return account()
    })
    wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
    await flushPromises()
    expect(consoleError).toHaveBeenCalledWith(error)
    expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(true)
    expect(wrapper.findComponent(ConfirmModal).props('isError')).toBe(true)
  })

  // Another session may make an account between the deletion and its read
  it('closes the delete confirmation once Zou accepts the deletion', async () => {
    const { wrapper } = await mountClients({
      responses: { getPreviewAccount: account(), deletePreviewAccount: null }
    })
    wrapper.findComponent('.delete-button').vm.$emit('click')
    await flushPromises()
    wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
    await flushPromises()
    expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
    expect(wrapper.find('.account').exists()).toBe(true)
  })

  // Zou answers an action with the account it leaves, and the answer of a
  // creation is the only one to carry the password.
  describe('action done, read refused', () => {
    const error = buildRefusal(502)
    let consoleError

    beforeEach(() => {
      consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    const mountWithRefusedRead = async actions => {
      const mounted = await mountClients({
        responses: { getPreviewAccount: account() }
      })
      mounted.store.dispatch.mockImplementation(async name => {
        if (name === 'getPreviewAccount') throw error
        return actions[name]()
      })
      return mounted
    }

    it('shows the password of a creation', async () => {
      const { wrapper } = await mountWithRefusedRead({
        createPreviewAccount: () => ({
          ...account(),
          email: 'new@example.com',
          password: 'secret'
        })
      })
      wrapper.findComponent('.regenerate-button').vm.$emit('click')
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(wrapper.findComponent('.email').props('modelValue')).toBe(
        'new@example.com'
      )
      expect(
        wrapper.findComponent('.password-value').props('modelValue')
      ).toBe('secret')
      expect(wrapper.find('.preview .error').exists()).toBe(true)
    })

    it('closes the delete confirmation', async () => {
      const { wrapper } = await mountWithRefusedRead({
        deletePreviewAccount: () => null
      })
      wrapper.findComponent('.delete-button').vm.$emit('click')
      await flushPromises()
      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
      expect(wrapper.find('.account').exists()).toBe(false)
      expect(wrapper.find('.preview .error').exists()).toBe(true)
    })
  })

  it('keeps the buttons disabled until the read after an action lands', async () => {
    const reread = hold()
    const { wrapper, store } = await mountClients({
      responses: { getPreviewAccount: account() }
    })
    store.dispatch.mockImplementation(async name =>
      name === 'getPreviewAccount' ? reread.promise : account(inOneHour())
    )
    wrapper.findComponent('.open-button').vm.$emit('click')
    await flushPromises()
    expect(wrapper.findComponent('.open-button').props('disabled')).toBe(true)
    reread.resolve(account(inOneHour()))
    await flushPromises()
    expect(wrapper.findComponent('.open-button').props('disabled')).toBe(false)
  })

  it('keeps the account buttons disabled while an action runs', async () => {
    const opened = hold()
    const { wrapper } = await mountClients({
      responses: {
        getPreviewAccount: account(inOneHour()),
        setPreviewAccountOpen: () => opened.promise
      }
    })
    const disabled = () =>
      ['.open-button', '.block-button', '.regenerate-button', '.delete-button']
        .map(name => wrapper.findComponent(name).props('disabled'))
    expect(disabled()).toEqual([false, false, false, false])
    wrapper.findComponent('.open-button').vm.$emit('click')
    await flushPromises()
    expect(disabled()).toEqual([true, true, true, true])
    opened.resolve(account(inOneHour()))
    await flushPromises()
    expect(disabled()).toEqual([false, false, false, false])
  })

  // The loading look only stops the mouse: Enter and Space still reach it
  it('keeps the create button disabled while a creation runs', async () => {
    const created = hold()
    const { wrapper, store } = await mountClients()
    store.dispatch.mockImplementation(async name =>
      name === 'createPreviewAccount' ? created.promise : account()
    )
    const createButton = () => wrapper.findComponent('.create-button')
    expect(createButton().props('disabled')).toBe(false)
    createButton().vm.$emit('click')
    await flushPromises()
    expect(createButton().props()).toMatchObject({
      isLoading: true,
      disabled: true
    })
    created.resolve({ ...account(), password: 'secret' })
    await flushPromises()
    expect(createButton().exists()).toBe(false)
  })

  it('shows no error in the delete confirmation while the deletion runs', async () => {
    const deleted = hold()
    const { wrapper } = await mountClients({
      responses: {
        getPreviewAccount: account(),
        deletePreviewAccount: () => deleted.promise
      }
    })
    wrapper.findComponent('.delete-button').vm.$emit('click')
    await flushPromises()
    wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
    await flushPromises()
    expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
      active: true,
      isLoading: true,
      isError: false
    })
  })

  it('opens the delete confirmation again without its last refusal', async () => {
    const { wrapper, store } = await mountClients({
      responses: { getPreviewAccount: account() }
    })
    const error = buildRefusal(502)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    store.dispatch.mockImplementation(async name => {
      if (name === 'deletePreviewAccount') throw error
      return account()
    })
    wrapper.findComponent('.delete-button').vm.$emit('click')
    await flushPromises()
    wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
    await flushPromises()
    wrapper.findComponent(ConfirmModal).vm.$emit('cancel')
    await flushPromises()
    expect(wrapper.find('.preview .error').exists()).toBe(true)
    wrapper.findComponent('.delete-button').vm.$emit('click')
    await flushPromises()
    expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
      active: true,
      isError: false
    })
  })

  it('logs a team load Zou refuses', async () => {
    const error = buildRefusal(502)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const rejections = await recordUnhandledRejections(() =>
      mountClients({
        responses: { loadProductionTeam: () => Promise.reject(error) }
      })
    )
    expect(rejections).toEqual([])
    expect(consoleError.mock.calls).toEqual([[error]])
  })

  // The settings page stays mounted when the top bar leads to the same tab of
  // another production.
  describe('production switch', () => {
    it('drops the account error of the production left', async () => {
      const production = ref({ id: 'prod-1' })
      const error = buildRefusal(502)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper } = await mountClients({
        getters: { currentProduction: () => production.value },
        responses: {
          getPreviewAccount: () => {
            if (production.value.id === 'prod-1') throw error
            return null
          }
        }
      })
      expect(wrapper.find('.preview .error').exists()).toBe(true)
      production.value = { id: 'prod-2' }
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(wrapper.find('.preview .error').exists()).toBe(false)
      expect(wrapper.findComponent('.create-button').exists()).toBe(true)
    })

    it('hides the account of the production left while the next one is read', async () => {
      const production = ref({ id: 'prod-1' })
      const next = hold()
      const { wrapper } = await mountClients({
        getters: { currentProduction: () => production.value },
        responses: {
          getPreviewAccount: () =>
            production.value.id === 'prod-1' ? account() : next.promise
        }
      })
      expect(wrapper.find('.account').exists()).toBe(true)
      production.value = { id: 'prod-2' }
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(false)
      expect(wrapper.findComponent('.create-button').exists()).toBe(false)
    })

    it('hides the account error of the production left while the next one is read', async () => {
      const production = ref({ id: 'prod-1' })
      const next = hold()
      const error = buildRefusal(502)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper } = await mountClients({
        getters: { currentProduction: () => production.value },
        responses: {
          getPreviewAccount: () => {
            if (production.value.id === 'prod-1') throw error
            return next.promise
          }
        }
      })
      expect(wrapper.find('.preview .error').exists()).toBe(true)
      production.value = { id: 'prod-2' }
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(wrapper.find('.preview .error').exists()).toBe(false)
    })

    it('drops the password shown on the production left', async () => {
      const production = ref({ id: 'prod-1' })
      const { wrapper } = await mountClients({
        getters: { currentProduction: () => production.value },
        responses: {
          getPreviewAccount: account(),
          createPreviewAccount: { ...account(), password: 'secret' }
        }
      })
      wrapper.findComponent('.regenerate-button').vm.$emit('click')
      await flushPromises()
      expect(wrapper.find('.password-value').exists()).toBe(true)
      production.value = { id: 'prod-2' }
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(true)
      expect(wrapper.find('.password-value').exists()).toBe(false)
    })

    it('drops the save error of the production left', async () => {
      const production = ref({ id: 'prod-1' })
      const { wrapper, store } = await mountClients({
        getters: { currentProduction: () => production.value }
      })
      const error = buildRefusal(502)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      store.dispatch.mockRejectedValueOnce(error)
      wrapper.findComponent(Checkbox).vm.$emit('change', true)
      await flushPromises()
      expect(wrapper.find('.save-error').exists()).toBe(true)
      production.value = { id: 'prod-2' }
      await flushPromises()
      expect(wrapper.find('.save-error').exists()).toBe(false)
    })

    // The account read of the production left may answer after the one of
    // the production shown.
    const switchDuringAccountReads = async () => {
      const production = ref({ id: 'prod-1' })
      const pending = {}
      const { wrapper } = await mountClients({
        getters: { currentProduction: () => production.value },
        responses: {
          getPreviewAccount: () =>
            new Promise((resolve, reject) => {
              pending[production.value.id] = { resolve, reject }
            })
        }
      })
      production.value = { id: 'prod-2' }
      await flushPromises()
      return { wrapper, pending }
    }

    it('keeps out the account of the production left', async () => {
      const { wrapper, pending } = await switchDuringAccountReads()
      pending['prod-2'].resolve(null)
      await flushPromises()
      pending['prod-1'].resolve(account())
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(false)
      expect(wrapper.findComponent('.create-button').exists()).toBe(true)
    })

    it('keeps out the error of the production left', async () => {
      const { wrapper, pending } = await switchDuringAccountReads()
      pending['prod-2'].resolve(null)
      await flushPromises()
      const error = buildRefusal(502)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      pending['prod-1'].reject(error)
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(wrapper.find('.preview .error').exists()).toBe(false)
      expect(wrapper.findComponent('.create-button').exists()).toBe(true)
    })

    it('waits for the account of the production shown', async () => {
      const { wrapper, pending } = await switchDuringAccountReads()
      pending['prod-1'].resolve(null)
      await flushPromises()
      expect(wrapper.findComponent('.create-button').exists()).toBe(false)
      pending['prod-2'].resolve(account())
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(true)
    })

    // Back on the production left, its first read may answer after the
    // switch back.
    const roundTripDuringAccountReads = async () => {
      const production = ref({ id: 'prod-1' })
      const pending = []
      const { wrapper } = await mountClients({
        getters: { currentProduction: () => production.value },
        responses: {
          getPreviewAccount: () =>
            new Promise((resolve, reject) => {
              pending.push({ resolve, reject })
            })
        }
      })
      production.value = { id: 'prod-2' }
      await flushPromises()
      production.value = { id: 'prod-1' }
      await flushPromises()
      const [first, , back] = pending
      return { wrapper, first, back }
    }

    it('waits for the account read on the way back', async () => {
      const { wrapper, first, back } = await roundTripDuringAccountReads()
      first.resolve(null)
      await flushPromises()
      expect(wrapper.findComponent('.create-button').exists()).toBe(false)
      back.resolve(account())
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(true)
    })

    it('keeps out the account read before a round trip', async () => {
      const { wrapper, first, back } = await roundTripDuringAccountReads()
      back.resolve(null)
      await flushPromises()
      first.resolve(account())
      await flushPromises()
      expect(wrapper.find('.account').exists()).toBe(false)
      expect(wrapper.findComponent('.create-button').exists()).toBe(true)
    })

    it('keeps out the account error before a round trip', async () => {
      const { wrapper, first, back } = await roundTripDuringAccountReads()
      back.resolve(null)
      await flushPromises()
      const error = buildRefusal(502)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      first.reject(error)
      await flushPromises()
      expect(consoleError.mock.calls).toEqual([[error]])
      expect(wrapper.find('.preview .error').exists()).toBe(false)
      expect(wrapper.findComponent('.create-button').exists()).toBe(true)
    })

    // An action on the account of the production left may answer after the
    // switch.
    describe('account actions', () => {
      const two = { ...account(), id: 'a2', email: 'two@example.com' }

      const mountForActions = async ({ shown = null, read, actions = {} }) => {
        const production = ref({ id: 'prod-1' })
        const { wrapper, store } = await mountClients({
          getters: { currentProduction: () => production.value },
          responses: { getPreviewAccount: shown }
        })
        store.dispatch.mockClear()
        store.dispatch.mockImplementation(async (name, payload) => {
          if (name === 'getPreviewAccount') return read(payload)
          return actions[name] ? actions[name]() : null
        })
        const switchProduction = async () => {
          production.value = { id: 'prod-2' }
          await flushPromises()
        }
        const roundTrip = async () => {
          await switchProduction()
          production.value = { id: 'prod-1' }
          await flushPromises()
        }
        return { wrapper, store, switchProduction, roundTrip }
      }

      it('keeps out the password of an account created for it', async () => {
        const created = hold()
        const { wrapper, store, switchProduction } = await mountForActions({
          read: id => (id === 'prod-2' ? two : account()),
          actions: { createPreviewAccount: () => created.promise }
        })
        wrapper.findComponent('.create-button').vm.$emit('click')
        await flushPromises()
        await switchProduction()
        created.resolve({ ...account(), password: 'secret' })
        await flushPromises()
        expect(wrapper.findComponent('.email').props('modelValue')).toBe(
          'two@example.com'
        )
        expect(wrapper.findComponent('.password-value').exists()).toBe(false)
        expect(
          store.dispatch.mock.calls.filter(
            ([name]) => name === 'getPreviewAccount'
          )
        ).toEqual([['getPreviewAccount', 'prod-2']])
      })

      it('keeps out its account read after a creation', async () => {
        const reread = hold()
        const { wrapper, switchProduction } = await mountForActions({
          read: id => (id === 'prod-2' ? two : reread.promise),
          actions: {
            createPreviewAccount: () => ({ ...account(), password: 'secret' })
          }
        })
        wrapper.findComponent('.create-button').vm.$emit('click')
        await flushPromises()
        await switchProduction()
        reread.resolve(account())
        await flushPromises()
        expect(wrapper.findComponent('.email').props('modelValue')).toBe(
          'two@example.com'
        )
        expect(wrapper.findComponent('.password-value').exists()).toBe(false)
      })

      it('keeps out the error of an action on it', async () => {
        const opened = hold()
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, switchProduction } = await mountForActions({
          shown: account(),
          read: () => null,
          actions: { setPreviewAccountOpen: () => opened.promise }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await switchProduction()
        opened.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.preview .error').exists()).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      it('keeps the spinner of an action on the production shown', async () => {
        const opened = hold()
        const created = hold()
        const { wrapper, switchProduction } = await mountForActions({
          shown: account(),
          read: () => null,
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            createPreviewAccount: () => created.promise
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await switchProduction()
        const createButton = wrapper.findComponent('.create-button')
        expect(createButton.props('isLoading')).toBe(false)
        createButton.vm.$emit('click')
        await flushPromises()
        opened.resolve(null)
        await flushPromises()
        expect(
          wrapper.findComponent('.create-button').props('isLoading')
        ).toBe(true)
      })

      it('closes its delete confirmation', async () => {
        const deleted = hold()
        const { wrapper, store, switchProduction } = await mountForActions({
          shown: account(),
          read: () => two,
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await switchProduction()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        deleted.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(true)
        expect(
          store.dispatch.mock.calls.filter(
            ([name]) => name === 'deletePreviewAccount'
          )
        ).toEqual([['deletePreviewAccount', 'prod-1']])
      })

      it('keeps a password made after a round trip', async () => {
        const opened = hold()
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => account(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            createPreviewAccount: () => ({ ...account(), password: 'secret' })
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.regenerate-button').vm.$emit('click')
        await flushPromises()
        opened.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent('.password-value').exists()).toBe(true)
      })

      it('keeps out the account read of an action before a round trip', async () => {
        const reread = hold()
        const reads = [reread.promise]
        const fresh = { ...account(), email: 'fresh@example.com' }
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift() ?? fresh
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        reread.resolve(account())
        await flushPromises()
        expect(wrapper.findComponent('.email').props('modelValue')).toBe(
          'fresh@example.com'
        )
      })

      it('keeps out the error of an action before a round trip', async () => {
        const opened = hold()
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => account(),
          actions: { setPreviewAccountOpen: () => opened.promise }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        opened.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.preview .error').exists()).toBe(false)
      })

      it('reads the account again when an action lands after a round trip', async () => {
        const deleted = hold()
        let isDeleted = false
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => (isDeleted ? null : account()),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        expect(wrapper.find('.account').exists()).toBe(true)
        isDeleted = true
        deleted.resolve(null)
        await flushPromises()
        expect(wrapper.find('.account').exists()).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      // Reads of the account may answer out of order: Zou may read it
      // before an action in flight is applied.
      it('keeps the last account read sent when an older one answers last', async () => {
        const deleted = hold()
        const wayBack = hold()
        const reads = [null, wayBack.promise, null]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        deleted.resolve(null)
        await flushPromises()
        wayBack.resolve(account())
        await flushPromises()
        expect(wrapper.find('.account').exists()).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      it('keeps the read of an action over an older one it follows', async () => {
        const firstOpen = hold()
        const secondOpen = hold()
        const lateRead = hold()
        const opened = account(inOneHour())
        const opens = [firstOpen.promise, secondOpen.promise]
        const reads = [account(), account(), lateRead.promise, opened]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opens.shift() }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        firstOpen.resolve(null)
        await flushPromises()
        secondOpen.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent('.block-button').exists()).toBe(true)
        lateRead.resolve(account())
        await flushPromises()
        expect(wrapper.findComponent('.block-button').exists()).toBe(true)
      })

      it('keeps out the read of an action once a later one landed', async () => {
        const firstOpen = hold()
        const secondOpen = hold()
        const staleRead = hold()
        const opened = account(inOneHour())
        const opens = [firstOpen.promise, secondOpen.promise]
        const reads = [account(), account(), staleRead.promise, opened]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opens.shift() }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        secondOpen.resolve(null)
        await flushPromises()
        firstOpen.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent('.block-button').exists()).toBe(true)
        staleRead.resolve(account())
        await flushPromises()
        expect(wrapper.findComponent('.block-button').exists()).toBe(true)
      })

      it('keeps out the error of an older account read', async () => {
        const deleted = hold()
        const wayBack = hold()
        const reads = [null, wayBack.promise, null]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        deleted.resolve(null)
        await flushPromises()
        wayBack.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.preview .error').exists()).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      it('leaves the delete confirmation open while its read was running', async () => {
        const deleteRead = hold()
        const { wrapper, switchProduction } = await mountForActions({
          shown: account(),
          read: id => (id === 'prod-2' ? two : deleteRead.promise)
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await switchProduction()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        deleteRead.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(true)
      })

      it('shows the answer of an action before a round trip when its read is refused', async () => {
        const deleted = hold()
        const reread = hold()
        const reads = [account(), account(), reread.promise]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        deleted.resolve(null)
        await flushPromises()
        reread.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.account').exists()).toBe(false)
        expect(wrapper.find('.preview .error').exists()).toBe(true)
      })

      it('closes its delete confirmation when a later read overtakes its own', async () => {
        const opened = hold()
        const deleted = hold()
        const deleteRead = hold()
        const reads = [account(), account(), deleteRead.promise, null]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            deletePreviewAccount: () => deleted.promise
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        deleted.resolve(null)
        await flushPromises()
        opened.resolve(null)
        await flushPromises()
        deleteRead.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
        expect(wrapper.find('.preview .error').exists()).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      it('keeps the error of an older read out of a delete confirmation not sent', async () => {
        const opened = hold()
        const staleRead = hold()
        const reads = [null, account(), staleRead.promise]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opened.promise }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        opened.resolve(account(inOneHour()))
        await flushPromises()
        staleRead.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isError: false
        })
        wrapper.findComponent(ConfirmModal).vm.$emit('cancel')
        await flushPromises()
        expect(wrapper.find('.preview .error').exists()).toBe(true)
      })

      it('keeps the error of an older read out of a delete confirmation still running', async () => {
        const opened = hold()
        const deleted = hold()
        const staleRead = hold()
        const reads = [null, account(), staleRead.promise, null]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            deletePreviewAccount: () => deleted.promise
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        opened.resolve(account(inOneHour()))
        await flushPromises()
        staleRead.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isLoading: true,
          isError: false
        })
        deleted.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
      })

      it('keeps the refusal of its deletion in the confirmation once a later read lands', async () => {
        const opened = hold()
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => account(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            deletePreviewAccount: () => Promise.reject(error)
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        opened.resolve(account())
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isError: true
        })
      })

      it('closes a delete confirmation opened again once the deletion before a round trip lands', async () => {
        const deleted = hold()
        let isDeleted = false
        const { wrapper, store, roundTrip } = await mountForActions({
          shown: account(),
          read: () => (isDeleted ? null : account()),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        isDeleted = true
        deleted.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
        expect(
          store.dispatch.mock.calls.filter(
            ([name]) => name === 'deletePreviewAccount'
          )
        ).toHaveLength(1)
      })

      it('closes a delete confirmation still running once the deletion before a round trip lands', async () => {
        const firstDelete = hold()
        const secondDelete = hold()
        const deletes = [firstDelete.promise, secondDelete.promise]
        let isDeleted = false
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => (isDeleted ? null : account()),
          actions: { deletePreviewAccount: () => deletes.shift() }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        isDeleted = true
        firstDelete.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
        secondDelete.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      it('keeps the buttons waiting for the last account read sent', async () => {
        const firstOpen = hold()
        const secondOpen = hold()
        const ownRead = hold()
        const lateRead = hold()
        const opens = [firstOpen.promise, secondOpen.promise]
        const reads = [account(), account(), ownRead.promise, lateRead.promise]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opens.shift() }
        })
        const openButton = () => wrapper.findComponent('.open-button')
        openButton().vm.$emit('click')
        await flushPromises()
        await roundTrip()
        openButton().vm.$emit('click')
        await flushPromises()
        secondOpen.resolve(account(inOneHour()))
        await flushPromises()
        firstOpen.resolve(account(inOneHour()))
        await flushPromises()
        ownRead.resolve(account(inOneHour()))
        await flushPromises()
        const disabled = () =>
          ['.open-button', '.regenerate-button', '.delete-button'].map(
            name => wrapper.findComponent(name).props('disabled')
          )
        expect(disabled()).toEqual([true, true, true])
        lateRead.resolve(account(inOneHour()))
        await flushPromises()
        expect(disabled()).toEqual([false, false, false])
        expect(wrapper.findComponent('.block-button').exists()).toBe(true)
      })

      it('keeps the block button waiting for the last account read sent', async () => {
        const firstBlock = hold()
        const secondBlock = hold()
        const ownRead = hold()
        const lateRead = hold()
        const blocks = [firstBlock.promise, secondBlock.promise]
        const open = account(inOneHour())
        const reads = [open, open, ownRead.promise, lateRead.promise]
        const { wrapper, roundTrip } = await mountForActions({
          shown: open,
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => blocks.shift() }
        })
        const blockButton = () => wrapper.findComponent('.block-button')
        blockButton().vm.$emit('click')
        await flushPromises()
        await roundTrip()
        blockButton().vm.$emit('click')
        await flushPromises()
        secondBlock.resolve(account())
        await flushPromises()
        firstBlock.resolve(account())
        await flushPromises()
        ownRead.resolve(account())
        await flushPromises()
        expect(blockButton().props('disabled')).toBe(true)
        lateRead.resolve(account())
        await flushPromises()
        expect(blockButton().exists()).toBe(false)
      })

      it('keeps the create button loading and disabled while an account read runs', async () => {
        const deleted = hold()
        const lateRead = hold()
        const reads = [account(), null, lateRead.promise]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        const createButton = () => wrapper.findComponent('.create-button')
        expect(createButton().props()).toMatchObject({
          isLoading: false,
          disabled: false
        })
        deleted.resolve(null)
        await flushPromises()
        expect(createButton().props()).toMatchObject({
          isLoading: true,
          disabled: true
        })
        lateRead.resolve(null)
        await flushPromises()
        expect(createButton().props()).toMatchObject({
          isLoading: false,
          disabled: false
        })
      })

      it('keeps the delete confirmation loading while an account read runs', async () => {
        const opened = hold()
        const lateRead = hold()
        const reads = [account(), account(), lateRead.promise]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opened.promise }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('isLoading')).toBe(
          false
        )
        opened.resolve(account(inOneHour()))
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('isLoading')).toBe(
          true
        )
        lateRead.resolve(account(inOneHour()))
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isLoading: false
        })
      })

      it('shows the refusal of its deletion while a later read runs', async () => {
        const opened = hold()
        const lateRead = hold()
        const reads = [account(), account(), lateRead.promise]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            deletePreviewAccount: () => Promise.reject(error)
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        opened.resolve(account())
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isLoading: true,
          isError: true
        })
        lateRead.resolve(account())
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isLoading: false,
          isError: true
        })
      })

      // The re-read of an older action, sent after the read of the deletion,
      // is refused first: its fallback shows that action's account with the
      // error, so the account watcher leaves the confirmation open until the
      // read of the deletion lands and ends the deletion.
      it('closes the delete confirmation once Zou accepts the deletion, a later read refused', async () => {
        const opened = hold()
        const deleteRead = hold()
        const staleRead = hold()
        const reads = [
          account(),
          account(),
          deleteRead.promise,
          staleRead.promise
        ]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            deletePreviewAccount: () => null
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        opened.resolve(account(inOneHour()))
        await flushPromises()
        staleRead.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
          active: true,
          isLoading: true,
          isError: false
        })
        deleteRead.resolve(null)
        await flushPromises()
        expect(wrapper.findComponent(ConfirmModal).props('active')).toBe(false)
      })

      it('drops the error of an older account read once a later one lands', async () => {
        const deleted = hold()
        const wayBack = hold()
        const reads = [account(), wayBack.promise, null]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { deletePreviewAccount: () => deleted.promise }
        })
        wrapper.findComponent('.delete-button').vm.$emit('click')
        await flushPromises()
        wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
        await flushPromises()
        await roundTrip()
        wayBack.reject(error)
        await flushPromises()
        expect(wrapper.find('.preview .error').exists()).toBe(true)
        deleted.resolve(null)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.preview .error').exists()).toBe(false)
        expect(wrapper.findComponent('.create-button').exists()).toBe(true)
      })

      it('waits for the last account read to show the create button', async () => {
        const opened = hold()
        const wayBack = hold()
        const lateRead = hold()
        const reads = [account(), wayBack.promise, lateRead.promise]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opened.promise }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        opened.resolve(null)
        await flushPromises()
        wayBack.resolve(account())
        await flushPromises()
        expect(wrapper.findComponent('.create-button').exists()).toBe(false)
        lateRead.resolve(account())
        await flushPromises()
        expect(wrapper.find('.account').exists()).toBe(true)
      })

      it('keeps out the refusal of an action read a later one overtook', async () => {
        const firstOpen = hold()
        const secondOpen = hold()
        const staleRead = hold()
        const opens = [firstOpen.promise, secondOpen.promise]
        const reads = [
          account(),
          account(),
          staleRead.promise,
          account(inOneHour())
        ]
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => reads.shift(),
          actions: { setPreviewAccountOpen: () => opens.shift() }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        secondOpen.resolve(null)
        await flushPromises()
        firstOpen.resolve(null)
        await flushPromises()
        staleRead.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.preview .error').exists()).toBe(false)
        expect(wrapper.findComponent('.block-button').exists()).toBe(true)
      })

      it('keeps a password made after a round trip from a creation before it', async () => {
        const first = hold()
        const creations = [
          first.promise,
          { ...account(), password: 'second' }
        ]
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => account(),
          actions: { createPreviewAccount: () => creations.shift() }
        })
        wrapper.findComponent('.regenerate-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        wrapper.findComponent('.regenerate-button').vm.$emit('click')
        await flushPromises()
        first.resolve({ ...account(), password: 'first' })
        await flushPromises()
        expect(wrapper.findComponent('.password-value').props('modelValue')).toBe(
          'second'
        )
      })

      it('keeps the spinner of an action after a round trip', async () => {
        const opened = hold()
        const created = hold()
        const { wrapper, roundTrip } = await mountForActions({
          shown: account(),
          read: () => account(),
          actions: {
            setPreviewAccountOpen: () => opened.promise,
            createPreviewAccount: () => created.promise
          }
        })
        wrapper.findComponent('.open-button').vm.$emit('click')
        await flushPromises()
        await roundTrip()
        const regenerate = () => wrapper.findComponent('.regenerate-button')
        expect(regenerate().props('disabled')).toBe(false)
        regenerate().vm.$emit('click')
        await flushPromises()
        opened.resolve(null)
        await flushPromises()
        expect(regenerate().props('disabled')).toBe(true)
      })
    })

    // A save of the production left may answer after the switch.
    describe('saves', () => {
      const mountForSaves = async (edits, stubs = {}) => {
        const production = ref({ id: 'prod-1' })
        const { wrapper, store } = await mountClients({
          getters: { currentProduction: () => production.value },
          stubs
        })
        store.dispatch.mockImplementation(async name =>
          name === 'editProduction' ? edits.shift().promise : null
        )
        const switchProduction = async () => {
          production.value = { id: 'prod-2' }
          await flushPromises()
        }
        const roundTrip = async () => {
          await switchProduction()
          production.value = { id: 'prod-1' }
          await flushPromises()
        }
        return { wrapper, switchProduction, roundTrip }
      }

      it('drops a box click still saving on the production left', async () => {
        const edit = hold()
        const { wrapper, switchProduction } = await mountForSaves([edit], {
          Checkbox: false
        })
        const isolation = () => wrapper.find('.isolation input')
        await isolation().setChecked(true)
        await switchProduction()
        expect(isolation().element.checked).toBe(false)
      })

      it('keeps out the save error of the production left', async () => {
        const edit = hold()
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, switchProduction } = await mountForSaves([edit])
        wrapper.findComponent(Checkbox).vm.$emit('change', true)
        await flushPromises()
        await switchProduction()
        const settingsId = () =>
          wrapper.findComponent(ClientAccessSettings).getCurrentComponent().uid
        const mountedId = settingsId()
        edit.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.save-error').exists()).toBe(false)
        expect(settingsId()).toBe(mountedId)
      })

      it('keeps the saving flag of the production shown', async () => {
        const left = hold()
        const shown = hold()
        const { wrapper, switchProduction } = await mountForSaves([left, shown])
        wrapper.findComponent(Checkbox).vm.$emit('change', true)
        await flushPromises()
        await switchProduction()
        const settings = () => wrapper.findComponent(ClientAccessSettings)
        expect(settings().props('isSaving')).toBe(false)
        wrapper.findComponent(Checkbox).vm.$emit('change', false)
        await flushPromises()
        left.resolve()
        await flushPromises()
        expect(settings().props('isSaving')).toBe(true)
      })

      it('counts only the saves of the production shown', async () => {
        const left = hold()
        const first = hold()
        const second = hold()
        const { wrapper, switchProduction } = await mountForSaves([
          left,
          first,
          second
        ])
        const click = async value => {
          wrapper.findComponent(Checkbox).vm.$emit('change', value)
          await flushPromises()
        }
        const isSaving = () =>
          wrapper.findComponent(ClientAccessSettings).props('isSaving')
        await click(true)
        await switchProduction()
        await click(true)
        left.resolve()
        await flushPromises()
        await click(false)
        first.resolve()
        await flushPromises()
        expect(isSaving()).toBe(true)
        second.resolve()
        await flushPromises()
        expect(isSaving()).toBe(false)
      })

      it('keeps out the save error before a round trip', async () => {
        const edit = hold()
        const error = buildRefusal(502)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper, roundTrip } = await mountForSaves([edit])
        wrapper.findComponent(Checkbox).vm.$emit('change', true)
        await flushPromises()
        await roundTrip()
        const settingsId = () =>
          wrapper.findComponent(ClientAccessSettings).getCurrentComponent().uid
        const mountedId = settingsId()
        edit.reject(error)
        await flushPromises()
        expect(consoleError.mock.calls).toEqual([[error]])
        expect(wrapper.find('.save-error').exists()).toBe(false)
        expect(settingsId()).toBe(mountedId)
      })

      it('keeps the saving flag after a round trip', async () => {
        const left = hold()
        const shown = hold()
        const { wrapper, roundTrip } = await mountForSaves([left, shown])
        wrapper.findComponent(Checkbox).vm.$emit('change', true)
        await flushPromises()
        await roundTrip()
        wrapper.findComponent(Checkbox).vm.$emit('change', false)
        await flushPromises()
        left.resolve()
        await flushPromises()
        expect(
          wrapper.findComponent(ClientAccessSettings).props('isSaving')
        ).toBe(true)
      })
    })
  })

  // The API client reports a failed request: anything else is a bug, which
  // must reach Sentry, while the page tells the failure as for a refusal.
  describe('bugs', () => {
    const bug = new TypeError("Cannot read properties of null (reading 'id')")
    const throwBug = () => Promise.reject(bug)
    let consoleError

    beforeEach(() => {
      consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    it('leaves a bug of the team load to Sentry', async () => {
      const rejections = await recordUnhandledRejections(() =>
        mountClients({ responses: { loadProductionTeam: throwBug } })
      )
      expect(rejections).toEqual([bug])
      expect(consoleError).not.toHaveBeenCalled()
    })

    it('leaves a bug of the account load to Sentry', async () => {
      let wrapper
      const rejections = await recordUnhandledRejections(async () => {
        const mounted = await mountClients({
          responses: { getPreviewAccount: throwBug }
        })
        wrapper = mounted.wrapper
      })
      expect(rejections).toEqual([bug])
      expect(consoleError).not.toHaveBeenCalled()
      expect(wrapper.find('.preview .error').exists()).toBe(true)
    })

    it('leaves a bug of an account action to Sentry', async () => {
      const errorHandler = vi.fn()
      const { wrapper } = await mountClients({
        config: { errorHandler },
        responses: {
          getPreviewAccount: account(),
          deletePreviewAccount: throwBug
        }
      })
      wrapper.findComponent('.delete-button').vm.$emit('click')
      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()
      expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([bug])
      expect(consoleError).not.toHaveBeenCalled()
      expect(wrapper.findComponent(ConfirmModal).props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
    })

    it('leaves a bug of a save to Sentry', async () => {
      const errorHandler = vi.fn()
      const { wrapper } = await mountClients({
        config: { errorHandler },
        responses: { editProduction: throwBug }
      })
      const before = wrapper.findComponent('.access-stats')
      before.vm.$emit('change', false)
      await flushPromises()
      expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([bug])
      expect(consoleError).not.toHaveBeenCalled()
      expect(wrapper.find('.save-error').exists()).toBe(true)
      expect(before.exists()).toBe(false)
    })
  })

  describe('client access', () => {
    const flags = [
      ['stats', 'is_client_stats_visible'],
      ['task-list', 'is_client_task_list_visible'],
      ['task-panel', 'is_client_task_panel_visible']
    ]

    it('checks a flag that is null or missing, unchecks only false', async () => {
      const { wrapper } = await mountClients({
        production: {
          id: 'prod-1',
          is_client_stats_visible: null,
          is_client_task_list_visible: false
        }
      })
      const value = name =>
        wrapper.findComponent(`.access-${name}`).props('modelValue')
      expect(value('stats')).toBe(true)
      expect(value('task-list')).toBe(false)
      expect(value('task-panel')).toBe(true)
    })

    it.each(flags)('%s toggle dispatches editProduction', async (name, flag) => {
      const { wrapper, store } = await mountClients()
      wrapper.findComponent(`.access-${name}`).vm.$emit('change', false)
      await flushPromises()
      expect(store.dispatch).toHaveBeenCalledWith('editProduction', {
        id: 'prod-1',
        [flag]: false
      })
    })

    it('lists the task types and dispatches the visibility', async () => {
      const { wrapper, store } = await mountClients({
        production: {
          id: 'prod-1',
          task_type_links: { t2: { is_client_visible: false } }
        },
        getters: {
          productionTaskTypes: () => [
            { id: 't1', name: 'Concept', for_entity: 'Asset' },
            { id: 't2', name: 'Layout', for_entity: 'Shot' }
          ]
        }
      })
      const boxes = wrapper.findAllComponents('.access-task-type')
      expect(boxes).toHaveLength(2)
      expect(boxes[0].props('modelValue')).toBe(true)
      expect(boxes[1].props('modelValue')).toBe(false)
      boxes[1].vm.$emit('change', true)
      await flushPromises()
      expect(store.dispatch).toHaveBeenCalledWith(
        'setTaskTypeClientVisibility',
        { taskTypeId: 't2', isClientVisible: true }
      )
    })

    it('shows the hint only when the task list is off', async () => {
      const on = await mountClients()
      expect(on.wrapper.find('.access-task-list-hint').exists()).toBe(false)
      const off = await mountClients({
        production: { id: 'prod-1', is_client_task_list_visible: false }
      })
      expect(off.wrapper.find('.access-task-list-hint').exists()).toBe(true)
    })

    it('resets the checkbox on a save error', async () => {
      const { wrapper, store } = await mountClients()
      const error = buildRefusal(502)
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      store.dispatch.mockRejectedValue(error)
      const before = wrapper.findComponent('.access-stats')
      before.vm.$emit('change', false)
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(error)
      expect(wrapper.find('.save-error').exists()).toBe(true)
      expect(before.exists()).toBe(false)
    })
  })
})
