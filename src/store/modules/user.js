import peopleApi from '@/store/api/people'
import {
  isNewestClosuresLoad,
  startClosuresLoad
} from '@/store/modules/closures'
import peopleStore from '@/store/modules/people'
import taskStatusStore from '@/store/modules/taskstatus'
import auth from '@/lib/auth'
import { isLatestTaskComment, isPostedSince } from '@/lib/comments'
import { sortTasks } from '@/lib/sorting'
import { indexSearch, buildTaskIndex } from '@/lib/indexing'
import { getKeyWords } from '@/lib/filtering'
import { addSavedRow, getSavedList } from '@/lib/searchfilters'
import { isNotFound } from '@/lib/errors'
import { populateTask } from '@/lib/models'
import { canOpenTeamSchedule } from '@/lib/people'
import stringHelpers from '@/lib/string'
import { getFirstDayOfWeek } from '@/lib/week'

import {
  coercePublicKeyFromJSON,
  coerceCredentialInfoToJSON,
  coerceTwoFactorPayload
} from '@/lib/webauthn'

import {
  USER_LOGIN,
  USER_LOGOUT,
  USER_LOGIN_FAIL,
  USER_RELOAD_END,
  USER_SAVE_PROFILE_LOADING,
  USER_SAVE_PROFILE_ERROR,
  USER_SAVE_PROFILE_SUCCESS,
  USER_CHANGE_PASSWORD_LOADING,
  USER_CHANGE_PASSWORD_ERROR,
  USER_CHANGE_PASSWORD_SUCCESS,
  USER_CHANGE_PASSWORD_UNVALID,
  USER_ENABLE_TOTP_SUCCESS,
  USER_DISABLE_TOTP_SUCCESS,
  USER_ENABLE_EMAIL_OTP_SUCCESS,
  USER_DISABLE_EMAIL_OTP_SUCCESS,
  USER_EMAIL_OTP_SENT,
  USER_REGISTER_FIDO_SUCCESS,
  USER_UNREGISTER_FIDO_SUCCESS,
  USER_LOAD_TODOS_START,
  USER_LOAD_TODOS_END,
  USER_LOAD_TODOS_ERROR,
  USER_LOAD_DONE_TASKS_END,
  USER_LOAD_TIME_SPENTS_END,
  REGISTER_USER_TASKS,
  SET_TODOS_SEARCH,
  LOAD_USER_FILTERS_END,
  UPDATE_USER_FILTER,
  LOAD_USER_FILTER_GROUPS_END,
  LOAD_USER_FILTER_GROUPS_ERROR,
  UPDATE_USER_FILTER_GROUP,
  SET_SEARCH_POSITIONS,
  SAVE_TODO_SEARCH_END,
  REMOVE_TODO_SEARCH_END,
  SAVE_PAGE_SEARCH_END,
  REMOVE_PAGE_SEARCH_END,
  SAVE_PAGE_SEARCH_FILTER_GROUP_END,
  REMOVE_PAGE_SEARCH_FILTER_GROUP_END,
  ADD_SELECTED_TASK,
  REMOVE_SELECTED_TASK,
  CLEAR_SELECTED_TASKS,
  SET_TIME_SPENT,
  UPLOAD_AVATAR_END,
  CHANGE_AVATAR_FILE,
  CLEAR_AVATAR,
  EDIT_PEOPLE_END,
  DISABLE_TWO_FACTOR_AUTHENTICATION_END,
  LOAD_TASK_END,
  NEW_TASK_COMMENT_END,
  SET_TASK_LAST_COMMENT,
  SET_TODO_LIST_SCROLL_POSITION,
  SAVE_ASSET_SEARCH_END,
  REMOVE_ASSET_SEARCH_END,
  SAVE_ASSET_SEARCH_FILTER_GROUP_END,
  REMOVE_ASSET_SEARCH_FILTER_GROUP_END,
  SAVE_SHOT_SEARCH_END,
  REMOVE_SHOT_SEARCH_END,
  SAVE_SHOT_SEARCH_FILTER_GROUP_END,
  REMOVE_SHOT_SEARCH_FILTER_GROUP_END,
  SAVE_EDIT_SEARCH_END,
  REMOVE_EDIT_SEARCH_END,
  SAVE_SEQUENCE_SEARCH_END,
  REMOVE_SEQUENCE_SEARCH,
  ADD_EPISODE_SEARCH,
  REMOVE_EPISODE_SEARCH,
  SAVE_BREAKDOWN_SEARCH_END,
  REMOVE_BREAKDOWN_SEARCH_END,
  SAVE_BREAKDOWN_SEARCH_FILTER_GROUP_END,
  REMOVE_BREAKDOWN_SEARCH_FILTER_GROUP_END,
  SAVE_TASK_SEARCH_END,
  REMOVE_TASK_SEARCH_END,
  SAVE_PEOPLE_SEARCH_END,
  REMOVE_PEOPLE_SEARCH_END,
  SAVE_PERSON_TASKS_SEARCH_END,
  REMOVE_PERSON_TASKS_SEARCH_END,
  LOAD_PRODUCTION_STATUS_END,
  LOAD_BACKGROUNDS_END,
  LOAD_DEPARTMENTS_END,
  LOAD_CLOSURES_END,
  LOAD_STUDIOS_END,
  LOAD_TASK_STATUSES_END,
  LOAD_TASK_TYPES_END,
  LOAD_PEOPLE_END,
  LOAD_CUSTOM_ACTIONS_END,
  LOAD_STATUS_AUTOMATIONS_END,
  LOAD_ASSET_TYPES_END,
  LOAD_PLUGINS_END,
  SET_NOTIFICATION_COUNT,
  SET_USER_LIMIT,
  SET_USER_PROJECT_ROLE,
  SET_USER_PROJECT_ROLES,
  LOAD_OPEN_PRODUCTIONS_END,
  RESET_ALL,
  SET_CURRENT_PRODUCTION
} from '@/store/mutation-types'

const helpers = {
  getTaskStatus(taskStatusId) {
    return taskStatusStore.cache.taskStatusMap.get(taskStatusId)
  }
}

const cache = {
  doneIndex: {},
  doneTasks: [],
  todosIndex: {}
}

// The day of the last time spents read: the timesheet steps from a day to the
// next faster than Zou answers, and the answer for a day left since must not
// replace the time spents shown.
let timeSpentsRead = null

// A read of the user can answer after a newer one, or after a change made in
// this tab, with older values: put back, they would turn a 2FA method on
// again, and the Profile form would send them to Zou.
let userReads = 0
let appliedUserRead = 0
let userChanges = 0

