import { flushPromises, shallowMount } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'
import { describe, expect, it, vi } from 'vitest'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import TaskTypeList from '@/components/lists/TaskTypeList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import TaskTypes from '@/components/pages/TaskTypes.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

const taskType = {
  id: 'task-type-1',
  name: 'Compositing',
  for_entity: 'Asset',
  archived: true
}
const otherTaskType = { ...taskType, id: 'task-type-2', name: 'Render' }

// The messages Zou returns, see crud/task_type.py pre_delete and
// crud/base.py build_db_error_message.
const linksError = {
  body: {
    message:
      'Task type is attached to schedule items and projects. Re-issue the request with force=true to detach.'
  }
}
const tasksError = {
  body: { message: 'The change conflicts with records referencing this one.' }
}
const automationsError = {
  body: {
    message:
      'Task type Compositing is used by 2 status automations (1 archived). Remove it from them first.'
  }
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/task-types', component: { template: '<div />' } }]
})

// The plain deletion rejects with deleteError, the forced one resolves,
// unless deleteImpl takes over the deleteTaskType dispatch. The productions
// and the templates use the task types they list.
const mountComponent = async (
  deleteError,
  deleteImpl,
  productions = [],
  templates = []
) => {
  const store = createStore({
    getters: {
      archivedTaskTypes: () => [taskType, otherTaskType],
      departmentMap: () => new Map(),
      taskTypes: () => []
    }
  })
  const deleteTaskType =
    deleteImpl ||
    (payload =>
      payload.force ? Promise.resolve() : Promise.reject(deleteError))
  store.dispatch = vi.fn((action, payload) => {
    if (action === 'deleteTaskType') return deleteTaskType(payload)
    const answers = {
      loadProductionLinks: productions,
      loadProjectTemplates: templates
    }
    return Promise.resolve(answers[action] && [...answers[action]])
  })
  await router.push('/task-types?tab=archived')
  await router.isReady()
  const wrapper = shallowMount(TaskTypes, {
    global: {
      plugins: [store, router],
      stubs: { DeleteModal: false, PanelLayout: false }
    }
  })
  await flushPromises()
  return { store, wrapper }
}

const shotTaskTypes = ['Layout', 'Animation', 'Lighting'].map(
  (name, index) => ({
    id: name.toLowerCase(),
    name,
    for_entity: 'Shot',
    priority: index + 1
  })
)

// Each drop makes the list emit the task types in their new order. The
// reorder implementation answers the saves.
const mountForReorder = async reorder => {
  const store = createStore({
    getters: {
      archivedTaskTypes: () => [],
      departmentMap: () => new Map(),
      taskTypes: () => shotTaskTypes
    },
    mutations: { EDIT_TASK_TYPE_END: () => {} }
  })
  store.dispatch = vi.fn((action, payload) =>
    action === 'reorderTaskTypes' ? reorder(payload) : Promise.resolve()
  )
  const errorHandler = vi.fn()
  await router.push('/task-types?entity=shots')
  await router.isReady()
  const wrapper = shallowMount(TaskTypes, {
    global: {
      config: { errorHandler },
      plugins: [store, router],
      stubs: { PanelLayout: false }
    }
  })
  await flushPromises()
  const drop = ids =>
    wrapper.findComponent(TaskTypeList).vm.$emit(
      'update-priorities',
      ids.map((id, index) => ({
        id,
        name: shotTaskTypes.find(taskType => taskType.id === id).name,
        priority: String(index + 1)
      }))
    )
  const reorders = () =>
    store.dispatch.mock.calls
      .filter(([action]) => action === 'reorderTaskTypes')
      .map(([, ids]) => ids.join(','))
  return { drop, errorHandler, reorders }
}

const openDeleteModal = async (wrapper, target = taskType) => {
  wrapper.findComponent(TaskTypeList).vm.$emit('delete-clicked', target)
  await flushPromises()
  return wrapper.findComponent(DeleteModal)
}

const confirmDeletion = async wrapper => {
  wrapper.findComponent(DeleteModal).vm.$emit('confirm')
  await flushPromises()
  return wrapper.findComponent(DeleteModal)
}

