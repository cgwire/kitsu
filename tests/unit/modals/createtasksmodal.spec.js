vi.mock('@/composables/modal', () => ({ useModal: () => {} }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/productions/p1/shots', params: {} })
}))

import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import CreateTasksModal from '@/components/modals/CreateTasksModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {},
  missingWarn: false,
  fallbackWarn: false
})

const shotTaskTypes = [
  { id: 'tt-anim', name: 'Animation', for_entity: 'Shot' },
  { id: 'tt-comp', name: 'Compositing', for_entity: 'Shot' }
]

const buildStore = (
  shownColumns,
  taskTypes = shotTaskTypes,
  { actions = {}, isAdmin = false, linkedIds = ['tt-anim', 'tt-comp'] } = {}
) =>
  createStore({
    state: { production: { id: 'p1', task_types: linkedIds }, taskTypes },
    actions,
    mutations: {
      setProduction: (state, production) => {
        state.production = production
      },
      setShotTaskTypes: (state, taskTypes) => {
        state.taskTypes = taskTypes
      }
    },
    getters: {
      currentProduction: state => state.production,
      isCurrentUserAdmin: () => isAdmin,
      productionAssetTaskTypes: () => [],
      productionEditTaskTypes: () => [],
      productionEpisodeTaskTypes: () => [],
      productionSequenceTaskTypes: () => [],
      productionShotTaskTypes: state => state.taskTypes,
      taskTypeMap: () =>
        new Map(shotTaskTypes.map(taskType => [taskType.id, taskType])),
      assetValidationColumns: () => [],
      editValidationColumns: () => [],
      episodeValidationColumns: () => [],
      sequenceValidationColumns: () => [],
      shotValidationColumns: () => shownColumns
    }
  })

const mountModal = ({ props = {}, shownColumns = [], store } = {}) =>
  mount(CreateTasksModal, {
    props: { active: true, ...props },
    global: {
      plugins: [store || buildStore(shownColumns), i18n],
      stubs: {
        Combobox: true,
        ComboboxTaskType: true,
        EditTaskTypeModal: true,
        PageTitle: true,
        RouterLink: true
      }
    }
  })

const findButton = (wrapper, label) =>
  wrapper.findAll('a.button').find(button => button.text() === label)

const confirmButtons = [
  { name: 'Create the tasks', label: 'tasks.create_tasks_confirm' },
  { name: 'Create and stay', label: 'main.create_and_stay' }
]

