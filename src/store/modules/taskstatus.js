import { isTaskStatusClientAllowed } from '@/lib/productions'
import { sortByName } from '@/lib/sorting'
import taskStatusApi from '@/store/api/taskstatus'

import {
  LOAD_TASK_STATUSES_START,
  LOAD_TASK_STATUSES_ERROR,
  LOAD_TASK_STATUSES_END,
  EDIT_TASK_STATUS_END,
  DELETE_TASK_STATUS_END,
  RESET_ALL
} from '@/store/mutation-types'

// Mutate taskStatusMap in place, never reassign it (see tasktypes.js).
const cache = {
  taskStatusMap: new Map()
}

// A factory, not a literal: the mutations push into the list in place, and
// RESET_ALL must not hand the same array back.
const initialState = () => ({
  taskStatuses: []
})

const state = initialState()

// The edit form of a concept comment gives no production: it takes the one
// of the route.
const getProductionId = (projectId, rootState) =>
  projectId || rootState?.route?.params?.production_id

const isTaskStatusAllowedForRole = (taskStatus, role, production) => {
  if (['admin', 'manager', 'supervisor'].includes(role)) {
    return true
  } else if (role === 'client') {
    return (
      Boolean(taskStatus) && isTaskStatusClientAllowed(production, taskStatus)
    )
  } else {
    return Boolean(taskStatus?.is_artist_allowed)
  }
}

const getters = {
  taskStatus: (
    state // Wrong naming, keep it for compatibility
  ) => state.taskStatuses.filter(taskStatus => !taskStatus.archived),
  taskStatuses: state =>
    state.taskStatuses.filter(taskStatus => !taskStatus.archived),
  archivedTaskStatus: state =>
    state.taskStatuses.filter(taskStatus => taskStatus.archived),
  taskStatusMap: state => cache.taskStatusMap,
  editTaskStatus: state => state.editTaskStatus,
  deleteTaskStatus: state => state.deleteTaskStatus,

  taskStatusForCurrentUser: (state, getters, rootState, rootGetters) => {
    const statuses = rootGetters.productionTaskStatuses
    if (
      rootGetters.isCurrentUserManager ||
      rootGetters.isCurrentUserSupervisor
    ) {
      return statuses
    } else if (rootGetters.isCurrentUserClient) {
      return statuses.filter(taskStatus =>
        isTaskStatusClientAllowed(rootGetters.currentProduction, taskStatus)
      )
    } else {
      return statuses.filter(taskStatus => {
        return taskStatus.is_artist_allowed
      })
    }
  },

  // Zou checks a status against the role of the user on the production of
  // the task, which the route does not give on My Tasks.
  isTaskStatusAllowedForCurrentUser:
    (state, getters, rootState, rootGetters) => (projectId, taskStatus) => {
      const productionId = getProductionId(projectId, rootState)
      return isTaskStatusAllowedForRole(
        taskStatus,
        rootGetters.currentUserRoleForProduction(productionId),
        rootGetters.productionMap.get(productionId)
      )
    },

  getTaskStatusForCurrentUser:
    (state, getters, rootState, rootGetters) =>
    (projectId, forConcept = false) => {
      const productionId = getProductionId(projectId, rootState)
      const role = rootGetters.currentUserRoleForProduction(productionId)
      const production = rootGetters.productionMap.get(productionId)
      const statuses = forConcept
        ? getters.taskStatuses
        : rootGetters.getProductionTaskStatuses(productionId)
      return statuses.filter(
        status =>
          Boolean(status.for_concept) === forConcept &&
          isTaskStatusAllowedForRole(status, role, production)
      )
    },

  getTaskStatus: state => id => {
    return state.taskStatuses.find(taskStatus => taskStatus.id === id)
  }
}

