import { groupMilestonesByDate } from '@/lib/milestones'
import scheduleApi from '@/store/api/schedule'
import {
  ADD_MILESTONE,
  ADD_MILESTONES,
  DELETE_SCHEDULE_VERSION,
  REMOVE_MILESTONE,
  SET_CURRENT_SCHEDULE_ITEMS,
  SET_SCHEDULE_ITEM_DATES,
  SET_SCHEDULE_VERSION,
  SET_SCHEDULE_VERSIONS,
  RESET_ALL
} from '@/store/mutation-types'

const initialState = {
  milestones: {},
  currentScheduleItems: [],
  scheduleVersions: []
}

const state = { ...initialState }

const getters = {
  milestonesByDate: state =>
    groupMilestonesByDate(Object.values(state.milestones)),
  currentScheduleItems: state => state.currentScheduleItems,
  scheduleVersions: state => state.scheduleVersions
}

const actions = {
  async loadScheduleItems({ commit, rootGetters }, production) {
    const scheduleItems = await scheduleApi.getScheduleItems(production)
    // A production switched during the fetch owns the schedule now.
    if (production.id === rootGetters.currentProduction?.id) {
      commit(SET_CURRENT_SCHEDULE_ITEMS, scheduleItems)
    }
    return scheduleItems
  },

  async loadAllScheduleItems({ commit }, production) {
    const scheduleItems = await scheduleApi.getAllScheduleItems(production)
    commit(SET_CURRENT_SCHEDULE_ITEMS, scheduleItems)
  },

  loadScheduleSegments({}, { production, taskTypeId = null }) {
    return scheduleApi.getScheduleSegments(production, taskTypeId)
  },

  createScheduleSegment({}, segment) {
    return scheduleApi.createScheduleSegment(segment)
  },

  updateScheduleSegment({}, segment) {
    return scheduleApi.updateScheduleSegment(segment)
  },

  deleteScheduleSegment({}, segment) {
    return scheduleApi.deleteScheduleSegment(segment)
  },

  loadAssetTypeScheduleItems({}, { production, taskType, episodeId = null }) {
    return scheduleApi.getAssetTypeScheduleItems(
      production,
      taskType,
      episodeId
    )
  },

  loadSequenceScheduleItems({}, { production, taskType, episodeId = null }) {
    return scheduleApi.getSequenceScheduleItems(production, taskType, episodeId)
  },

  loadEditScheduleItems({}, { production, taskType, episodeId = null }) {
    return scheduleApi.getEditScheduleItems(production, taskType, episodeId)
  },

  loadEpisodeScheduleItems({}, { production, taskType, episodeId = null }) {
    return scheduleApi.getEpisodeScheduleItems(production, taskType, episodeId)
  },

  createScheduleItem({ commit, state }, scheduleItem) {
    if (!scheduleItem.object_id) {
      const previousItem = state.currentScheduleItems.find(
        item =>
          !item.object_id &&
          item.task_type_id === scheduleItem.task_type_id &&
          item.project_id === scheduleItem.project_id
      )
      if (previousItem) return previousItem
    }
    return scheduleApi
      .createScheduleItem(scheduleItem)
      .then(newScheduleItem => {
        const scheduleItems = state.currentScheduleItems.slice()
        scheduleItems.push(newScheduleItem)
        commit(SET_CURRENT_SCHEDULE_ITEMS, scheduleItems)
        return newScheduleItem
      })
      .catch(console.error)
  },

  deleteScheduleItem({ commit, state }, scheduleItem) {
    return scheduleApi
      .deleteScheduleItem(scheduleItem)
      .then(() => {
        const scheduleItems = state.currentScheduleItems.slice()
        const indexToRemove = scheduleItems.findIndex(
          item => item.id === scheduleItem.id
        )
        if (indexToRemove !== -1) {
          scheduleItems.splice(indexToRemove, 1)
          commit(SET_CURRENT_SCHEDULE_ITEMS, scheduleItems)
        }
      })
      .catch(console.error)
  },

  saveScheduleItem({ commit, state }, scheduleItem) {
    return scheduleApi.updateScheduleItem(scheduleItem).then(updatedItem => {
      const scheduleItems = state.currentScheduleItems.slice()
      const indexUpdate = scheduleItems.findIndex(
        item => item.id === updatedItem.id
      )
      if (indexUpdate !== -1) {
        scheduleItems[indexUpdate] = updatedItem
        commit(SET_CURRENT_SCHEDULE_ITEMS, scheduleItems)
      }
    })
  },

  // the milestones of every production, for the studio schedule: they stay
  // out of the store, which holds the ones of the current production
  loadAllMilestones() {
    return scheduleApi.getAllMilestones()
  },

  async loadMilestones({ commit }, production) {
    const milestones = production
      ? await scheduleApi.getMilestones(production)
      : []
    commit(ADD_MILESTONES, milestones)
  },

  saveMilestone({ commit, rootState }, milestone) {
    const production = rootState.productions.currentProduction
    if (!milestone.id) {
      return scheduleApi
        .createMilestone(production, milestone)
        .then(milestone => {
          commit(ADD_MILESTONE, milestone)
        })
    } else {
      return scheduleApi.updateMilestone(milestone).then(milestone => {
        commit(ADD_MILESTONE, milestone)
      })
    }
  },

  deleteMilestone({ commit }, milestone) {
    return scheduleApi.deleteMilestone(milestone).then(() => {
      commit(REMOVE_MILESTONE, milestone)
    })
  },

  async loadScheduleVersions({ commit, rootGetters }, production) {
    const scheduleVersions = production
      ? await scheduleApi.getScheduleVersions(production)
      : []
    if (!production || production.id === rootGetters.currentProduction?.id) {
      commit(SET_SCHEDULE_VERSIONS, scheduleVersions)
    }
    return scheduleVersions
  },

  async loadScheduleVersion({ commit }, version) {
    const scheduleVersion = await scheduleApi.getScheduleVersion(version)
    commit(SET_SCHEDULE_VERSION, scheduleVersion)
    return scheduleVersion
  },

  async createScheduleVersion({ commit }, { production, version }) {
    const newVersion = await scheduleApi.createScheduleVersion(
      production,
      version
    )
    if (version.version !== 'new') {
      if (version.version === 'ref') {
        await scheduleApi.createTasksFromProduction(newVersion)
      } else {
        const fromVersion = { id: version.version }
        await scheduleApi.createTasksFromScheduleVersion(
          newVersion,
          fromVersion
        )
      }
    }
    commit(SET_SCHEDULE_VERSION, newVersion)
    return newVersion
  },

  async updateScheduleVersion({ commit }, version) {
    await scheduleApi.updateScheduleVersion(version)
    commit(SET_SCHEDULE_VERSION, version)
  },

  async deleteScheduleVersion({ commit }, version) {
    await scheduleApi.deleteScheduleVersion(version)
    commit(DELETE_SCHEDULE_VERSION, version)
  },

  async loadTasksFromScheduleVersion({}, { version, taskType }) {
    const tasks = await scheduleApi.getTasksFromScheduleVersion(
      version,
      taskType
    )
    return tasks
  },

  loadTaskFromScheduleVersion({}, taskLink) {
    return scheduleApi.getTaskFromScheduleVersion(taskLink)
  },

  createScheduleVersionedTask({}, taskLink) {
    return scheduleApi.createTaskFromScheduleVersion(taskLink)
  },

  async updateScheduleVersionedTask({}, taskLink) {
    await scheduleApi.updateTaskFromScheduleVersion(taskLink)
  },

  async applyScheduleVersionToProduction({}, version) {
    await scheduleApi.applyScheduleVersionToProduction({ id: version })
  }
}

