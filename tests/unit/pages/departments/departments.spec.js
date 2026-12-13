import { flushPromises, shallowMount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({
    t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key)
  })
}))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import { isRequestFailure, markRequestFailure } from '@/lib/errors'

import DepartmentList from '@/components/lists/DepartmentList.vue'
import Departments from '@/components/pages/Departments.vue'
import DepartmentLinks from '@/components/pages/departments/DepartmentLinks.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const department = { id: 'dep-anim', name: 'Animation', color: '#e74c3c' }
const tablet = { id: 'hw-1', name: 'Tablet' }
const workstation = { id: 'hw-2', name: 'Workstation' }
const monitor = { id: 'hw-3', name: 'Monitor' }
const license = { id: 'sw-1', name: 'Blender' }
const answers = {
  loadDepartments: undefined,
  loadHardwareItems: [tablet],
  loadSoftwareLicenses: [license],
  loadLinkedHardwareItems: { 'dep-anim': [tablet] },
  loadLinkedSoftwareLicenses: { 'dep-anim': [license] }
}

// A refusal as the API client gives it: marked, then reported on its own.
const refusal = () => {
  const err = new Error('Forbidden')
  err.status = 403
  markRequestFailure(err)
  return err
}

const mountPage = async ({
  failures = {},
  tab,
  errorHandler,
  isPending = false
} = {}) => {
  const store = createStore({
    getters: {
      archivedDepartments: () => [],
      departments: () => [department],
      hardwareItems: () => [tablet, workstation, monitor],
      softwareLicenses: () => [license]
    }
  })
  store.dispatch = vi.fn(action => {
    if (isPending) return new Promise(() => {})
    if (failures[action]) return Promise.reject(failures[action])
    // A copy: the page writes its link changes into the answer.
    return Promise.resolve(structuredClone(answers[action]))
  })
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }]
  })
  await router.push({ path: '/departments', query: tab ? { tab } : {} })
  await router.isReady()
  const wrapper = shallowMount(Departments, {
    global: {
      plugins: [store, router],
      stubs: { PanelLayout: false },
      ...(errorHandler ? { config: { errorHandler } } : {})
    }
  })
  await flushPromises()
  return { router, store, wrapper }
}

// A save that settles when the test says so.
const pendingSave = store => {
  const save = {}
  save.promise = new Promise((resolve, reject) => {
    Object.assign(save, { resolve, reject })
  })
  store.dispatch.mockImplementation(() => save.promise)
  return save
}

// One save per call, each settling when the test says so.
const pendingSaves = store => {
  const saves = []
  store.dispatch.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        saves.push({ resolve, reject })
      })
  )
  return saves
}

const linksOf = (wrapper, departmentId) =>
  wrapper.findComponent(DepartmentLinks).props('linkedItems')[departmentId]

const saveErrorText = wrapper =>
  wrapper.findComponent(ErrorText).exists()
    ? wrapper.findComponent(ErrorText).props('text')
    : ''

const loadingError = wrapper =>
  wrapper
    .findAllComponents(TableInfo)
    .some(info => info.props('isError'))

