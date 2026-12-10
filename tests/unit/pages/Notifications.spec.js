import { nextTick, ref } from 'vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@/composables/tours/intro', () => ({ useIntroTour: vi.fn() }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
vi.mock('@/composables/desktopNotifications', () => ({
  useDesktopNotifications: vi.fn()
}))
vi.mock('@/lib/preferences', () => ({
  default: {
    getObjectPreference: vi.fn(() => null),
    setObjectPreference: vi.fn()
  }
}))
vi.mock('@/lib/render', () => ({ renderComment: () => '' }))

// Pre-load the real store to avoid circular-import race from child components.
import '@/lib/auth'

import { useDesktopNotifications } from '@/composables/desktopNotifications'
import notificationsApi from '@/store/api/notifications'
import notificationsStore from '@/store/modules/notifications'
import NotificationsPage from '@/components/pages/Notifications.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import BooleanField from '@/components/widgets/BooleanField.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const ButtonSimpleStub = {
  template: '<button v-bind="$attrs"><slot /></button>',
  inheritAttrs: true
}

const savedSearch = {
  id: 'search-1',
  name: 'Unread mentions',
  search_query: 'typeMode=mention&statusMode=unread'
}

const contextGetters = {
  departmentMap: () => new Map(),
  notificationsSearchFilterGroups: () => [],
  notificationsSearchQueries: () => [savedSearch],
  organisation: () => ({ name: 'My Studio' }),
  personMap: () => new Map(),
  productionMap: () => new Map(),
  taskStatus: () => [],
  taskTypes: () => [],
  taskTypeMap: () => new Map(),
  user: () => ({ id: 'user-1' })
}

const makeStore = (getterOverrides = {}) => {
  const actions = {
    clearNotifications: vi.fn(),
    loadNotifications: vi.fn(() => Promise.resolve()),
    loadNotification: vi.fn(() => Promise.resolve()),
    loadMoreNotifications: vi.fn(() => Promise.resolve()),
    loadTask: vi.fn(() => Promise.resolve({})),
    toggleNotificationReadStatus: vi.fn(),
    markAllNotificationsAsRead: vi.fn(() => Promise.resolve())
  }
  const store = createStore({
    state: () => ({}),
    getters: {
      notifications: () => [],
      ...contextGetters,
      ...getterOverrides
    },
    actions
  })
  return { store, actions }
}

describe('Notifications.vue', () => {
  let wrapper, socketMock, store
  let dismissBannerMock, setPreferenceEnabledMock, showNotificationMock
  let shouldShowBanner, permission, isActive, preferenceEnabled

  // The handler of the page mounted last: a test may mount its own.
  const getSocketHandler = event =>
    socketMock.on.mock.calls.findLast(([e]) => e === event)?.[1]

  const mountPage = (store, stubs = {}) => {
    const router = createRouter({
      history: createWebHashHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }]
    })
    return shallowMount(NotificationsPage, {
      global: {
        plugins: [
          store,
          router,
          {
            install: app => {
              app.config.globalProperties.$socket = socketMock
            }
          }
        ],
        stubs: {
          ButtonSimple: ButtonSimpleStub,
          PanelLayout: false,
          ...stubs
        }
      }
    })
  }

  beforeEach(async () => {
    socketMock = { on: vi.fn(), off: vi.fn() }
    dismissBannerMock = vi.fn()
    setPreferenceEnabledMock = vi.fn(() => Promise.resolve(false))
    showNotificationMock = vi.fn()
    shouldShowBanner = ref(true)
    permission = ref('default')
    isActive = ref(false)
    preferenceEnabled = ref(false)

    useDesktopNotifications.mockReturnValue({
      isSupported: true,
      isActive,
      permission,
      preferenceEnabled,
      shouldShowBanner,
      dismissBanner: dismissBannerMock,
      setPreferenceEnabled: setPreferenceEnabledMock,
      showNotification: showNotificationMock
    })

    ;({ store } = makeStore())
    wrapper = mountPage(store)
    await nextTick()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.clearAllMocks()
  })

  describe('panel layout', () => {
    const toggle = () => wrapper.findComponent(FiltersToggle)

    it('lays the page out in panels, the task on the side', () => {
      const filters = wrapper.find('.filters-panel')

      expect(filters.findComponent(ComboboxTaskType).exists()).toBe(true)
      expect(wrapper.find('.list-panel .notifications').exists()).toBe(true)
      expect(wrapper.find('.side-column').findComponent(TaskInfo).exists()).toBe(
        true
      )
    })

    it('folds the filters of its second row, closed at first', async () => {
      const folded = wrapper.find('.filters.collapsible')

      expect(folded.findAllComponents(ComboboxStyled)).toHaveLength(3)
      expect(wrapper.classes()).toContain('collapsed')

      await toggle().vm.$emit('update:modelValue', true)

      expect(wrapper.classes()).not.toContain('collapsed')
    })

    // on a phone the task type and the funnel take the first line: the
    // buttons unfold under it with the other filters, one control each
    it('folds its filters behind the same toggle on a phone', async () => {
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      expect(panel.findComponent(ComboboxTaskType).classes()).toContain(
        'phone-lead'
      )
      expect(panel.find('.actions').classes()).toContain('phone-row')
      expect(panel.find('.phone-keep').exists()).toBe(false)
      expect(panel.classes()).not.toContain('phone-unfolded')

      await toggle().vm.$emit('update:modelValue', true)

      expect(panel.classes()).toContain('phone-unfolded')
    })

    // a phone folds the task status too
    it('counts the task status on the toggle of a phone', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      wrapper.unmount()
      wrapper = mountPage(store)
      await nextTick()

      wrapper
        .findComponent({ name: 'ComboboxStatus' })
        .vm.$emit('update:modelValue', 'status-1')
      await flushPromises()

      expect(toggle().props('count')).toBe(1)
      vi.unstubAllGlobals()
    })

    it('counts the folded filters that are set, and clears them all', async () => {
      const taskType = () => wrapper.findComponent(ComboboxTaskType)
      const type = () => wrapper.findComponent(ComboboxStyled)
      expect(toggle().props()).toMatchObject({ count: 0, resettable: false })

      taskType().vm.$emit('update:modelValue', 'task-type-1')
      type().vm.$emit('update:modelValue', 'mention')
      await flushPromises()

      expect(toggle().props()).toMatchObject({ count: 1, resettable: true })

      toggle().vm.$emit('reset')
      await flushPromises()

      expect(toggle().props()).toMatchObject({ count: 0, resettable: false })
      expect(taskType().props('modelValue')).toBe('')
      expect(type().props('modelValue')).toBe('')
    })
  })

  describe('saved searches', () => {
    const type = () => wrapper.findAllComponents(ComboboxStyled)[0]
    const status = () => wrapper.findAllComponents(ComboboxStyled)[1]

    it('saves its searches as the query of the page', () => {
      const list = wrapper.find('.list-panel').findComponent(SearchQueryList)

      expect(list.props()).toMatchObject({
        isGroupEnabled: true,
        queries: [savedSearch],
        type: 'notifications',
        withRouteQuery: true
      })
    })

    it('takes the filters of a search, and clears the others', async () => {
      type().vm.$emit('update:modelValue', 'comment')
      wrapper
        .findComponent(ComboboxTaskType)
        .vm.$emit('update:modelValue', 'task-type-1')
      await flushPromises()

      await wrapper.vm.$router.push({
        query: { typeMode: 'mention', statusMode: 'unread' }
      })
      await flushPromises()

      expect(type().props('modelValue')).toBe('mention')
      expect(status().props('modelValue')).toBe('unread')
      expect(wrapper.findComponent(ComboboxTaskType).props('modelValue')).toBe(
        ''
      )
      expect(wrapper.vm.$route.query).toEqual({
        typeMode: 'mention',
        statusMode: 'unread'
      })
    })
  })

  describe('task type tag', () => {
    const notification = {
      id: 'notification-1',
      author_id: 'person-1',
      created_at: '2026-09-21T10:00:00',
      episode_id: 'episode-1',
      full_entity_name: 'SH010',
      notification_type: 'comment',
      project_id: 'production-1',
      read: false,
      task_id: 'task-1',
      task_type_id: 'task-type-1'
    }

    const remountWith = async getters => {
      wrapper.unmount()
      ;({ store } = makeStore(getters))
      wrapper = mountPage(store)
      await flushPromises()
    }

    it('passes the task type scoped to the episode when it is known', async () => {
      const taskType = { id: 'task-type-1', name: 'Animation', for_entity: 'Shot' }
      await remountWith({
        notifications: () => [notification],
        taskTypeMap: () => new Map([[taskType.id, taskType]])
      })

      expect(wrapper.findComponent(TaskTypeName).props('taskType')).toEqual({
        ...taskType,
        episode_id: 'episode-1'
      })
    })

    // A task type created after the tab loaded, or whose socket event was
    // missed, is absent from the map: the tag must not receive a partial
    // object the widget would turn into a broken link.
    it('passes null when the task type is unknown', async () => {
      await remountWith({ notifications: () => [notification] })

      expect(wrapper.findComponent(TaskTypeName).props('taskType')).toBeNull()
    })
  })

  describe('read toggle', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('logs a read status that fails to save', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('Request has been terminated')
      const notification = {
        id: 'notification-1',
        author_id: 'person-1',
        created_at: '2026-09-21T10:00:00',
        notification_type: 'comment',
        project_id: 'production-1',
        read: false,
        task_id: 'task-1',
        task_type_id: 'task-type-1'
      }
      wrapper.unmount()
      let actions
      ;({ store, actions } = makeStore({
        notifications: () => [notification]
      }))
      actions.toggleNotificationReadStatus.mockRejectedValueOnce(error)
      wrapper = mountPage(store)
      await flushPromises()

      wrapper.findComponent(BooleanField).vm.$emit('click', true)
      await flushPromises()

      expect(actions.toggleNotificationReadStatus).toHaveBeenCalled()
      expect(consoleError).toHaveBeenCalledWith(error)
    })
  })

  // Zou deletes a notification with its comment or its reply, and no event
  // names it. Only the API is simulated here: the store module is the real one.
  describe('notifications deleted on the server', () => {
    const rowOf = (id, commentId) => ({
      id,
      author_id: 'person-1',
      comment_id: commentId,
      created_at: '2026-09-21T10:00:00',
      notification_type: 'comment',
      project_id: 'production-1',
      read: false,
      task_id: 'task-1',
      task_type_id: 'task-type-1'
    })

    const mountWithRows = async rows => {
      wrapper.unmount()
      vi.spyOn(notificationsApi, 'getNotifications').mockResolvedValue(rows)
      store = createStore({
        getters: contextGetters,
        actions: { loadTask: () => Promise.resolve({ id: 'task-1' }) },
        modules: { notifications: notificationsStore }
      })
      store.commit('RESET_ALL')
      wrapper = mountPage(store)
      await flushPromises()
    }

    const listedIds = () => store.getters.notifications.map(({ id }) => id)

    const clickRead = async rowIndex => {
      wrapper.findAllComponents(BooleanField)[rowIndex].vm.$emit('click', 'true')
      await flushPromises()
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('removes the rows of a comment deleted meanwhile', async () => {
      await mountWithRows([
        rowOf('comment', 'comment-1'),
        rowOf('mention', 'comment-1'),
        rowOf('other', 'comment-2'),
        rowOf('assignation', null)
      ])
      expect(wrapper.findAll('.notification')).toHaveLength(4)

      getSocketHandler('comment:delete')?.({
        comment_id: 'comment-1',
        task_id: 'task-1'
      })
      await nextTick()

      expect(listedIds()).toEqual(['other', 'assignation'])
      expect(wrapper.findAll('.notification')).toHaveLength(2)
    })

    it('keeps the task in the panel when its row goes away', async () => {
      await mountWithRows([rowOf('comment', 'comment-1')])
      await wrapper.find('.notification').trigger('click')
      await flushPromises()
      expect(wrapper.findComponent(TaskInfo).props('task')?.id).toBe('task-1')

      getSocketHandler('comment:delete')?.({ comment_id: 'comment-1' })
      await nextTick()

      expect(listedIds()).toEqual([])
      expect(wrapper.findComponent(TaskInfo).props('task')?.id).toBe('task-1')
    })

    it('stops following deleted comments once the page is gone', async () => {
      const handler = getSocketHandler('comment:delete')
      expect(handler).toBeInstanceOf(Function)

      wrapper.unmount()

      expect(socketMock.off).toHaveBeenCalledWith('comment:delete', handler)
      wrapper = mountPage(store)
    })

    it('removes a row the server no longer knows on a click on read', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      vi.spyOn(
        notificationsApi,
        'updateNotificationReadStatus'
      ).mockRejectedValueOnce(
        Object.assign(new Error('NOT FOUND'), { status: 404 })
      )
      await mountWithRows([
        rowOf('gone', 'comment-1'),
        rowOf('kept', 'comment-2')
      ])

      await clickRead(0)

      expect(listedIds()).toEqual(['kept'])
      expect(wrapper.findAll('.notification')).toHaveLength(1)
      expect(consoleError).not.toHaveBeenCalled()
    })

    it('keeps the row unread and logs when the save fails otherwise', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = Object.assign(new Error('Server error'), { status: 500 })
      vi.spyOn(
        notificationsApi,
        'updateNotificationReadStatus'
      ).mockRejectedValueOnce(error)
      await mountWithRows([rowOf('kept', 'comment-1')])

      await clickRead(0)

      expect(listedIds()).toEqual(['kept'])
      expect(wrapper.find('.notification').classes()).toContain('unread')
      expect(consoleError).toHaveBeenCalledWith(error)
    })
  })

  describe('task selection', () => {
    const notificationOf = (id, taskId) => ({
      id,
      author_id: 'person-1',
      created_at: '2026-09-21T10:00:00',
      notification_type: 'comment',
      project_id: 'production-1',
      read: false,
      task_id: taskId,
      task_type_id: 'task-type-1'
    })
    const notifications = [
      notificationOf('notification-1', 'task-1'),
      notificationOf('notification-2', 'task-2'),
      notificationOf('notification-3', 'task-1')
    ]

    // Each task load ends on demand: the user may select another
    // notification, or change a filter, before it lands.
    const mountWithDeferredLoads = async stubs => {
      const settlers = new Map()
      const tasks = new Map()
      wrapper.unmount()
      let actions
      ;({ store, actions } = makeStore({ notifications: () => notifications }))
      actions.loadTask.mockImplementation(
        (_, { taskId }) =>
          new Promise((resolve, reject) => {
            settlers.set(taskId, { resolve, reject })
          })
      )
      wrapper = mountPage(store, stubs)
      await flushPromises()
      // Like the store, which hands back the task it already holds.
      const finish = async taskId => {
        if (!tasks.has(taskId)) tasks.set(taskId, { id: taskId })
        settlers.get(taskId).resolve(tasks.get(taskId))
        await flushPromises()
      }
      const fail = async taskId => {
        settlers.get(taskId).reject(new Error('Bad Gateway'))
        await flushPromises()
      }
      return { actions, fail, finish }
    }

    const rows = () => wrapper.findAll('.notification')
    const panelTask = () => wrapper.findComponent(TaskInfo).props('task')
    const isSelected = row => row.classes().includes('selected')

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('shows the task of the notification selected last when an earlier load ends after it', async () => {
      const { finish } = await mountWithDeferredLoads()

      await rows()[0].trigger('click')
      await rows()[1].trigger('click')
      await finish('task-2')
      await finish('task-1')

      expect(panelTask()?.id).toBe('task-2')
      expect(isSelected(rows()[0])).toBe(false)
      expect(isSelected(rows()[1])).toBe(true)
    })

    it('drops a task that loads once the notifications are loaded again', async () => {
      const { finish } = await mountWithDeferredLoads()

      await rows()[0].trigger('click')
      wrapper
        .findComponent(ComboboxTaskType)
        .vm.$emit('update:modelValue', 'task-type-1')
      await flushPromises()
      await finish('task-1')

      expect(panelTask()).toBe(null)
      expect(rows().some(isSelected)).toBe(false)
    })

    it('opens a notification clicked twice while its task loads', async () => {
      const { finish } = await mountWithDeferredLoads()

      await rows()[0].trigger('click')
      await rows()[0].trigger('click')
      await finish('task-1')

      expect(panelTask()?.id).toBe('task-1')
      expect(isSelected(rows()[0])).toBe(true)
    })

    // On a tablet the task panel slides over the list, on a phone it takes
    // the screen: its cross gives the list back.
    it('opens the task panel over the list, with a cross to close it', async () => {
      const { finish } = await mountWithDeferredLoads()

      expect(wrapper.classes()).toContain('side-drawer')
      // up to landscape tablets: the empty panel took a third of them
      expect(wrapper.classes()).toContain('wide-drawer')
      expect(wrapper.classes()).not.toContain('side-focused')

      await rows()[0].trigger('click')
      await finish('task-1')

      expect(wrapper.classes()).toContain('side-focused')

      await wrapper
        .find('.side-column')
        .findComponent({ name: 'SidePanelClose' })
        .trigger('click')

      expect(wrapper.classes()).not.toContain('side-focused')
      expect(panelTask()).toBe(null)
      expect(rows().some(isSelected)).toBe(false)
    })

    it('loads a task again on a click after its load failed', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { actions, fail, finish } = await mountWithDeferredLoads()

      await rows()[0].trigger('click')
      await fail('task-1')
      await rows()[0].trigger('click')
      await finish('task-1')

      expect(actions.loadTask).toHaveBeenCalledTimes(2)
      expect(consoleError).toHaveBeenCalledTimes(1)
      expect(panelTask()?.id).toBe('task-1')
    })

    // The panel loads its comments when its task changes, and the store hands
    // back the task it holds: that load may have failed.
    it('asks the panel to open the task again on another notification of the task shown', async () => {
      const openTask = vi.fn()
      const { finish } = await mountWithDeferredLoads({
        TaskInfo: {
          name: 'TaskInfo',
          props: ['task'],
          template: '<div />',
          methods: { openTask }
        }
      })

      await rows()[0].trigger('click')
      await finish('task-1')
      expect(openTask).not.toHaveBeenCalled()

      await rows()[2].trigger('click')
      await finish('task-1')
      expect(openTask).toHaveBeenCalledTimes(1)
      expect(isSelected(rows()[2])).toBe(true)

      await rows()[1].trigger('click')
      await finish('task-2')
      expect(openTask).toHaveBeenCalledTimes(1)
    })
  })

  describe('desktop banner', () => {
    it('clicking the enable button calls setPreferenceEnabled with the test payload', async () => {
      await wrapper.find('button.desktop-banner-action:not(.ghost)').trigger('click')
      expect(setPreferenceEnabledMock).toHaveBeenCalledWith(
        true,
        expect.objectContaining({
          title: 'notifications.desktop.test_notification_title',
          body: 'notifications.desktop.test_notification_body',
          onClick: expect.any(Function)
        })
      )
    })

    it('clicking the dismiss button calls dismissBanner', async () => {
      await wrapper.find('button.desktop-banner-action.ghost').trigger('click')
      expect(dismissBannerMock).toHaveBeenCalled()
    })

    it('enable button is hidden when permission is denied', async () => {
      permission.value = 'denied'
      await nextTick()
      expect(wrapper.find('button.desktop-banner-action:not(.ghost)').exists()).toBe(false)
    })
  })

  describe('onNewNotification socket handler', () => {
    it('dispatches loadNotification when person_id matches current user', async () => {
      const dispatchSpy = vi.spyOn(store, 'dispatch').mockResolvedValue(undefined)
      getSocketHandler('notification:new')({
        person_id: 'user-1',
        notification_id: 'notification-1'
      })
      await nextTick()
      expect(dispatchSpy).toHaveBeenCalledWith('loadNotification', 'notification-1')
    })

    it('ignores events for other users', async () => {
      const dispatchSpy = vi.spyOn(store, 'dispatch').mockResolvedValue(undefined)
      getSocketHandler('notification:new')({
        person_id: 'other-user',
        notification_id: 'notification-1'
      })
      await nextTick()
      expect(dispatchSpy).not.toHaveBeenCalledWith('loadNotification', expect.anything())
    })
  })
})