// Zou's order (TWO_FACTOR_FALLBACKS), so the page agrees with it until a
// reload.
const TWO_FACTOR_FALLBACKS = {
  totp: ['fido', 'email_otp'],
  email_otp: ['fido', 'totp'],
  fido: ['totp', 'email_otp']
}

const preferNextTwoFactor = (user, method) => {
  if (user.preferred_two_factor_authentication !== method) return
  user.preferred_two_factor_authentication =
    TWO_FACTOR_FALLBACKS[method].find(next => user[`${next}_enabled`]) ?? null
}

// The page lists hold the arrays of userFilters and userFilterGroups from
// their load, and the other lists read them: what a list saves or removes
// lands here too, or its next load undoes it.
const addToFilters = (filters, listType, key, entry) => {
  addSavedRow(getSavedList(filters, listType, key), entry)
}

const removeFromFilters = (filters, listType, entry) => {
  Object.values(filters[listType] || {}).forEach(entries => {
    const index = entries.findIndex(({ id }) => id === entry.id)
    if (index >= 0) entries.splice(index, 1)
  })
}

// A list keeps the rows and the arrays of its last load until the next one,
// which a page with its data in cache does not make: a new load updates them
// rather than replacing them, or the list would miss the later edits, and the
// rows added or deleted from another tab. The object that holds them stays
// too: a list load reads it before its requests, and adds its array there.
const reuseRows = (previousLists, lists) => {
  const listsOf = filters =>
    Object.values(filters).flatMap(projectLists => Object.values(projectLists))
  const rows = new Map(
    listsOf(previousLists)
      .flat()
      .map(row => [row.id, row])
  )
  listsOf(lists).forEach(list => {
    list.forEach((row, index) => {
      if (rows.has(row.id)) list[index] = Object.assign(rows.get(row.id), row)
    })
  })
  // Zou leaves out a list that has no row left.
  Object.entries(previousLists).forEach(([listType, projectLists]) => {
    if (!lists[listType]) lists[listType] = {}
    Object.entries(projectLists).forEach(([key, list]) => {
      list.splice(0, list.length, ...(lists[listType][key] || []))
      lists[listType][key] = list
    })
  })
  return Object.assign(previousLists, lists)
}

const initialState = {
  user: null,
  isAuthenticated: false,
  // projectId -> explicit role of the current user on that production,
  // absent entries mean the global role applies (from the user context)
  projectRoles: {},
  // email -> codes sent by email in the page: each one makes Zou refuse the
  // codes of the earlier emails
  emailOTPCodesSent: {},

  avatarFormData: null,
  isSaveProfileLoading: false,
  isSaveProfileLoadingError: false,

  changePassword: {
    isLoading: false,
    isError: false,
    isSuccess: false,
    isValid: true
  },

  isTodosLoading: false,
  isTodosLoadingError: false,
  todos: [],
  todoMap: new Map(),
  displayedTodos: [],
  displayedDoneTasks: [],
  todosSearchText: '',
  doneSelectionGrid: new Set(),
  todoSelectionGrid: new Set(),
  todoSearchQueries: [],
  userFilters: {},
  userFilterGroups: {},
  todoListScrollPosition: 0,

  // the day of the time spents of the map
  timeSpentDate: null,
  timeSpentMap: {},
  timeSpentTotal: 0,

  plugins: []
}

// A new load fills the lists in place: each session gets lists of its own.
const freshState = () => ({
  ...initialState,
  userFilters: {},
  userFilterGroups: {}
})

const state = freshState()

// The role of the user on a production: the role of their team link when one
// is set, their global role otherwise. Admin is a global-only role, as in Zou:
// an admin keeps it whatever their link says, and a link holding it, invalid
// data the API never accepted, counts as the global role.
const productionRole = (state, productionId) => {
  const role = state.user?.role
  const linkRole = productionId && state.projectRoles?.[productionId]
  if (role === 'admin' || !linkRole || linkRole === 'admin') return role
  return linkRole
}

// Keyed on the route rather than on currentProduction: the latter is never
// cleared, so it would leak a project role onto studio-wide pages.
const routeRole = (state, rootState) =>
  productionRole(state, rootState?.route?.params?.production_id)

// The pages whose saved searches hold their whole URL query: the `type` of
// their SearchQueryList, which names their getters and their actions, then
// the list type Zou files their searches under. Most are outside any
// production; the others file them under the current one.
const PAGE_SEARCHES = [
  { type: 'allTasks', listType: 'alltasks' },
  { type: 'mainSchedule', listType: 'mainschedule' },
  { type: 'teamSchedule', listType: 'teamschedule' },
  { type: 'newsFeed', listType: 'newsfeed' },
  { type: 'productionNewsFeed', listType: 'newsfeed', isInProduction: true },
  { type: 'timesheets', listType: 'timesheets' },
  { type: 'notifications', listType: 'notifications' },
  { type: 'bots', listType: 'bots' },
  { type: 'myChecks', listType: 'mychecks' },
  { type: 'eventLogs', listType: 'eventlogs' },
  { type: 'loginLogs', listType: 'loginlogs' },
  { type: 'assetLibrary', listType: 'assetlibrary' },
  { type: 'concepts', listType: 'concepts', isInProduction: true },
  {
    type: 'breakdownFilters',
    listType: 'breakdownfilters',
    isInProduction: true
  },
  { type: 'assetTypeStats', listType: 'assettypestats', isInProduction: true },
  { type: 'sequenceStats', listType: 'sequencestats', isInProduction: true },
  { type: 'episodeStats', listType: 'episodestats', isInProduction: true },
  { type: 'team', listType: 'team', isInProduction: true },
  { type: 'quotas', listType: 'quotas', isInProduction: true },
  {
    type: 'productionSchedule',
    listType: 'productionschedule',
    isInProduction: true
  }
]

const pageSearchGetters = Object.fromEntries(
  PAGE_SEARCHES.flatMap(({ type, listType, isInProduction }) => {
    // Zou files the searches out of any production under "all"
    const listOf = (filters, rootGetters) =>
      filters[listType]?.[
        isInProduction ? rootGetters.currentProduction?.id : 'all'
      ] || []
    return [
      [
        `${type}SearchQueries`,
        (state, getters, rootState, rootGetters) =>
          listOf(state.userFilters, rootGetters)
      ],
      [
        `${type}SearchFilterGroups`,
        (state, getters, rootState, rootGetters) =>
          listOf(state.userFilterGroups, rootGetters)
      ]
    ]
  })
)