describe('modals/CreateTasksModal', () => {
  it('creates the tasks from the keyboard', async () => {
    const wrapper = mountModal()

    await findButton(wrapper, 'tasks.create_tasks_confirm').trigger('keydown', {
      key: 'Enter'
    })
    await findButton(wrapper, 'main.create_and_stay').trigger(
      'keydown',
      { key: 'Enter' }
    )
    await findButton(wrapper, 'tasks.create_tasks_all_missing').trigger(
      'keydown',
      { key: 'Enter' }
    )

    const payload = { form: { task_type_id: 'tt-anim' }, selectionOnly: true }
    expect(wrapper.emitted('confirm')).toEqual([[payload]])
    expect(wrapper.emitted('confirm-and-stay')).toEqual([[payload]])
    expect(wrapper.emitted('confirm-all-missing')).toEqual([
      [{ missingTaskTypeIds: ['tt-anim', 'tt-comp'], selectionOnly: true }]
    ])
  })

  it.each([
    { name: 'Create the tasks', label: 'tasks.create_tasks_confirm', loading: 'isLoading' },
    {
      name: 'Create and stay',
      label: 'main.create_and_stay',
      loading: 'isLoadingStay'
    },
    {
      name: 'Add all missing',
      label: 'tasks.create_tasks_all_missing',
      loading: 'isLoadingAll'
    }
  ])('ignores $name while it runs', async ({ label, loading }) => {
    const wrapper = mountModal({ props: { [loading]: true } })
    const button = findButton(wrapper, label)

    await button.trigger('keydown', { key: 'Enter' })
    await button.trigger('keydown', { key: ' ' })

    expect(wrapper.emitted('confirm')).toBeUndefined()
    expect(wrapper.emitted('confirm-and-stay')).toBeUndefined()
    expect(wrapper.emitted('confirm-all-missing')).toBeUndefined()
  })

  it('takes Add all missing out of the tab order when none is missing', async () => {
    const wrapper = mountModal({ shownColumns: ['tt-anim', 'tt-comp'] })
    const button = findButton(wrapper, 'tasks.create_tasks_all_missing_empty')

    await button.trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('confirm-all-missing')).toBeUndefined()
    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.attributes('tabindex')).toBe('-1')
  })

  it('names the choice between the list and the production', () => {
    const wrapper = mountModal()

    expect(wrapper.findComponent(Combobox).props('ariaLabel')).toBe(
      'main.entities'
    )
  })

  it('names the task type choice', () => {
    const wrapper = mountModal()

    expect(wrapper.findComponent(ComboboxTaskType).props('ariaLabel')).toBe(
      'news.task_type'
    )
  })

  it.each(confirmButtons)(
    'disables $name when the production has no task type for the page',
    async ({ label }) => {
      const wrapper = mountModal({ store: buildStore([], []) })
      const button = findButton(wrapper, label)

      await button.trigger('click')
      await button.trigger('keydown', { key: 'Enter' })
      await button.trigger('keydown', { key: ' ' })

      expect(wrapper.emitted('confirm')).toBeUndefined()
      expect(wrapper.emitted('confirm-and-stay')).toBeUndefined()
      expect(button.classes()).toContain('is-disabled')
      expect(button.attributes('aria-disabled')).toBe('true')
      expect(button.attributes('tabindex')).toBe('-1')
    }
  )

  it.each(confirmButtons)(
    'enables $name once the production has a task type',
    async ({ label }) => {
      const store = buildStore([], [])
      const wrapper = mountModal({ store })

      store.commit('setShotTaskTypes', shotTaskTypes)
      await nextTick()
      const button = findButton(wrapper, label)

      expect(button.classes()).not.toContain('is-disabled')
      expect(button.attributes('aria-disabled')).toBe('false')
      expect(button.attributes('tabindex')).toBe('0')
    }
  )

  it('selects a task type of the production loaded after the mount', async () => {
    const store = buildStore([], [])
    const wrapper = mountModal({ store })

    store.commit('setShotTaskTypes', shotTaskTypes)
    await nextTick()
    await findButton(wrapper, 'tasks.create_tasks_confirm').trigger('click')

    expect(wrapper.emitted('confirm')).toEqual([
      [{ form: { task_type_id: 'tt-anim' }, selectionOnly: true }]
    ])
  })

  it('drops the task type of the previous production', async () => {
    const store = buildStore([])
    const wrapper = mountModal({ store })

    store.commit('setShotTaskTypes', [])
    await nextTick()
    await findButton(wrapper, 'tasks.create_tasks_confirm').trigger('click')

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('replaces a task type the new production does not have', async () => {
    const store = buildStore([])
    const wrapper = mountModal({ store })

    store.commit('setShotTaskTypes', [{ id: 'tt-layout', name: 'Layout' }])
    await nextTick()
    await findButton(wrapper, 'tasks.create_tasks_confirm').trigger('click')

    expect(wrapper.emitted('confirm')).toEqual([
      [{ form: { task_type_id: 'tt-layout' }, selectionOnly: true }]
    ])
  })

  it('keeps the chosen task type while the production still has it', async () => {
    const store = buildStore([])
    const wrapper = mountModal({ store })

    await wrapper
      .findComponent({ name: 'ComboboxTaskType' })
      .vm.$emit('update:model-value', 'tt-comp')
    store.commit('setShotTaskTypes', [...shotTaskTypes])
    await nextTick()
    await findButton(wrapper, 'tasks.create_tasks_confirm').trigger('click')

    expect(wrapper.emitted('confirm')).toEqual([
      [{ form: { task_type_id: 'tt-comp' }, selectionOnly: true }]
    ])
  })

  describe('creation of a task type', () => {
    const newButton = wrapper =>
      wrapper
        .findAll('button')
        .find(button => button.text() === 'task_types.create')
    const layout = { id: 'tt-layout', name: 'Layout', for_entity: 'Shot' }
    const createLayout = async (
      link = () => {},
      linkedIds,
      whileCreating = () => {}
    ) => {
      const actions = {
        newTaskType: vi.fn(async ({ commit }) => {
          whileCreating(commit)
          return layout
        }),
        addTaskTypeToProduction: vi.fn(async ({ commit }) => {
          await link()
          commit('setShotTaskTypes', [...shotTaskTypes, layout])
        })
      }
      const store = buildStore([], shotTaskTypes, {
        actions,
        isAdmin: true,
        linkedIds
      })
      const wrapper = mountModal({ store })
      await newButton(wrapper).trigger('click')
      const form = wrapper.findComponent(EditTaskTypeModal)
      expect(form.props()).toMatchObject({
        active: true,
        forEntity: 'Shot',
        isEntityFixed: true
      })
      form.vm.$emit('confirm', { name: 'Layout' })
      await flushPromises()
      expect(form.props('active')).toBe(false)
      return { actions, wrapper }
    }
    const selected = wrapper =>
      wrapper.findComponent(ComboboxTaskType).props('modelValue')

    // Zou lets the admins only create a task type.
    it('is offered to the admins only', () => {
      expect(newButton(mountModal())).toBeUndefined()
    })

    it('adds the task type to the production and selects it', async () => {
      const { actions, wrapper } = await createLayout()

      expect(actions.addTaskTypeToProduction.mock.calls[0][1]).toEqual({
        production: expect.objectContaining({ id: 'p1' }),
        taskTypeId: 'tt-layout',
        priority: 3
      })
      expect(selected(wrapper)).toBe('tt-layout')
    })

    // The top bar opens another production before Zou answers.
    it('adds the task type to the production it was created from', async () => {
      const { actions, wrapper } = await createLayout(
        undefined,
        undefined,
        commit =>
          commit('setProduction', { id: 'p2', task_types: ['tt-anim'] })
      )

      expect(actions.addTaskTypeToProduction.mock.calls[0][1]).toEqual({
        production: expect.objectContaining({ id: 'p1' }),
        taskTypeId: 'tt-layout',
        priority: 3
      })
      // Its tasks would go to the production on screen.
      expect(selected(wrapper)).toBe('tt-anim')
    })

    // Such a production offers every task type: a first link would leave it
    // with that one only.
    it('links nothing to a production without a task type of its own', async () => {
      const { actions, wrapper } = await createLayout(undefined, [])

      expect(actions.addTaskTypeToProduction).not.toHaveBeenCalled()
      expect(selected(wrapper)).toBe('tt-layout')
    })

    it('shows an error when the task type is not added', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper } = await createLayout(() =>
        Promise.reject(new Error('refused'))
      )

      expect(wrapper.find('.error').text()).toBe('productions.edit_error')
      expect(selected(wrapper)).toBe('tt-anim')
      expect(console.error).toHaveBeenCalled()
      console.error.mockRestore()
    })
  })
})