const mutations = {
  // Keyed by id, not date: a day can hold several milestones.
  [ADD_MILESTONE](state, milestone) {
    state.milestones = { ...state.milestones, [milestone.id]: milestone }
  },

  [ADD_MILESTONES](state, milestones) {
    const byId = {}
    milestones.forEach(milestone => {
      byId[milestone.id] = milestone
    })
    state.milestones = byId
  },

  [REMOVE_MILESTONE](state, milestone) {
    const milestones = { ...state.milestones }
    delete milestones[milestone.id]
    state.milestones = milestones
  },

  [SET_CURRENT_SCHEDULE_ITEMS](state, items) {
    state.currentScheduleItems = items
  },

  [SET_SCHEDULE_ITEM_DATES](state, { scheduleItem, dates }) {
    scheduleItem.startDate = dates.startDate
    scheduleItem.endDate = dates.endDate
  },

  [SET_SCHEDULE_VERSIONS](state, versions) {
    state.scheduleVersions = versions
  },

  [SET_SCHEDULE_VERSION](state, version) {
    const index = state.scheduleVersions.findIndex(v => v.id === version.id)
    if (index !== -1) {
      // an update only carries the edited fields
      state.scheduleVersions[index] = {
        ...state.scheduleVersions[index],
        ...version
      }
    } else {
      state.scheduleVersions.push(version)
    }
  },

  [DELETE_SCHEDULE_VERSION](state, version) {
    state.scheduleVersions = state.scheduleVersions.filter(
      v => v.id !== version.id
    )
  },

  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })
  }
}

export default {
  state,
  getters,
  actions,
  mutations
}