const pageSearchActions = Object.fromEntries(
  PAGE_SEARCHES.flatMap(({ type, listType, isInProduction }) => {
    const name = stringHelpers.capitalize(type)
    const productionIdOf = rootGetters =>
      isInProduction ? rootGetters.currentProduction.id : null
    return [
      [
        `save${name}Search`,
        async ({ commit, rootGetters }, searchFilter) => {
          const productionId = productionIdOf(rootGetters)
          const searchQuery = await peopleApi.createFilter(
            listType,
            searchFilter,
            productionId,
            null
          )
          commit(SAVE_PAGE_SEARCH_END, { listType, productionId, searchQuery })
          return searchQuery
        }
      ],
      [
        `remove${name}Search`,
        async ({ commit }, searchQuery) => {
          await peopleApi.removeFilter(searchQuery)
          commit(REMOVE_PAGE_SEARCH_END, { listType, searchQuery })
        }
      ],
      [
        `save${name}SearchFilterGroup`,
        async (
          { commit, rootGetters },
          { name, color, is_shared, department_id }
        ) => {
          const productionId = productionIdOf(rootGetters)
          const filterGroup = await peopleApi.createFilterGroup(
            listType,
            name,
            color,
            productionId,
            is_shared,
            department_id
          )
          commit(SAVE_PAGE_SEARCH_FILTER_GROUP_END, {
            listType,
            productionId,
            filterGroup
          })
          return filterGroup
        }
      ],
      [
        `remove${name}SearchFilterGroup`,
        async ({ commit }, filterGroup) => {
          await peopleApi.removeFilterGroup(filterGroup)
          commit(REMOVE_PAGE_SEARCH_FILTER_GROUP_END, { listType, filterGroup })
        }
      ]
    ]
  })
)

const getters = {
  user: state => state.user,
  isAuthenticated: state => state.isAuthenticated,
  emailOTPCodesSent: state => state.emailOTPCodesSent,
  isCurrentUserManager: (state, getters, rootState) =>
    state.user && ['admin', 'manager'].includes(routeRole(state, rootState)),
  isCurrentUserAdmin: state => state.user && state.user.role === 'admin',
  isCurrentUserArtist: (state, getters, rootState) =>
    state.user && ['user', 'vendor'].includes(routeRole(state, rootState)),
  isCurrentUserSupervisor: (state, getters, rootState) =>
    state.user && routeRole(state, rootState) === 'supervisor',
  isCurrentUserClient: (state, getters, rootState) =>
    state.user && routeRole(state, rootState) === 'client',
  isCurrentUserVendor: (state, getters, rootState) =>
    state.user && routeRole(state, rootState) === 'vendor',

  currentUserRoleForProduction: state => productionId =>
    state.user ? productionRole(state, productionId) : null,
  currentUserEffectiveRole: (state, getters, rootState) =>
    getters.currentUserRoleForProduction(
      rootState.productions.currentProduction?.id
    ),
  isCurrentUserProductionManager: (state, getters) =>
    state.user?.role === 'admin' ||
    getters.currentUserEffectiveRole === 'manager',
  isCurrentUserProductionSupervisor: (state, getters) =>
    getters.currentUserEffectiveRole === 'supervisor',
  // Mirrors zou: managers of the production, and supervisors of the task
  // department (a supervisor without department supervises everything).
  canValidatePreviewFiles: (state, getters, rootState, rootGetters) => task => {
    if (!state.user) return false
    const role = getters.currentUserRoleForProduction(task?.project_id)
    if (state.user.role === 'admin' || role === 'manager') return true
    if (role !== 'supervisor') return false
    const departments = state.user.departments || []
    const taskType = rootGetters.taskTypeMap.get(task?.task_type_id)
    return (
      departments.length === 0 || departments.includes(taskType?.department_id)
    )
  },
  // Mirrors zou's metadata access for the trim handles, data keys without a
  // descriptor: admins anywhere, managers and supervisors without department
  // when they belong to the production team.
  canEditTrim: (state, getters, rootState, rootGetters) => task => {
    if (!state.user) return false
    if (state.user.role === 'admin') return true
    const production = rootGetters.productionMap.get(task?.project_id)
    if (!production?.team?.includes(state.user.id)) return false
    const role = getters.currentUserRoleForProduction(task?.project_id)
    if (role === 'manager') return true
    return role === 'supervisor' && !(state.user.departments || []).length
  },
  // Status changes set the real dates of a task. The expert mode of the
  // instance lets the studio managers set them too, the only ones zou reads
  // them from at the import.
  canEditRealDates: (state, getters, rootState, rootGetters) =>
    rootGetters.isExpertMode && getters.isCurrentUserAdmin === true,
  // The rule of the route of the page, whatever production is shown.
  canOpenTeamSchedule: (state, getters, rootState, rootGetters) =>
    canOpenTeamSchedule(
      state.user,
      state.projectRoles,
      rootGetters.openProductions
    ),
  // Mirrors zou: admins, the person, the managers of a production of the
  // person, and its supervisors sharing a department with the person (a
  // supervisor without department supervises everybody). Nobody reads the
  // days off of a bot. Zou also counts the closed productions, not loaded
  // here.
  canReadDaysOff: (state, getters, rootState, rootGetters) => personId => {
    if (!state.user) return false
    // The person map keeps its identity: the version read makes a computed
    // over the rule follow the changes of the person.
    rootState.people.personMapVersion // eslint-disable-line no-unused-expressions
    const person = rootGetters.personMap.get(personId)
    if (person?.is_bot) return false
    if (state.user.role === 'admin' || state.user.id === personId) return true
    const roles = rootGetters.openProductions
      .filter(production => production.team?.includes(personId))
      .map(production => getters.currentUserRoleForProduction(production.id))
    if (roles.includes('manager')) return true
    if (!roles.includes('supervisor')) return false
    const departments = state.user.departments || []
    return (
      departments.length === 0 ||
      departments.some(id => person?.departments?.includes(id))
    )
  },
  use12HourClock: state => Boolean(state.user?.use_12_hour_clock),
  isSaveProfileLoading: state => state.isSaveProfileLoading,
  isSaveProfileLoadingError: state => state.isSaveProfileLoadingError,
  changePassword: state => state.changePassword,
  dateFormat: state => state.user?.display_date_format || 'YYYY-MM-DD',
  firstDayOfWeek: state => getFirstDayOfWeek(state.user),

  todoMap: state => state.todoMap,
  displayedTodos: state => state.displayedTodos,
  displayedDoneTasks: state => state.displayedDoneTasks,
  doneSelectionGrid: state => state.doneSelectionGrid,
  todosSearchText: state => state.todosSearchText,
  todoSelectionGrid: state => state.todoSelectionGrid,
  todoSearchQueries: state => state.todoSearchQueries,
  ...pageSearchGetters,
  userFilters: state => state.userFilters,
  userFilterGroups: state => state.userFilterGroups,
  isTodosLoading: state => state.isTodosLoading,
  isTodosLoadingError: state => state.isTodosLoadingError,
  todoListScrollPosition: state => state.todoListScrollPosition,

  timeSpentDate: state => state.timeSpentDate,
  timeSpentMap: state => state.timeSpentMap,
  timeSpentTotal: state => state.timeSpentTotal,

  plugins: state => state.plugins,
  studioPlugins: state =>
    state.plugins.filter(plugin => plugin.frontend_studio_enabled),
  projectPlugins: state =>
    state.plugins.filter(plugin => plugin.frontend_project_enabled)
}