describe('TaskTypes', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not force the deletion on the first confirmation', async () => {
    const { store, wrapper } = await mountComponent(new Error('Network Error'))
    await openDeleteModal(wrapper)

    await confirmDeletion(wrapper)

    expect(store.dispatch).toHaveBeenCalledWith('deleteTaskType', {
      taskType,
      force: false
    })
  })

  describe('when the schedule or the productions still hold it', () => {
    it('explains what detaching drops, with the server details', async () => {
      const { wrapper } = await mountComponent(linksError)
      await openDeleteModal(wrapper)

      const modal = await confirmDeletion(wrapper)

      expect(modal.props('isError')).toBe(true)
      expect(modal.props('errorText')).toEqual(
        'task_types.delete_blocked_by_links'
      )
      expect(modal.props('errorDetails')).toEqual(linksError.body.message)
    })

    it('offers to detach and delete on a second confirmation', async () => {
      const { store, wrapper } = await mountComponent(linksError)
      await openDeleteModal(wrapper)
      let modal = await confirmDeletion(wrapper)
      expect(modal.props('deleteButtonText')).toEqual('task_types.delete_force')

      modal = await confirmDeletion(wrapper)

      expect(store.dispatch).toHaveBeenLastCalledWith('deleteTaskType', {
        taskType,
        force: true
      })
      expect(modal.props('active')).toBe(false)
      expect(modal.props('isError')).toBe(false)
    })

    it('starts over when the modal opens on another task type', async () => {
      const { store, wrapper } = await mountComponent(linksError)
      await openDeleteModal(wrapper)
      await confirmDeletion(wrapper)

      const modal = await openDeleteModal(wrapper, otherTaskType)

      expect(modal.props('isError')).toBe(false)
      expect(modal.props('deleteButtonText')).toEqual('')
      await confirmDeletion(wrapper)
      expect(store.dispatch).toHaveBeenLastCalledWith('deleteTaskType', {
        taskType: otherTaskType,
        force: false
      })
    })
  })

  describe('when productions are known to use it', () => {
    const production = (id, name, status = 'Open') => ({
      id,
      name,
      project_status_name: status,
      task_types: ['task-type-1']
    })
    const alpha = production('p1', 'Alpha')
    const oldShow = production('p2', 'Old show', 'Closed')
    const free = { ...alpha, id: 'p3', name: 'Free', task_types: [] }

    it('gives its list the productions of each row', async () => {
      const { wrapper } = await mountComponent(null, null, [
        oldShow,
        alpha,
        free
      ])

      expect(wrapper.findComponent(TaskTypeList).props('links')).toEqual(
        new Map([
          ['task-type-1', { open: [alpha], closed: [oldShow], templates: [] }]
        ])
      )
    })

    it('lists them', async () => {
      const { wrapper } = await mountComponent(null, null, [
        oldShow,
        alpha,
        free
      ])
      const modal = wrapper.findComponent(LinkedProductionsModal)
      expect(modal.props('active')).toBe(false)

      wrapper.findComponent(TaskTypeList).vm.$emit(
        'productions-clicked',
        taskType
      )
      await flushPromises()

      expect(modal.props()).toEqual({
        active: true,
        links: { open: [alpha], closed: [oldShow], templates: [] },
        nbUnrestricted: 1,
        section: 'assets',
        tab: 'taskTypes',
        title: 'productions.usage.title'
      })
      modal.vm.$emit('cancel')
      await flushPromises()
      expect(modal.props('active')).toBe(false)
    })

    it.each([
      ['an open', alpha],
      ['a closed', oldShow]
    ])(
      'names %s one, and detaches and deletes at once',
      async (kind, linked) => {
        const { store, wrapper } = await mountComponent(linksError, null, [
          linked
        ])

        const modal = await openDeleteModal(wrapper)

        const { open, closed } = modal
          .findComponent(LinkedProductions)
          .props('links')
        expect([...open, ...closed]).toEqual([linked])
        expect(modal.props('isBlocked')).toBe(false)
        expect(modal.props('text')).toBe('task_types.delete_detach_text')
        expect(modal.props('deleteButtonText')).toBe('task_types.delete_force')
        await confirmDeletion(wrapper)
        expect(store.dispatch).toHaveBeenLastCalledWith('deleteTaskType', {
          taskType,
          force: true
        })
        expect(modal.props('active')).toBe(false)
      }
    )

    it('still explains when tasks use it too', async () => {
      const { wrapper } = await mountComponent(
        null,
        () => Promise.reject(tasksError),
        [alpha]
      )
      await openDeleteModal(wrapper)

      const modal = await confirmDeletion(wrapper)

      expect(modal.props('active')).toBe(true)
      expect(modal.props('errorText')).toBe(
        'task_types.delete_blocked_by_tasks'
      )
    })

    // The settings of a production open on the assets otherwise, where a task
    // type for the shots is not listed.
    it('links to the section of the task types on screen', async () => {
      const { wrapper } = await mountComponent(null, null, [alpha])
      await router.push('/task-types?tab=archived&entity=shots')
      await flushPromises()

      wrapper
        .findComponent(TaskTypeList)
        .vm.$emit('productions-clicked', taskType)
      const modal = await openDeleteModal(wrapper)

      expect(
        wrapper.findComponent(LinkedProductionsModal).props('section')
      ).toBe('shots')
      expect(modal.findComponent(LinkedProductions).props('section')).toBe(
        'shots'
      )
    })

    it('asks a plain confirmation for a task type none uses', async () => {
      const { store, wrapper } = await mountComponent(linksError, null, [alpha])

      const modal = await openDeleteModal(wrapper, otherTaskType)

      expect(modal.findComponent(LinkedProductions).exists()).toBe(false)
      expect(modal.props('text')).toBe('task_types.delete_text')
      expect(modal.props('deleteButtonText')).toBe('')
      await confirmDeletion(wrapper)
      expect(store.dispatch).toHaveBeenLastCalledWith('deleteTaskType', {
        taskType: otherTaskType,
        force: false
      })
    })

    // The settings of a production may have changed since the page load.
    it('reads them again when the deletion opens', async () => {
      const productions = [alpha]
      const { wrapper } = await mountComponent(null, null, productions)
      productions.length = 0

      const modal = await openDeleteModal(wrapper)

      expect(modal.findComponent(LinkedProductions).exists()).toBe(false)
    })
  })

  // Force detaches the productions, not the templates: Zou refuses it too.
  describe('when a production template is known to use it', () => {
    const feature = { id: 't1', name: 'Feature', task_types: ['task-type-1'] }
    const alpha = {
      id: 'p1',
      name: 'Alpha',
      project_status_name: 'Open',
      task_types: ['task-type-1']
    }

    it('lists it with the productions', async () => {
      const { wrapper } = await mountComponent(null, null, [alpha], [feature])

      expect(wrapper.findComponent(TaskTypeList).props('links')).toEqual(
        new Map([
          ['task-type-1', { open: [alpha], closed: [], templates: [feature] }]
        ])
      )
    })

    // The productions need no visit to their settings: they are left out.
    it.each([
      ['alone', []],
      ['beside a production', [alpha]]
    ])(
      'names it %s, and offers neither to delete nor to detach',
      async (kind, productions) => {
        const { wrapper } = await mountComponent(null, null, productions, [
          feature
        ])

        const modal = await openDeleteModal(wrapper)

        expect(modal.props('isBlocked')).toBe(true)
        expect(modal.props('text')).toBe(
          'task_types.delete_blocked_by_templates'
        )
        expect(modal.findComponent(LinkedProductions).props()).toEqual({
          links: { open: [], closed: [], templates: [feature] },
          section: 'assets',
          tab: 'taskTypes'
        })
      }
    )

    it('offers to detach the productions once no template uses it', async () => {
      const templates = [feature]
      const { wrapper } = await mountComponent(null, null, [alpha], templates)
      templates.length = 0

      const modal = await openDeleteModal(wrapper)

      expect(modal.props('isBlocked')).toBe(false)
      expect(modal.props('text')).toBe('task_types.delete_detach_text')
      expect(modal.props('deleteButtonText')).toBe('task_types.delete_force')
    })
  })

  // Force only purges schedule items and production links, so a task type
  // still carrying tasks cannot be forced: no detach button.
  it('explains when tasks still use it, without offering to force', async () => {
    const { wrapper } = await mountComponent(tasksError)
    await openDeleteModal(wrapper)

    const modal = await confirmDeletion(wrapper)

    expect(modal.props('isError')).toBe(true)
    expect(modal.props('errorText')).toEqual(
      'task_types.delete_blocked_by_tasks'
    )
    expect(modal.props('errorDetails')).toEqual(tasksError.body.message)
    expect(modal.props('deleteButtonText')).toEqual('')
  })

  // Zou refuses it, force or not, while a status automation uses it.
  it('explains when status automations use it, without offering to force', async () => {
    const { wrapper } = await mountComponent(automationsError)
    await openDeleteModal(wrapper)

    const modal = await confirmDeletion(wrapper)

    expect(modal.props('isError')).toBe(true)
    expect(modal.props('errorText')).toEqual(
      'task_types.delete_blocked_by_automations'
    )
    expect(modal.props('errorDetails')).toEqual(automationsError.body.message)
    expect(modal.props('deleteButtonText')).toEqual('')
  })

  it('ignores a second confirmation while the first one is pending', async () => {
    const { store, wrapper } = await mountComponent(
      null,
      () => new Promise(() => {})
    )
    await openDeleteModal(wrapper)

    await confirmDeletion(wrapper)
    await confirmDeletion(wrapper)

    const deletions = store.dispatch.mock.calls.filter(
      ([action]) => action === 'deleteTaskType'
    )
    expect(deletions).toHaveLength(1)
  })

  it('ignores the answer of a deletion cancelled before it settled', async () => {
    let rejectDeletion
    const { store, wrapper } = await mountComponent(
      null,
      () => new Promise((resolve, reject) => (rejectDeletion = reject))
    )
    await openDeleteModal(wrapper)
    await confirmDeletion(wrapper)
    wrapper.findComponent(DeleteModal).vm.$emit('cancel')
    await openDeleteModal(wrapper, otherTaskType)

    rejectDeletion(linksError)
    await flushPromises()

    const modal = wrapper.findComponent(DeleteModal)
    expect(modal.props('isError')).toBe(false)
    expect(modal.props('deleteButtonText')).toEqual('')
    const deletions = store.dispatch.mock.calls.filter(
      ([action]) => action === 'deleteTaskType'
    )
    expect(deletions).toHaveLength(1)
  })

  it('falls back to the generic message on any other error', async () => {
    const { wrapper } = await mountComponent(new Error('Network Error'))
    await openDeleteModal(wrapper)

    const modal = await confirmDeletion(wrapper)

    expect(modal.props('isError')).toBe(true)
    expect(modal.props('errorText')).toEqual('task_types.delete_error')
    expect(modal.props('errorDetails')).toEqual('')
    expect(modal.props('deleteButtonText')).toEqual('')
  })

  describe('reordering', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    // Regression: a reorder dropped less than a second after the previous
    // one, or during its save, was never sent.
    it('saves each reorder, the last one last', async () => {
      const { drop, reorders } = await mountForReorder(
        () => new Promise(resolve => setTimeout(resolve, 200))
      )
      vi.useFakeTimers()

      drop(['animation', 'layout', 'lighting'])
      await vi.advanceTimersByTimeAsync(300)
      drop(['lighting', 'animation', 'layout'])
      await vi.advanceTimersByTimeAsync(100)
      drop(['layout', 'lighting', 'animation'])
      await vi.advanceTimersByTimeAsync(5000)

      expect(reorders()).toEqual([
        'animation,layout,lighting',
        'lighting,animation,layout',
        'layout,lighting,animation'
      ])
    })

    // Regression: a failed save left a flag up, and no later reorder was
    // sent until the page was reloaded.
    it('saves the next reorder after a failed save, and reports the failure', async () => {
      const error = new Error('Internal Server Error')
      let isFirst = true
      const { drop, errorHandler, reorders } = await mountForReorder(() => {
        const answer = isFirst ? Promise.reject(error) : Promise.resolve()
        isFirst = false
        return answer
      })
      vi.useFakeTimers()

      drop(['animation', 'layout', 'lighting'])
      await vi.advanceTimersByTimeAsync(3000)
      drop(['lighting', 'animation', 'layout'])
      await vi.advanceTimersByTimeAsync(100)

      expect(reorders()).toEqual([
        'animation,layout,lighting',
        'lighting,animation,layout'
      ])
      expect(errorHandler).toHaveBeenCalledTimes(1)
      expect(errorHandler.mock.calls[0][0]).toBe(error)
    })
  })

  // Regression: the page kept the error of a failed save, so the next opening
  // of the form showed it. A save failing after Cancel must not show either.
  describe('the task type form', () => {
    const mountForSave = async save => {
      const store = createStore({
        getters: {
          archivedTaskTypes: () => [],
          departmentMap: () => new Map(),
          taskTypes: () => shotTaskTypes
        }
      })
      store.dispatch = vi.fn((action, payload) =>
        ['editTaskType', 'newTaskType'].includes(action)
          ? save(payload)
          : Promise.resolve()
      )
      await router.push('/task-types?entity=shots')
      await router.isReady()
      const wrapper = shallowMount(TaskTypes, {
        global: { plugins: [store, router], stubs: { PanelLayout: false } }
      })
      await flushPromises()
      return wrapper
    }

    it.each([
      [
        'a new task type',
        wrapper => wrapper.findComponent(ListPageHeader).vm.$emit('new-clicked')
      ],
      [
        'a task type to edit',
        wrapper =>
          wrapper
            .findComponent(TaskTypeList)
            .vm.$emit('edit-clicked', shotTaskTypes[0])
      ]
    ])(
      'opens on %s without the error of a save failed after Cancel',
      async (target, emitOpen) => {
        let failSave
        const wrapper = await mountForSave(
          () =>
            new Promise((resolve, reject) => {
              failSave = reject
            })
        )
        const open = async () => {
          emitOpen(wrapper)
          await flushPromises()
        }
        const modal = () => wrapper.findComponent(EditTaskTypeModal)
        await open()
        modal().vm.$emit('confirm', { name: 'Layout' })
        await modal().vm.$emit('cancel')
        failSave(new Error('Bad Request'))
        await flushPromises()
        expect(modal().props()).toMatchObject({ active: false, isError: true })

        await open()

        expect(modal().props()).toMatchObject({ active: true, isError: false })
        expect(console.error).toHaveBeenCalled()
      }
    )
  })
})