describe('Departments', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  // The page logs refused requests only: anything else is a bug.
  afterEach(() => {
    const calls = console.error.mock.calls
    vi.restoreAllMocks()
    expect(calls.every(([err]) => isRequestFailure(err))).toBe(true)
  })

  it('loads the rest of the page when the hardware items fail', async () => {
    const err = refusal()
    const { store, wrapper } = await mountPage({
      failures: { loadHardwareItems: err }
    })

    expect(store.dispatch).toHaveBeenCalledWith('loadSoftwareLicenses')
    const list = wrapper.findComponent(DepartmentList)
    expect(list.props('isError')).toBe(false)
    expect(list.props('isLoading')).toBe(false)
    expect(list.props('linkedHardwareItems')).toEqual({ 'dep-anim': [tablet] })
    expect(list.props('linkedSoftwareLicenses')).toEqual({
      'dep-anim': [license]
    })
    expect(console.error).toHaveBeenCalledWith(err)
  })

  it.each([
    ['linked-hardware', 'loadHardwareItems', true],
    ['linked-hardware', 'loadLinkedHardwareItems', true],
    ['linked-hardware', 'loadSoftwareLicenses', false],
    ['linked-hardware', 'loadLinkedSoftwareLicenses', false],
    ['linked-software', 'loadSoftwareLicenses', true],
    ['linked-software', 'loadLinkedSoftwareLicenses', true],
    ['linked-software', 'loadHardwareItems', false],
    ['linked-software', 'loadLinkedHardwareItems', false]
  ])(
    'tab %s shows a loading error when %s fails: %s',
    async (tab, action, isError) => {
      const { wrapper } = await mountPage({
        failures: { [action]: refusal() },
        tab
      })

      expect(wrapper.findComponent(DepartmentLinks).exists()).toBe(true)
      expect(loadingError(wrapper)).toBe(isError)
    }
  )

  it.each([
    ['linked-hardware', 'loadLinkedHardwareItems', true],
    ['linked-hardware', 'loadHardwareItems', false],
    ['linked-hardware', 'loadLinkedSoftwareLicenses', false],
    ['linked-software', 'loadLinkedSoftwareLicenses', true],
    ['linked-software', 'loadSoftwareLicenses', false],
    ['linked-software', 'loadLinkedHardwareItems', false]
  ])(
    'tab %s tells its links are unknown when %s fails: %s',
    async (tab, action, isUnknown) => {
      const { wrapper } = await mountPage({
        failures: { [action]: refusal() },
        tab
      })

      expect(
        wrapper.findComponent(DepartmentLinks).props('isLinkedItemsUnknown')
      ).toBe(isUnknown)
    }
  )

  it('starts the five reads together', async () => {
    const { store, wrapper } = await mountPage({
      isPending: true,
      tab: 'linked-hardware'
    })

    expect(store.dispatch.mock.calls.map(([action]) => action)).toEqual([
      'loadDepartments',
      'loadHardwareItems',
      'loadSoftwareLicenses',
      'loadLinkedHardwareItems',
      'loadLinkedSoftwareLicenses'
    ])
    expect(
      wrapper.findComponent(DepartmentLinks).props('isLinkedItemsUnknown')
    ).toBe(true)
  })

  it('keeps no links when their read fails', async () => {
    const { wrapper } = await mountPage({
      failures: { loadLinkedHardwareItems: refusal() },
      tab: 'linked-hardware'
    })

    expect(wrapper.findComponent(DepartmentLinks).props('linkedItems')).toEqual(
      {}
    )
  })

  it('gives the software tab its links when the hardware fails', async () => {
    const { wrapper } = await mountPage({
      failures: { loadHardwareItems: refusal() },
      tab: 'linked-software'
    })

    const links = wrapper.findComponent(DepartmentLinks)
    expect(links.props('items')).toEqual([license])
    expect(links.props('linkedItems')).toEqual({ 'dep-anim': [license] })
  })

  it.each([
    ['loadDepartments', true],
    ['loadLinkedHardwareItems', true],
    ['loadLinkedSoftwareLicenses', true],
    ['loadHardwareItems', false],
    ['loadSoftwareLicenses', false]
  ])(
    'the list shows a loading error when %s fails: %s',
    async (action, isError) => {
      const { wrapper } = await mountPage({ failures: { [action]: refusal() } })

      const list = wrapper.findComponent(DepartmentList)
      expect(list.props('isError')).toBe(isError)
      expect(list.props('isLoading')).toBe(false)
    }
  )

  it('shows a link at once and puts it back if Zou refuses it', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const save = pendingSave(store)

    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await nextTick()

    expect(store.dispatch).toHaveBeenCalledWith('linkHardwareItem', {
      departmentId: 'dep-anim',
      hardwareItemId: 'hw-2'
    })
    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet, workstation])
    const err = refusal()
    save.reject(err)
    await flushPromises()
    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet])
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Workstation"}'
    )
    expect(console.error).toHaveBeenCalledWith(err)
  })

  it('removes a link at once and puts it back if Zou refuses', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-software' })
    const save = pendingSave(store)

    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('unlink-item', { departmentId: 'dep-anim', itemId: 'sw-1' })
    await nextTick()

    expect(store.dispatch).toHaveBeenCalledWith('unlinkSoftwareLicense', {
      departmentId: 'dep-anim',
      softwareLicenseId: 'sw-1'
    })
    expect(linksOf(wrapper, 'dep-anim')).toEqual([])
    save.reject(refusal())
    await flushPromises()
    expect(linksOf(wrapper, 'dep-anim')).toEqual([license])
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Blender"}'
    )
  })

  it('keeps a saved link and clears the refusal of an earlier one', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const links = wrapper.findComponent(DepartmentLinks)
    store.dispatch.mockRejectedValueOnce(refusal())
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await flushPromises()
    expect(saveErrorText(wrapper)).not.toBe('')

    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet, workstation])
    expect(saveErrorText(wrapper)).toBe('')
  })

  it('keeps the refusal of a link when an overlapping one goes through', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-3' })
    await nextTick()

    saves[0].reject(refusal())
    await flushPromises()
    saves[1].resolve()
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet, monitor])
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Workstation"}'
    )
  })

  it('tells several overlapping refusals together', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-3' })
    await nextTick()

    saves.forEach(save => save.reject(refusal()))
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet])
    expect(saveErrorText(wrapper)).toBe('main.cells_save_error')
  })

  it('tells the refusals of one item in two departments together', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('link-item', { departmentId: 'dep-comp', itemId: 'hw-2' })
    await nextTick()

    saves.forEach(save => save.reject(refusal()))
    await flushPromises()

    expect(linksOf(wrapper, 'dep-comp')).toEqual([])
    expect(saveErrorText(wrapper)).toBe('main.cells_save_error')
  })

  it('clears a refusal when its link goes through while another saves', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-3' })
    await nextTick()
    saves[0].reject(refusal())
    await flushPromises()
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Workstation"}'
    )

    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await nextTick()
    saves[2].resolve()
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet, monitor, workstation])
    expect(saveErrorText(wrapper)).toBe('')
  })

  it('names a link refused twice once', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const links = wrapper.findComponent(DepartmentLinks)
    store.dispatch.mockRejectedValueOnce(refusal())
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await flushPromises()

    store.dispatch.mockRejectedValueOnce(refusal())
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet])
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Workstation"}'
    )
  })

  it.each([
    ['link-item', 'unlink-item', 'hw-2', 'Workstation'],
    ['unlink-item', 'link-item', 'hw-1', 'Tablet']
  ])(
    'shows what Zou has when %s then %s of one item are refused',
    async (first, second, itemId, name) => {
      const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
      const saves = pendingSaves(store)
      const links = wrapper.findComponent(DepartmentLinks)
      links.vm.$emit(first, { departmentId: 'dep-anim', itemId })
      links.vm.$emit(second, { departmentId: 'dep-anim', itemId })
      await nextTick()

      saves.forEach(save => save.reject(refusal()))
      await flushPromises()

      expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet])
      expect(saveErrorText(wrapper)).toBe(
        `main.cell_save_error {"name":"${name}"}`
      )
    }
  )

  it('keeps the link Zou took last when an earlier save of it fails after', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('unlink-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await nextTick()

    saves[1].resolve()
    saves[2].resolve()
    await flushPromises()
    saves[0].reject(refusal())
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet, workstation])
    expect(saveErrorText(wrapper)).toBe('')
  })

  it('keeps an unlink that Zou answers before the link it follows', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    links.vm.$emit('unlink-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await nextTick()

    saves[1].resolve()
    await flushPromises()
    saves[0].resolve()
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet])
    expect(saveErrorText(wrapper)).toBe('')
  })

  it('tells a refused relink once the unlink before it is saved', async () => {
    const { store, wrapper } = await mountPage({ tab: 'linked-hardware' })
    const saves = pendingSaves(store)
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('unlink-item', { departmentId: 'dep-anim', itemId: 'hw-1' })
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-1' })
    await nextTick()

    saves[1].reject(refusal())
    await flushPromises()
    saves[0].resolve()
    await flushPromises()

    expect(linksOf(wrapper, 'dep-anim')).toEqual([])
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Tablet"}'
    )
  })

  it('clears a refusal on a later save while another tab still saves', async () => {
    const { router, store, wrapper } = await mountPage({
      tab: 'linked-software'
    })
    const saves = pendingSaves(store)
    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('unlink-item', { departmentId: 'dep-anim', itemId: 'sw-1' })
    await router.push({
      path: '/departments',
      query: { tab: 'linked-hardware' }
    })
    await flushPromises()
    const links = wrapper.findComponent(DepartmentLinks)
    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await nextTick()
    saves[1].reject(refusal())
    await flushPromises()
    expect(saveErrorText(wrapper)).not.toBe('')

    links.vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-3' })
    await nextTick()
    saves[2].resolve()
    await flushPromises()

    expect(saveErrorText(wrapper)).toBe('')
  })

  it('clears the refusal of a link on another tab', async () => {
    const { router, store, wrapper } = await mountPage({
      tab: 'linked-hardware'
    })
    store.dispatch.mockRejectedValueOnce(refusal())
    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await flushPromises()

    await router.push({ path: '/departments', query: { tab: 'linked-software' } })
    await flushPromises()

    expect(saveErrorText(wrapper)).toBe('')
  })

  it('leaves a link failure that is not a request one to Sentry', async () => {
    const errorHandler = vi.fn()
    const { store, wrapper } = await mountPage({
      tab: 'linked-hardware',
      errorHandler
    })
    const bug = new TypeError('broken mutation')
    store.dispatch.mockRejectedValueOnce(bug)

    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await flushPromises()

    expect(errorHandler).toHaveBeenCalledWith(
      bug,
      expect.anything(),
      expect.anything()
    )
    expect(linksOf(wrapper, 'dep-anim')).toEqual([tablet])
    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Workstation"}'
    )
  })

  it('puts back a link refused after its tab was left, silently', async () => {
    const { router, store, wrapper } = await mountPage({
      tab: 'linked-hardware'
    })
    const save = pendingSave(store)
    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await router.push({ path: '/departments', query: { tab: 'active' } })
    await flushPromises()

    save.reject(refusal())
    await flushPromises()

    expect(
      wrapper.findComponent(DepartmentList).props('linkedHardwareItems')
    ).toEqual({ 'dep-anim': [tablet] })
    expect(saveErrorText(wrapper)).toBe('')
  })

  it('keeps the refusal of a tab when a save of another one ends', async () => {
    const { router, store, wrapper } = await mountPage({
      tab: 'linked-hardware'
    })
    const save = pendingSave(store)
    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('link-item', { departmentId: 'dep-anim', itemId: 'hw-2' })
    await router.push({
      path: '/departments',
      query: { tab: 'linked-software' }
    })
    await flushPromises()
    store.dispatch.mockRejectedValueOnce(refusal())
    wrapper
      .findComponent(DepartmentLinks)
      .vm.$emit('unlink-item', { departmentId: 'dep-anim', itemId: 'sw-1' })
    await flushPromises()

    save.resolve()
    await flushPromises()

    expect(saveErrorText(wrapper)).toBe(
      'main.cell_save_error {"name":"Blender"}'
    )
  })

  it('leaves a failure that is not a request one to Sentry', async () => {
    const bug = new TypeError('broken mutation')
    const errorHandler = vi.fn()
    const { wrapper } = await mountPage({
      failures: { loadLinkedHardwareItems: bug },
      errorHandler
    })

    expect(errorHandler).toHaveBeenCalledWith(
      bug,
      expect.anything(),
      expect.anything()
    )
    const list = wrapper.findComponent(DepartmentList)
    expect(list.props('isError')).toBe(true)
    expect(list.props('isLoading')).toBe(false)
  })
})