// Zou stores the new code before it mails it: past the time limit, the code
// of the earlier email may already be refused, so the request counts too.
const countEmailOTPSent = (request, commit, email) =>
  request.then(
    () => commit(USER_EMAIL_OTP_SENT, email),
    err => {
      if (err.isTimeout) commit(USER_EMAIL_OTP_SENT, email)
      throw err
    }
  )

// Zou sends the session cookie again on a new 2FA method, without the
// restriction of a mandatory setup: the tabs waiting on that setup page read
// the user again.
const postSetupSession = user => auth.postLoginMessage(user)

const actions = {
  async reloadUser({ commit, dispatch, state }) {
    const read = ++userReads
    const changes = userChanges
    const { user } = await peopleApi.getAuthenticatedUser()
    // Only a newer answer already taken wins: a newer read can still fail.
    if (read < appliedUserRead) return
    if (changes !== userChanges) return dispatch('reloadUser')
    appliedUserRead = read
    // Another tab logged in under another account: its message tells this
    // one, or nothing does (a browser without BroadcastChannel, a frozen tab)
    // until a socket reconnect or a person:update.
    if (state.user && user && user.id !== state.user.id) {
      return dispatch('leaveReplacedSession')
    }
    commit(USER_RELOAD_END, user)
  },

  async saveUserLocale({ commit, state }, locale) {
    await peopleApi.updatePersonLocale(state.user.id, locale)
    commit(USER_SAVE_PROFILE_SUCCESS, { id: state.user.id, locale })
  },

  saveProfile({ commit, state }, payload) {
    commit(USER_SAVE_PROFILE_LOADING)
    payload.form.id = state.user.id
    const credentials = payload.currentPassword
      ? {
          current_password: payload.currentPassword,
          ...coerceTwoFactorPayload(payload.twoFactorPayload)
        }
      : undefined
    return peopleApi
      .updatePerson(payload.form, credentials)
      .then(() => {
        commit(USER_SAVE_PROFILE_SUCCESS, payload.form)
      })
      .catch(err => {
        console.error(err)
        commit(USER_SAVE_PROFILE_ERROR)
        throw err
      })
  },

  async checkNewPasswordValidityAndSave({ commit }, { form }) {
    if (!auth.isPasswordValid(form.password, form.password2)) {
      commit(USER_CHANGE_PASSWORD_UNVALID)
      return
    }
    commit(USER_CHANGE_PASSWORD_LOADING)
    try {
      await peopleApi.changePassword(form)
      commit(USER_CHANGE_PASSWORD_SUCCESS)
    } catch (err) {
      commit(USER_CHANGE_PASSWORD_ERROR)
    }
  },

  preEnableTOTP({ state }) {
    return peopleApi.preEnableTOTP()
  },

  enableTOTP({ commit, state }, { totp, twoFactorPayload }) {
    return peopleApi
      .enableTOTP(totp, coerceTwoFactorPayload(twoFactorPayload))
      .then(OTPRecoveryCodes => {
        commit(USER_ENABLE_TOTP_SUCCESS)
        postSetupSession(state.user)
        return OTPRecoveryCodes
      })
  },

  disableTOTP({ commit, state }, twoFactorPayload) {
    return peopleApi
      .disableTOTP(coerceTwoFactorPayload(twoFactorPayload))
      .then(() => {
        commit(USER_DISABLE_TOTP_SUCCESS)
      })
  },

  preEnableEmailOTP({ commit, state }) {
    const request = peopleApi.preEnableEmailOTP()
    return countEmailOTPSent(request, commit, state.user.email)
  },

  enableEmailOTP({ commit, state }, { otp, twoFactorPayload }) {
    return peopleApi
      .enableEmailOTP(otp, coerceTwoFactorPayload(twoFactorPayload))
      .then(OTPRecoveryCodes => {
        commit(USER_ENABLE_EMAIL_OTP_SUCCESS)
        postSetupSession(state.user)
        return OTPRecoveryCodes
      })
  },

  sendEmailOTP({ commit, state }, email) {
    return countEmailOTPSent(peopleApi.sendEmailOTP(email), commit, email)
  },

  disableEmailOTP({ commit, state }, twoFactorPayload) {
    return peopleApi
      .disableEmailOTP(coerceTwoFactorPayload(twoFactorPayload))
      .then(() => {
        commit(USER_DISABLE_EMAIL_OTP_SUCCESS)
      })
  },

  preRegisterFIDO({ commit, state }) {
    return peopleApi
      .preRegisterFIDO()
      .then(body => coercePublicKeyFromJSON(body))
  },

  registerFIDO(
    { commit, state },
    { registrationResponse, deviceName, twoFactorPayload }
  ) {
    return peopleApi
      .registerFIDO(
        coerceCredentialInfoToJSON(registrationResponse),
        deviceName,
        coerceTwoFactorPayload(twoFactorPayload)
      )
      .then(OTPRecoveryCodes => {
        commit(USER_REGISTER_FIDO_SUCCESS, deviceName)
        postSetupSession(state.user)
        return OTPRecoveryCodes
      })
  },

  getFIDOChallenge({ commit, state }, email) {
    return peopleApi
      .getFIDOChallenge(email)
      .then(body => coercePublicKeyFromJSON(body))
  },

  async unregisterFIDO({ commit }, { deviceName, twoFactorPayload }) {
    await peopleApi.unregisterFIDO(
      deviceName,
      coerceTwoFactorPayload(twoFactorPayload)
    )
    commit(USER_UNREGISTER_FIDO_SUCCESS, deviceName)
  },

  newRecoveryCodes({ commit, state }, twoFactorPayload) {
    return peopleApi.newRecoveryCodes(coerceTwoFactorPayload(twoFactorPayload))
  },

  async loadTodos({ commit, state, rootGetters }, { date, forced = false }) {
    const userFilters = rootGetters.userFilters
    const taskTypeMap = rootGetters.taskTypeMap

    if (state.todos.length === 0 || forced) {
      commit(USER_LOAD_TODOS_START)
      timeSpentsRead = date
      try {
        const tasks = await peopleApi.loadTodos()
        const timeSpents = await peopleApi.loadTimeSpents(date)
        commit(USER_LOAD_TODOS_END, { tasks, userFilters, taskTypeMap })
        commit(REGISTER_USER_TASKS, { tasks })
        if (timeSpentsRead === date) {
          commit(USER_LOAD_TIME_SPENTS_END, { date, timeSpents })
        }
        return tasks
      } catch (err) {
        console.error(err)
        commit(USER_LOAD_TODOS_ERROR)
      }
    }
  },

  // pget resolves null on a 2xx response that carries no JSON body (proxy
  // maintenance page): default these lists so the mutations can iterate.
  async loadDoneTasks({ commit, state, rootGetters }) {
    const doneTasks = (await peopleApi.loadDone()) || []
    commit(USER_LOAD_DONE_TASKS_END, doneTasks)
    commit(REGISTER_USER_TASKS, { tasks: doneTasks })
    return doneTasks
  },

  async loadUserTimeSpents({ commit }, { date }) {
    timeSpentsRead = date
    const timeSpents = (await peopleApi.loadTimeSpents(date)) || []
    if (timeSpentsRead === date) {
      commit(USER_LOAD_TIME_SPENTS_END, { date, timeSpents })
    }
  },

  async loadTasksToCheck({ commit }, params = {}) {
    const result = (await peopleApi.loadTasksToCheck({
      ...params,
      page: params.page || 1
    })) || { data: [], stats: { total: 0 }, is_more: false }
    commit(REGISTER_USER_TASKS, { tasks: result.data })
    return result
  },

  loadTasksToCheckFilterValues() {
    return peopleApi.loadTasksToCheckFilterValues()
  },

  async uploadAvatar({ commit, state }, formData) {
    await peopleApi.postAvatar(state.user.id, formData || state.avatarFormData)
    commit(UPLOAD_AVATAR_END, state.user.id)
  },

  async clearAvatar({ commit, state }) {
    await peopleApi.clearAvatar()
    commit(CLEAR_AVATAR, state.user.id)
  },

  setTodosSearch({ commit, state }, searchText) {
    commit(SET_TODOS_SEARCH, searchText)
  },

  async updateSearchFilterGroup({ commit }, searchFilterGroup) {
    const saved = await peopleApi.updateFilterGroup(searchFilterGroup)
    commit(UPDATE_USER_FILTER_GROUP, { ...searchFilterGroup, ...saved })
  },

  async updateSearchFilter({ commit }, searchFilter) {
    const saved = await peopleApi.updateFilter(searchFilter)
    commit(UPDATE_USER_FILTER, { ...searchFilter, ...saved })
  },

  // The filters, or the groups, a list orders together, in their new order.
  async saveSearchPositions({ commit }, { rows, isGroup = false }) {
    const moved = rows
      .map(({ id, position: former }, position) => ({ id, former, position }))
      .filter(({ former, position }) => former !== position)
    const place = (placed, key) =>
      commit(SET_SEARCH_POSITIONS, {
        isGroup,
        positions: Object.fromEntries(placed.map(row => [row.id, row[key]]))
      })
    const update = isGroup
      ? peopleApi.updateFilterGroup
      : peopleApi.updateFilter
    // shown at once
    place(moved, 'position')
    const results = await Promise.allSettled(
      moved.map(({ id, position }) => update({ id, position }))
    )
    const refused = moved.filter(
      (row, index) => results[index].status === 'rejected'
    )
    if (refused.length) {
      // the others are saved: the list shows what Zou holds
      place(refused, 'former')
      const reasons = results
        .filter(({ status }) => status === 'rejected')
        .map(({ reason }) => reason)
      // A 404 makes the list load again, to drop a row deleted elsewhere.
      throw reasons.find(isNotFound) || reasons[0]
    }
  },

  // The saved filters and groups as Zou holds them now, for a list that met
  // one deleted from another tab.
  async loadUserSearchFilters({ commit }) {
    const [searchFilters, searchFilterGroups] = await Promise.all([
      peopleApi.getUserSearchFilters(),
      peopleApi.getUserSearchFilterGroups()
    ])
    commit(LOAD_USER_FILTERS_END, searchFilters)
    commit(LOAD_USER_FILTER_GROUPS_END, searchFilterGroups)
    return { searchFilters, searchFilterGroups }
  },

  saveTodoSearch({ commit }, searchFilter) {
    return peopleApi
      .createFilter('todos', searchFilter, null, null)
      .then(searchQuery => {
        commit(SAVE_TODO_SEARCH_END, { searchQuery })
        return searchQuery
      })
  },

  removeTodoSearch({ commit }, searchQuery) {
    return peopleApi.removeFilter(searchQuery).then(() => {
      commit(REMOVE_TODO_SEARCH_END, { searchQuery })
    })
  },

  ...pageSearchActions,

  setTodoListScrollPosition({ commit, rootGetters }, scrollPosition) {
    commit(SET_TODO_LIST_SCROLL_POSITION, scrollPosition)
  },

  loadContext({ commit, dispatch, rootGetters }) {
    const closuresLoad = startClosuresLoad()
    return peopleApi.getContext().then(async context => {
      commit(LOAD_USER_FILTERS_END, context.search_filters)
      commit(LOAD_USER_FILTER_GROUPS_END, context.search_filter_groups)
      commit(LOAD_PRODUCTION_STATUS_END, context.project_status)
      commit(LOAD_DEPARTMENTS_END, context.departments)
      commit(LOAD_STUDIOS_END, context.studios)
      if (isNewestClosuresLoad(closuresLoad)) {
        commit(LOAD_CLOSURES_END, context.closures)
      }
      commit(LOAD_BACKGROUNDS_END, context.preview_background_files)
      commit(LOAD_TASK_STATUSES_END, context.task_status)
      commit(LOAD_PEOPLE_END, {
        people: context.persons,
        production: rootGetters.currentProduction,
        userFilters: rootGetters.userFilters
      })
      commit(LOAD_CUSTOM_ACTIONS_END, context.custom_actions)
      commit(LOAD_STATUS_AUTOMATIONS_END, context.status_automations)
      commit(LOAD_ASSET_TYPES_END, context.asset_types)
      commit(SET_NOTIFICATION_COUNT, context.notification_count)
      commit(SET_USER_LIMIT, context.user_limit)
      commit(SET_USER_PROJECT_ROLES, context.project_roles)
      commit(LOAD_OPEN_PRODUCTIONS_END, context.projects)
      if (rootGetters.currentProduction) {
        commit(SET_CURRENT_PRODUCTION, rootGetters.currentProduction.id)
      }
      commit(LOAD_TASK_TYPES_END, context.task_types)
      commit(LOAD_PLUGINS_END, context.plugins)
      // A closed current production is out of the open listing: reload it,
      // since its settings pages read back from here what they saved.
      const production = rootGetters.currentProduction
      const isListed = context.projects.some(({ id }) => id === production?.id)
      if (production && !isListed) {
        await dispatch('loadProduction', production.id).catch(console.error)
      }
    })
  }
}