const actions = {
  async loadTaskStatuses({ commit }) {
    commit(LOAD_TASK_STATUSES_START)
    try {
      const taskStatuses = await taskStatusApi.getTaskStatuses()
      commit(LOAD_TASK_STATUSES_END, taskStatuses)
    } catch (err) {
      commit(LOAD_TASK_STATUSES_ERROR)
      throw err
    }
  },

  async loadTaskStatus({ commit }, taskStatusId) {
    const taskStatus = await taskStatusApi.getTaskStatus(taskStatusId)
    commit(EDIT_TASK_STATUS_END, taskStatus)
  },

  newTaskStatus({ commit, state }, form) {
    return taskStatusApi.newTaskStatus(form).then(taskStatus => {
      commit(EDIT_TASK_STATUS_END, taskStatus)
      Promise.resolve(taskStatus)
    })
  },

  saveTaskStatus({ commit, state }, form) {
    return taskStatusApi.updateTaskStatus(form).then(taskStatus => {
      commit(EDIT_TASK_STATUS_END, taskStatus)
      Promise.resolve(taskStatus)
    })
  },

  updateTaskStatusPriority({ commit, state }, form) {
    return taskStatusApi.updateTaskStatusPriority(form).then(taskStatus => {
      commit(EDIT_TASK_STATUS_END, taskStatus)
      Promise.resolve(taskStatus)
    })
  },

  editTaskStatusLink({ commit, state }, data) {
    return taskStatusApi.updateTaskStatusLink(data)
  },

  reorderTaskStatusLinks({ commit }, { projectId, taskStatusIds }) {
    if (!taskStatusIds?.length) return Promise.resolve()
    return taskStatusApi.reorderTaskStatusLinks(projectId, taskStatusIds)
  },

  deleteTaskStatus({ commit, state }, taskStatus) {
    return taskStatusApi.deleteTaskStatus(taskStatus).then(() => {
      commit(DELETE_TASK_STATUS_END, taskStatus)
      Promise.resolve(taskStatus)
    })
  }
}

const mutations = {
  [LOAD_TASK_STATUSES_START](state) {
    state.taskStatuses = []
    cache.taskStatusMap.clear()
  },

  [LOAD_TASK_STATUSES_ERROR](state) {
    state.taskStatuses = []
    cache.taskStatusMap.clear()
  },

  [LOAD_TASK_STATUSES_END](state, taskStatuses) {
    state.taskStatuses = sortByName(taskStatuses)
    cache.taskStatusMap.clear()
    taskStatuses.forEach(taskStatus => {
      if (taskStatus.is_artist_allowed === null) {
        taskStatus.is_artist_allowed = true
      }
      if (taskStatus.is_client_allowed === null) {
        taskStatus.is_client_allowed = false
      }
      cache.taskStatusMap.set(taskStatus.id, taskStatus)
    })
  },

  [EDIT_TASK_STATUS_END](state, newTaskStatus) {
    let taskStatus = cache.taskStatusMap.get(newTaskStatus.id)
    if (newTaskStatus.is_default) {
      state.taskStatuses.forEach(status => {
        if (
          status.is_default &&
          status.id !== newTaskStatus.id &&
          Boolean(status.for_concept) === Boolean(newTaskStatus.for_concept)
        )
          status.is_default = false
      })
    }

    if (taskStatus && taskStatus.id) {
      taskStatus = state.taskStatuses.find(
        taskStatus => taskStatus.id === newTaskStatus.id
      )
      Object.assign(taskStatus, newTaskStatus)
      cache.taskStatusMap.set(taskStatus.id, taskStatus)
    } else {
      state.taskStatuses.push(newTaskStatus)
      cache.taskStatusMap.set(newTaskStatus.id, newTaskStatus)
    }
    state.taskStatuses = sortByName(state.taskStatuses)
  },

  [DELETE_TASK_STATUS_END](state, taskStatusToDelete) {
    const taskStatusToDeleteIndex = state.taskStatuses.findIndex(
      taskStatus => taskStatus.id === taskStatusToDelete.id
    )
    if (taskStatusToDeleteIndex >= 0) {
      state.taskStatuses.splice(taskStatusToDeleteIndex, 1)
    }
    cache.taskStatusMap.delete(taskStatusToDelete.id)
  },

  [RESET_ALL](state) {
    Object.assign(state, initialState())
    cache.taskStatusMap.clear()
  }
}

export default {
  state,
  getters,
  actions,
  mutations,
  cache
}