const mutations = {
  [USER_LOGIN](state, user) {
    state.user = peopleStore.helpers.addAdditionalInformation(user)
    state.isAuthenticated = true
  },
  [USER_LOGOUT](state) {
    state.user = null
    state.isAuthenticated = false
    state.projectRoles = {}
  },

  // The user alone: EDIT_PEOPLE_END would add a client with no open
  // production to the people list.
  [USER_RELOAD_END](state, user) {
    if (state.user && user && state.user.id === user.id) {
      Object.assign(
        state.user,
        peopleStore.helpers.addAdditionalInformation(user)
      )
    }
  },

  [SET_USER_PROJECT_ROLES](state, projectRoles) {
    state.projectRoles = projectRoles || {}
  },

  [SET_USER_PROJECT_ROLE](state, { projectId, role }) {
    const projectRoles = { ...state.projectRoles }
    if (role === null) {
      delete projectRoles[projectId]
    } else {
      projectRoles[projectId] = role
    }
    state.projectRoles = projectRoles
  },
  [USER_LOGIN_FAIL](state) {
    state.user = null
    state.isAuthenticated = false
  },

  [USER_SAVE_PROFILE_LOADING](state) {
    state.isSaveProfileLoading = true
    state.isSaveProfileLoadingError = false
  },
  [USER_SAVE_PROFILE_ERROR](state) {
    state.isSaveProfileLoading = false
    state.isSaveProfileLoadingError = true
  },

  [USER_SAVE_PROFILE_SUCCESS](state, form) {
    userChanges += 1
    Object.assign(state.user, form)
    Object.assign(
      state.user,
      peopleStore.helpers.addAdditionalInformation(state.user)
    )
    state.isSaveProfileLoading = false
    state.isSaveProfileLoadingError = false
  },

  [EDIT_PEOPLE_END](state, form) {
    if (state.user && form && state.user.id === form.id) {
      userChanges += 1
      Object.assign(state.user, form)
      Object.assign(
        state.user,
        peopleStore.helpers.addAdditionalInformation(state.user)
      )
    }
  },

  [USER_CHANGE_PASSWORD_LOADING](state) {
    state.changePassword = {
      isLoading: true,
      isError: false,
      isSuccess: false,
      isValid: true
    }
  },
  [USER_CHANGE_PASSWORD_ERROR](state) {
    state.changePassword = {
      isLoading: false,
      isError: true,
      isSuccess: false,
      isValid: true
    }
  },
  [USER_CHANGE_PASSWORD_SUCCESS](state) {
    state.changePassword = {
      isLoading: false,
      isError: false,
      isSuccess: true,
      isValid: true
    }
  },
  [USER_CHANGE_PASSWORD_UNVALID](state) {
    state.changePassword = {
      isLoading: false,
      isError: false,
      isSuccess: false,
      isValid: false
    }
  },

  [USER_ENABLE_TOTP_SUCCESS](state) {
    userChanges += 1
    state.user.totp_enabled = true
    if (!state.user.preferred_two_factor_authentication) {
      state.user.preferred_two_factor_authentication = 'totp'
    }
  },

  [USER_DISABLE_TOTP_SUCCESS](state) {
    userChanges += 1
    state.user.totp_enabled = false
    preferNextTwoFactor(state.user, 'totp')
  },

  [USER_ENABLE_EMAIL_OTP_SUCCESS](state) {
    userChanges += 1
    state.user.email_otp_enabled = true
    if (!state.user.preferred_two_factor_authentication) {
      state.user.preferred_two_factor_authentication = 'email_otp'
    }
  },

  [USER_DISABLE_EMAIL_OTP_SUCCESS](state) {
    userChanges += 1
    state.user.email_otp_enabled = false
    preferNextTwoFactor(state.user, 'email_otp')
  },

  // A new object: RESET_ALL puts back the one of initialState, which has to
  // stay empty.
  [USER_EMAIL_OTP_SENT](state, email) {
    state.emailOTPCodesSent = {
      ...state.emailOTPCodesSent,
      [email]: (state.emailOTPCodesSent[email] ?? 0) + 1
    }
  },

  [USER_REGISTER_FIDO_SUCCESS](state, deviceName) {
    userChanges += 1
    state.user.fido_enabled = true
    if (!state.user.preferred_two_factor_authentication) {
      state.user.preferred_two_factor_authentication = 'fido'
    }
    if (typeof state.user.fido_devices === 'undefined') {
      state.user.fido_devices = []
    }
    state.user.fido_devices.push(deviceName)
  },

  [USER_UNREGISTER_FIDO_SUCCESS](state, deviceName) {
    userChanges += 1
    const index = state.user.fido_devices.indexOf(deviceName)
    if (index > -1) {
      state.user.fido_devices.splice(index, 1)
    }
    if (state.user.fido_devices.length === 0) {
      state.user.fido_enabled = false
      preferNextTwoFactor(state.user, 'fido')
    }
  },

  // An admin disabling their own 2FA on the People page.
  [DISABLE_TWO_FACTOR_AUTHENTICATION_END](state, personId) {
    if (state.user && state.user.id === personId) {
      userChanges += 1
      Object.assign(state.user, {
        totp_enabled: false,
        email_otp_enabled: false,
        fido_enabled: false,
        fido_devices: [],
        preferred_two_factor_authentication: null
      })
    }
  },

  // The time spents of the day held stay, with their total, until a read
  // replaces them.
  [USER_LOAD_TODOS_START](state) {
    state.isTodosLoadingError = false
    state.isTodosLoading = true
  },

  [USER_LOAD_TODOS_END](state, { tasks, userFilters, taskTypeMap }) {
    state.isTodosLoading = false
    tasks.forEach(populateTask)
    tasks.forEach(task => {
      const taskStatus = helpers.getTaskStatus(task.task_status_id)
      task.taskStatus = taskStatus
    })
    state.todoSelectionGrid = new Set()
    state.todos = sortTasks(tasks, taskTypeMap)
    state.todoMap = new Map(tasks.map(task => [task.id, task]))
    cache.todosIndex = buildTaskIndex(tasks)
    const keywords = getKeyWords(state.todosSearchText)
    const searchResult = indexSearch(cache.todosIndex, keywords)
    state.displayedTodos = (searchResult || state.todos).filter(
      t => !t.entity_canceled
    )
    state.todoSearchQueries = getSavedList(userFilters, 'todos', 'all')
  },

  [USER_LOAD_DONE_TASKS_END](state, tasks) {
    tasks.forEach(populateTask)
    tasks.forEach(task => {
      const taskStatus = helpers.getTaskStatus(task.task_status_id)
      task.taskStatus = taskStatus
    })
    state.doneSelectionGrid = new Set()
    cache.doneIndex = buildTaskIndex(tasks)
    cache.doneTasks = tasks
    state.displayedDoneTasks = tasks
  },

  [USER_LOAD_TODOS_ERROR](state, tasks) {
    state.isTodosLoadingError = true
  },

  [CHANGE_AVATAR_FILE](state, formData) {
    state.avatarFormData = formData
  },

  [UPLOAD_AVATAR_END](state, personId) {
    if (state.user && state.user.id === personId) {
      userChanges += 1
      const timestamp = Date.now()
      state.user.avatarPath = `/api/pictures/thumbnails/persons/${state.user.id}.png?t=${timestamp}`
      state.user.has_avatar = true
    }
  },

  [NEW_TASK_COMMENT_END](state, { comment, taskId }) {
    const task = state.todos.find(task => task.id === taskId)
    // A status created after the context is missing from the store.
    const taskStatus = helpers.getTaskStatus(comment.task_status_id)

    if (task && taskStatus && isLatestTaskComment(task, comment)) {
      Object.assign(task, {
        task_status_id: taskStatus.id,
        task_status_name: taskStatus.name,
        task_status_short_name: taskStatus.short_name,
        task_status_color: taskStatus.color,
        last_comment: comment,
        last_comment_date: comment.created_at || task.last_comment_date
      })
      cache.todosIndex = buildTaskIndex(state.todos)
    }
  },

  // A task reloads on each update Zou announces, the reset that follows a
  // comment deletion included: the todo takes its status and last comment
  // date.
  [LOAD_TASK_END](state, loadedTask) {
    const task = state.todos.find(task => task.id === loadedTask.id)
    const taskStatus = helpers.getTaskStatus(loadedTask.task_status_id)

    if (task && taskStatus) {
      Object.assign(task, {
        task_status_id: taskStatus.id,
        task_status_name: taskStatus.name,
        task_status_short_name: taskStatus.short_name,
        task_status_color: taskStatus.color,
        last_comment_date: loadedTask.last_comment_date
      })
      cache.todosIndex = buildTaskIndex(state.todos)
    }
  },

  [SET_TASK_LAST_COMMENT](state, { taskId, commentId, comment }) {
    const task = state.todos.find(task => task.id === taskId)
    if (task && !isPostedSince(task.last_comment, comment, commentId)) {
      task.last_comment = comment || {}
    }
  },

  [SET_TODOS_SEARCH](state, searchText) {
    const keywords = getKeyWords(searchText)
    let searchResult = indexSearch(cache.todosIndex, keywords)
    state.todosSearchText = searchText
    state.displayedTodos = (searchResult || state.todos).filter(
      t => !t.entity_canceled
    )
    searchResult = indexSearch(cache.doneIndex, keywords)
    state.displayedDoneTasks = searchResult || cache.doneTasks
  },

  [SAVE_TODO_SEARCH_END](state, { searchQuery }) {
    addSavedRow(state.todoSearchQueries, searchQuery)
    addToFilters(state.userFilters, 'todos', 'all', searchQuery)
  },

  [REMOVE_TODO_SEARCH_END](state, { searchQuery }) {
    const queryIndex = state.todoSearchQueries.findIndex(
      query => query.id === searchQuery.id
    )
    if (queryIndex >= 0) {
      state.todoSearchQueries.splice(queryIndex, 1)
    }
    removeFromFilters(state.userFilters, 'todos', searchQuery)
  },

  [SAVE_PAGE_SEARCH_END](state, { listType, productionId, searchQuery }) {
    addToFilters(
      state.userFilters,
      listType,
      productionId || 'all',
      searchQuery
    )
  },

  [REMOVE_PAGE_SEARCH_END](state, { listType, searchQuery }) {
    removeFromFilters(state.userFilters, listType, searchQuery)
  },

  [SAVE_PAGE_SEARCH_FILTER_GROUP_END](
    state,
    { listType, productionId, filterGroup }
  ) {
    addToFilters(
      state.userFilterGroups,
      listType,
      productionId || 'all',
      filterGroup
    )
  },

  [REMOVE_PAGE_SEARCH_FILTER_GROUP_END](state, { listType, filterGroup }) {
    removeFromFilters(state.userFilterGroups, listType, filterGroup)
  },

  [ADD_SELECTED_TASK](state, validationInfo) {
    const key = `${validationInfo.x}-${validationInfo.y}`
    if (validationInfo.done) {
      state.doneSelectionGrid.add(key)
    } else {
      state.todoSelectionGrid.add(key)
    }
  },

  [REMOVE_SELECTED_TASK](state, validationInfo) {
    const key = `${validationInfo.x}-${validationInfo.y}`
    if (validationInfo.done) {
      state.doneSelectionGrid.delete(key)
    } else {
      state.todoSelectionGrid.delete(key)
    }
  },

  [CLEAR_SELECTED_TASKS](state) {
    for (const key of state.todoSelectionGrid) {
      state.todoSelectionGrid.delete(key)
    }
    for (const key of state.doneSelectionGrid) {
      state.doneSelectionGrid.delete(key)
    }
  },

  [SET_TODO_LIST_SCROLL_POSITION](state, scrollPosition) {
    state.todoListScrollPosition = scrollPosition
  },

  [LOAD_USER_FILTERS_END](state, userFilters) {
    state.userFilters = reuseRows(state.userFilters, userFilters)
  },
  [UPDATE_USER_FILTER](state, userFilter) {
    Object.keys(state.userFilters).forEach(typeName => {
      Object.keys(state.userFilters[typeName]).forEach(projectId => {
        const projectFilters = state.userFilters[typeName][projectId]
        const filter = projectFilters.find(f => f.id === userFilter.id)
        if (filter) {
          Object.assign(filter, userFilter)
        }
      })
    })
  },

  [SET_SEARCH_POSITIONS](state, { positions, isGroup }) {
    const lists = isGroup ? state.userFilterGroups : state.userFilters
    Object.values(lists)
      .flatMap(projectLists => Object.values(projectLists))
      .flat()
      .filter(row => row.id in positions)
      .forEach(row => {
        row.position = positions[row.id]
      })
  },

  [LOAD_USER_FILTER_GROUPS_ERROR](state) {},
  [LOAD_USER_FILTER_GROUPS_END](state, userFilterGroups) {
    state.userFilterGroups = reuseRows(state.userFilterGroups, userFilterGroups)
  },
  [UPDATE_USER_FILTER_GROUP](state, userFilterGroup) {
    Object.keys(state.userFilterGroups).forEach(typeName => {
      Object.keys(state.userFilterGroups[typeName]).forEach(projectId => {
        const projectFilterGroups = state.userFilterGroups[typeName][projectId]
        const filterGroup = projectFilterGroups.find(
          f => f.id === userFilterGroup.id
        )
        if (filterGroup) {
          const { department_id: formerDepartmentId } = filterGroup
          Object.assign(filterGroup, userFilterGroup)
          // update the filters in group, as Zou does: a production can hold a
          // group before any search of its list
          state.userFilters?.[typeName]?.[projectId]?.forEach(filter => {
            if (filter.search_filter_group_id === userFilterGroup.id) {
              filter.is_shared = userFilterGroup.is_shared
              if (filter.department_id === formerDepartmentId) {
                filter.department_id = filterGroup.department_id
              }
            }
          })
        }
      })
    })
  },

  // A save answered once the timesheet shows another day belongs to the day
  // left.
  [SET_TIME_SPENT](state, timeSpent) {
    if (
      state.user.id === timeSpent.person_id &&
      timeSpent.date === state.timeSpentDate
    ) {
      state.timeSpentMap[timeSpent.task_id] = timeSpent
    }
    state.timeSpentTotal =
      Object.values(state.timeSpentMap).reduce(
        (acc, timeSpent) => timeSpent.duration + acc,
        0
      ) / 60
  },

  [USER_LOAD_TIME_SPENTS_END](state, { date, timeSpents }) {
    const timeSpentMap = {}
    timeSpents.forEach(timeSpent => {
      timeSpentMap[timeSpent.task_id] = timeSpent
    })
    // set once the list is read: the day names the time spents held
    state.timeSpentDate = date
    state.timeSpentMap = timeSpentMap

    state.timeSpentTotal =
      Object.values(state.timeSpentMap).reduce(
        (acc, timeSpent) => timeSpent.duration + acc,
        0
      ) / 60
  },

  [SAVE_ASSET_SEARCH_END](state, { searchQuery, production }) {
    if (production) {
      addToFilters(state.userFilters, 'asset', production.id, searchQuery)
    }
  },

  [REMOVE_ASSET_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'asset', searchQuery)
  },

  [SAVE_ASSET_SEARCH_FILTER_GROUP_END](state, { filterGroup, production }) {
    addToFilters(state.userFilterGroups, 'asset', production.id, filterGroup)
  },

  [REMOVE_ASSET_SEARCH_FILTER_GROUP_END](state, { filterGroup }) {
    removeFromFilters(state.userFilterGroups, 'asset', filterGroup)
  },

  [SAVE_SHOT_SEARCH_END](state, { searchQuery, production }) {
    addToFilters(state.userFilters, 'shot', production.id, searchQuery)
  },

  [REMOVE_SHOT_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'shot', searchQuery)
  },

  [SAVE_SHOT_SEARCH_FILTER_GROUP_END](state, { filterGroup, production }) {
    addToFilters(state.userFilterGroups, 'shot', production.id, filterGroup)
  },

  [REMOVE_SHOT_SEARCH_FILTER_GROUP_END](state, { filterGroup }) {
    removeFromFilters(state.userFilterGroups, 'shot', filterGroup)
  },

  [SAVE_EDIT_SEARCH_END](state, { searchQuery, production }) {
    addToFilters(state.userFilters, 'edit', production.id, searchQuery)
  },

  [REMOVE_EDIT_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'edit', searchQuery)
  },

  [SAVE_SEQUENCE_SEARCH_END](state, { searchQuery, production }) {
    addToFilters(state.userFilters, 'sequence', production.id, searchQuery)
  },

  [REMOVE_SEQUENCE_SEARCH](state, searchQuery) {
    removeFromFilters(state.userFilters, 'sequence', searchQuery)
  },

  // The episodes store commits the bare search, which carries its production.
  [ADD_EPISODE_SEARCH](state, searchQuery) {
    const productionId = searchQuery.project_id
    addToFilters(state.userFilters, 'episode', productionId, searchQuery)
  },

  [REMOVE_EPISODE_SEARCH](state, searchQuery) {
    removeFromFilters(state.userFilters, 'episode', searchQuery)
  },

  [SAVE_BREAKDOWN_SEARCH_END](state, { searchQuery, production }) {
    addToFilters(state.userFilters, 'breakdown', production.id, searchQuery)
  },

  [REMOVE_BREAKDOWN_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'breakdown', searchQuery)
  },

  [SAVE_BREAKDOWN_SEARCH_FILTER_GROUP_END](state, { filterGroup, production }) {
    const productionId = production.id
    addToFilters(state.userFilterGroups, 'breakdown', productionId, filterGroup)
  },

  [REMOVE_BREAKDOWN_SEARCH_FILTER_GROUP_END](state, { filterGroup }) {
    removeFromFilters(state.userFilterGroups, 'breakdown', filterGroup)
  },

  [SAVE_TASK_SEARCH_END](state, { searchQuery, production }) {
    addToFilters(state.userFilters, 'task', production.id, searchQuery)
  },

  [REMOVE_TASK_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'task', searchQuery)
  },

  // Zou files the searches made outside of a production under "all".
  [SAVE_PEOPLE_SEARCH_END](state, { searchQuery }) {
    addToFilters(state.userFilters, 'people', 'all', searchQuery)
  },

  [REMOVE_PEOPLE_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'people', searchQuery)
  },

  [SAVE_PERSON_TASKS_SEARCH_END](state, { searchQuery }) {
    addToFilters(state.userFilters, 'persontasks', 'all', searchQuery)
  },

  [REMOVE_PERSON_TASKS_SEARCH_END](state, { searchQuery }) {
    removeFromFilters(state.userFilters, 'persontasks', searchQuery)
  },

  [LOAD_PLUGINS_END](state, plugins = []) {
    state.plugins = plugins
  },

  [CLEAR_AVATAR](state, userId) {
    if (state.user.id === userId) {
      userChanges += 1
      state.user.has_avatar = false
    }
  },

  [RESET_ALL](state) {
    Object.assign(state, freshState())
    cache.doneIndex = {}
    cache.todosIndex = {}
    cache.doneTasks = []
  }
}

export default {
  state,
  getters,
  actions,
  mutations
}
