import peopleApi from '@/store/api/people'
import shotsApi from '@/store/api/shots'
import colors from '@/lib/colors'
import { isLatestTaskComment, isPostedSince } from '@/lib/comments'
import {
  applyTaskEdit,
  populateTask,
  setTasksEntityPreview
} from '@/lib/models'
import { sortTasks, sortPeople } from '@/lib/sorting'
import { indexSearch, buildTaskIndex, buildPeopleIndex } from '@/lib/indexing'
import { applyFilters, getFilters, getKeyWords } from '@/lib/filtering'
import { addSavedRow, getSavedList } from '@/lib/searchfilters'
import {
  DEFAULT_WORKING_DAYS,
  getDayOffRange,
  getMonthsBetween,
  range,
  setWorkingDays
} from '@/lib/time'
import auth from '@/lib/auth'

import taskStatusStore from '@/store/modules/taskstatus'
import taskStore from '@/store/modules/tasks'

import {
  LOAD_PEOPLE_START,
  LOAD_PEOPLE_ERROR,
  LOAD_PEOPLE_END,
  LOAD_GUESTS_START,
  LOAD_GUESTS_END,
  LOAD_GUESTS_ERROR,
  PERSON_CSV_FILE_SELECTED,
  IMPORT_PEOPLE_START,
  IMPORT_PEOPLE_ERROR,
  IMPORT_PEOPLE_END,
  UPLOAD_AVATAR_END,
  CLEAR_AVATAR,
  USER_SAVE_PROFILE_SUCCESS,
  LOAD_PERSON_END,
  LOAD_PERSON_TASKS_END,
  LOAD_PERSON_DONE_TASKS_END,
  EDIT_PEOPLE_END,
  EDIT_TASK_DATES,
  DELETE_PEOPLE_END,
  SET_PERSON_TASKS_SEARCH,
  SAVE_PERSON_TASKS_SEARCH_END,
  REMOVE_PERSON_TASKS_SEARCH_END,
  LOAD_TASK_END,
  NEW_TASK_COMMENT_END,
  SET_TASK_LAST_COMMENT,
  ADD_SELECTED_TASK,
  REMOVE_SELECTED_TASK,
  CLEAR_SELECTED_TASKS,
  SET_TIME_SPENT,
  PEOPLE_TIMESHEET_LOADED,
  PERSON_LOAD_TIME_SPENTS_END,
  SET_ORGANISATION,
  SET_PERSON_TASKS_SCROLL_POSITION,
  SET_PREVIEW,
  SET_USER_LIMIT,
  PEOPLE_SET_DAY_OFFS,
  PEOPLE_SET_DAYS_OFF,
  PEOPLE_SEARCH_CHANGE,
  RESET_ALL,
  REMOVE_PEOPLE_SEARCH_END,
  SAVE_PEOPLE_SEARCH_END,
  DISABLE_TWO_FACTOR_AUTHENTICATION_END
} from '@/store/mutation-types'

const helpers = {
  addAdditionalInformation(person) {
    if (!person) {
      return
    }

    const { email, first_name, last_name } = person

    if (first_name && last_name) {
      person.name = `${first_name} ${last_name}`
      person.initials = `${first_name[0]}${last_name[0]}`
    } else if (first_name) {
      person.name = first_name
      person.initials = first_name[0]
    } else if (last_name) {
      person.name = last_name
      person.initials = last_name[0]
    } else if (email) {
      person.name = email
      person.initials = email[0]
    } else {
      person.name = ''
      person.initials = 'NN'
    }
    person.initials = person.initials.toUpperCase()
    person.color = colors.fromString(person.name)

    if (person.has_avatar) {
      const lastUpdate = person.updated_at || person.created_at
      const timestamp = Date.parse(lastUpdate) || ''
      person.avatarPath = `/api/pictures/thumbnails/persons/${person.id}.png?t=${timestamp}`
    }

    if (!person.departments) {
      person.departments = []
    }

    return person
  },

  getTaskStatus(taskStatusId) {
    return taskStatusStore.cache.taskStatusMap.get(taskStatusId)
  },

  buildResult(state, { peopleSearch, departments, persons }) {
    const query = peopleSearch
    const keywords = getKeyWords(query) || []

    const peopleIndex = cache.peopleIndex
    const filters = getFilters({
      entryIndex: peopleIndex,
      departments,
      persons,
      query
    })
    let result = indexSearch(peopleIndex, keywords) || cache.people
    result = applyFilters(result, filters, {})
    result = sortPeople(result)

    state.displayedPeople = result
    state.peopleSearchText = peopleSearch
  }
}

const cache = {
  people: [],
  peopleIndex: {},
  personDoneTasksIndex: {},
  personDoneTasks: [],
  personTasksIndex: {},
  personMap: new Map(),
  guests: []
}

// The timesheet sliders save on every wheel notch. The writes of a task,
// person and day go one at a time, and a write waiting for its turn keeps only
// the last value set: concurrent writes could land out of order, and Zou
// answers 404 to a write whose row a concurrent delete removed.
const timeSpentWrites = new Map()

// The person and day of the last time spents read: the timesheet steps from a
// day to the next faster than Zou answers, and the answer for a day left since
// must not replace the time spents shown.
let timeSpentsRead = null
// The tasks and done tasks read last, one token per read: the answer of a
// read left since, for another person or the same one, is dropped.
let tasksRead = null
let doneTasksRead = null
// The timesheet asked for last, one token per read: the period arrows step
// faster than Zou answers, and the answer for a period left since is dropped.
let timesheetsRead = null

const initialState = {
  organisation: {
    name: 'Kitsu',
    hours_by_day: 8,
    has_avatar: false,
    hd_by_default: false,
    timesheets_locked: false,
    use_original_file_name: false,
    format_duration_in_hours: false,
    dark_theme_by_default: false,
    working_days: DEFAULT_WORKING_DAYS
  },

  people: [],
  displayedPeople: [],
  peopleSearchText: '',
  peopleSearchQueries: [],
  isPeopleLoading: false,
  isPeopleLoadingError: true,

  // Guests are loaded lazily — only when the user opens the dedicated
  // tab in the People page — because they can be large and pollute the
  // active/unactive lists. The flag is reset on RESET_ALL so a re-login
  // forces a fresh fetch.
  guests: [],
  isGuestsLoading: false,
  isGuestsLoadingError: false,
  isGuestsLoaded: false,

  isImportPeopleLoading: false,

  isEditModalShown: false,
  isEditLoading: false,
  isEditLoadingError: false,

  isDeleteModalShown: false,
  isDeleteLoading: false,
  isDeleteLoadingError: false,

  personCsvFormData: undefined,

  person: {},
  personTasks: [],
  displayedPersonTasks: [],
  displayedPersonDoneTasks: [],
  personTasksSearchText: '',
  personTaskSelectionGrid: new Set(),
  personTaskSearchQueries: [],
  personTasksScrollPosition: 0,

  timesheet: {},
  // the person and day of the time spents of the map, as "<person id>/<day>"
  personTimeSpentKey: null,
  personTimeSpentMap: {},
  personTimeSpentTotal: 0,
  personDayOff: {},
  daysOff: [],
  dayOffMap: {},

  userLimit: 0,
  personMapVersion: 0
}

const state = {
  ...initialState
}

// The list lives out of the reactive state: without the version read, Vuex
// would keep the first value of the list getters for the life of the store.
const readPeople = state => {
  state.personMapVersion // eslint-disable-line no-unused-expressions
  return cache.people
}

const getters = {
  organisation: state => state.organisation,
  // floor of the timesheet year selectors: nothing was tracked before the
  // organisation existed, unless time was backfilled, which the year table
  // (keyed by year, the other levels by month, week or day) then reveals
  firstTimesheetYear: state =>
    Math.min(
      new Date(state.organisation.created_at).getFullYear() || 2018,
      ...Object.keys(state.timesheet || {})
        .map(Number)
        .filter(key => key > 1000)
    ),

  // The topbar and the sidebar keep the same <img> src across a logo change,
  // so the timestamp is what makes the browser refetch it. The upload stamps
  // the store without reloading the organisation, hence the precedence: the
  // update date the API sends only catches up on the next load, and it is the
  // one that survives a reload, where the API asks the browser to cache the
  // picture for a week.
  organisationLogoPath: state => {
    const organisation = state.organisation
    if (!organisation.has_avatar) return null
    const lastUpdate = organisation.updated_at || organisation.created_at
    const timestamp = organisation.logoTimestamp || Date.parse(lastUpdate) || ''
    const id = organisation.id
    return `/api/pictures/thumbnails/organisations/${id}.png?t=${timestamp}`
  },

  people: state => readPeople(state),
  peopleWithoutBot: state => readPeople(state).filter(person => !person.is_bot),
  activePeople: state => readPeople(state).filter(person => person.active),
  activePeopleWithoutBot: state =>
    readPeople(state).filter(person => person.active && !person.is_bot),
  displayedPeople: state => state.displayedPeople,
  personMap: state => {
    // Access personMapVersion to trigger reactivity when the map changes.
    state.personMapVersion // eslint-disable-line no-unused-expressions
    return cache.personMap
  },
  isPeopleLoading: state => state.isPeopleLoading,
  isPeopleLoadingError: state => state.isPeopleLoadingError,
  peopleSearchQueries: state => state.peopleSearchQueries,

  guests: state => state.guests,
  isGuestsLoading: state => state.isGuestsLoading,
  isGuestsLoadingError: state => state.isGuestsLoadingError,
  isGuestsLoaded: state => state.isGuestsLoaded,

  isImportPeopleLoading: state => state.isImportPeopleLoading,

  isDeleteModalShown: state => state.isDeleteModalShown,
  isDeleteLoading: state => state.isDeleteLoading,
  isDeleteLoadingError: state => state.isDeleteLoadingError,

  isEditModalShown: state => state.isEditModalShown,
  isEditLoading: state => state.isEditLoading,
  isEditLoadingError: state => state.isEditLoadingError,

  personCsvFormData: state => state.personCsvFormData,

  displayedPersonTasks: state => state.displayedPersonTasks,
  displayedPersonDoneTasks: state => state.displayedPersonDoneTasks,
  personTasksSearchText: state => state.personTasksSearchText,
  personTaskSearchQueries: state => state.personTaskSearchQueries,
  personTaskSelectionGrid: state => state.personTaskSelectionGrid,
  personTasksScrollPosition: state => state.personTasksScrollPosition,

  // The person map keeps its identity: the version read makes a computed or a
  // render over the lookup follow a person loaded, edited, or deleted.
  getPerson: state => id => {
    state.personMapVersion // eslint-disable-line no-unused-expressions
    return cache.personMap.get(id)
  },
  // the full done list, which a search does not filter
  getPersonDoneTask: state => id =>
    cache.personDoneTasks.find(task => task.id === id),

  timesheet: state => state.timesheet,
  personTimeSpentKey: state => state.personTimeSpentKey,
  personTimeSpentMap: state => state.personTimeSpentMap,
  personTimeSpentTotal: state => state.personTimeSpentTotal,
  dayOffMap: state => state.dayOffMap,
  daysOff: state => state.daysOff,

  userLimit: state => state.userLimit
}

// The failed requests are logged and the days off of the others merged, a
// day off spanning two periods coming back once per period.
const settleDaysOff = async requests => {
  const results = await Promise.allSettled(requests)
  const failures = results
    .filter(({ status }) => status === 'rejected')
    .map(({ reason }) => reason)
  failures.forEach(reason => console.error(reason))
  const daysOffById = new Map(
    results
      .filter(({ status }) => status === 'fulfilled')
      .flatMap(({ value }) => value)
      .map(dayOff => [dayOff.id, dayOff])
  )
  return {
    daysOff: [...daysOffById.values()],
    failures,
    allFailed: failures.length > 0 && failures.length === results.length
  }
}

const actions = {
  async getOrganisation({ commit }) {
    const organisations = await peopleApi.getOrganisations()
    commit(SET_ORGANISATION, organisations[0])
  },

  async saveOrganisation({ commit }, form) {
    form.id = state.organisation.id
    const organisation = await peopleApi.updateOrganisation(form)
    commit(SET_ORGANISATION, organisation)
    return organisation
  },

  async uploadOrganisationLogo({ commit, state }, formData) {
    const organisationId = state.organisation.id
    await peopleApi.postOrganisationLogo(organisationId, formData)
    commit(SET_ORGANISATION, { has_avatar: true, logoTimestamp: Date.now() })
  },

  async deleteOrganisationLogo({ commit, state }) {
    const organisationId = state.organisation.id
    await peopleApi.deleteOrganisationLogo(organisationId)
    commit(SET_ORGANISATION, { has_avatar: false, logoTimestamp: Date.now() })
  },

  async loadPeople({ commit, rootGetters }) {
    commit(LOAD_PEOPLE_START)
    try {
      const people = await peopleApi.getPeople()
      commit(LOAD_PEOPLE_END, {
        people,
        userFilters: rootGetters.userFilters
      })
    } catch (err) {
      commit(LOAD_PEOPLE_ERROR)
    }
  },

  async loadGuests({ commit, state }, { force = false } = {}) {
    if (state.isGuestsLoading) return
    if (state.isGuestsLoaded && !force) return
    commit(LOAD_GUESTS_START)
    try {
      const guests = await peopleApi.getGuests()
      commit(LOAD_GUESTS_END, { guests })
    } catch (err) {
      console.error(err)
      commit(LOAD_GUESTS_ERROR)
    }
  },

  async loadPerson({ commit }, personId) {
    const person = await peopleApi.getPerson(personId)
    commit(LOAD_PERSON_END, person)
  },

  async newPerson({ commit }, data) {
    const person = await peopleApi.createPerson(data)
    commit(EDIT_PEOPLE_END, person)
    return person
  },

  async newPersonAndInvite({ commit }, data) {
    const person = await peopleApi.createPerson(data)
    await peopleApi.invitePerson(person)
    commit(EDIT_PEOPLE_END, person)
    return person
  },

  invitePerson({}, person) {
    return peopleApi.invitePerson(person)
  },

  getResetPasswordLink({}, person) {
    return peopleApi.getResetPasswordLink(person)
  },

  generateToken({}, person) {
    return peopleApi.generateToken(person)
  },

  async uploadPersonAvatar({ commit }, { person, formData }) {
    await peopleApi.postAvatar(person.id, formData)
    commit(UPLOAD_AVATAR_END, person.id)
  },

  async clearPersonAvatar({ commit }, person) {
    await peopleApi.clearPersonAvatar(person)
    commit(CLEAR_AVATAR, person.id)
  },

  async editPerson({ commit }, data) {
    const person = await peopleApi.updatePerson(data)
    commit(EDIT_PEOPLE_END, person)
    return person
  },

  // The person:delete event, when it comes back, finds the person gone.
  async deletePeople({ commit }, person) {
    await peopleApi.deletePerson(person)
    commit(DELETE_PEOPLE_END, person)
  },

  async archivePerson({ commit }, person) {
    const updated = await peopleApi.setPersonActive(person.id, false)
    commit(EDIT_PEOPLE_END, updated)
    return updated
  },

  async restorePerson({ commit }, person) {
    const updated = await peopleApi.setPersonActive(person.id, true)
    commit(EDIT_PEOPLE_END, updated)
    return updated
  },

  async changePasswordPerson({}, { person, form }) {
    if (auth.isPasswordValid(form.password, form.password2)) {
      await peopleApi.changePasswordPerson(person, form)
    } else {
      const err = new Error('Password is not valid')
      err.isValidPassword = false
      throw err
    }
  },

  async disableTwoFactorAuthenticationPerson({ commit }, person) {
    await peopleApi.disableTwoFactorAuthenticationPerson(person)
    commit(DISABLE_TWO_FACTOR_AUTHENTICATION_END, person.id)
  },

  async uploadPersonFile({ commit, state }, toUpdate) {
    commit(IMPORT_PEOPLE_START)
    try {
      await peopleApi.postCsv(state.personCsvFormData, toUpdate)
      commit(IMPORT_PEOPLE_END)
    } catch (err) {
      commit(IMPORT_PEOPLE_ERROR)
      throw err
    }
  },

  async fetchPersonTasks({ commit, rootGetters }, personId) {
    const tasks = (
      await Promise.all([
        peopleApi.getPersonTasks(personId),
        peopleApi.getPersonDoneTasks(personId)
      ])
    ).flat()
    tasks.forEach(task => {
      populateTask(task)
      task.taskStatus = helpers.getTaskStatus(task.task_status_id)
    })

    commit(LOAD_PERSON_TASKS_END, {
      personId,
      tasks,
      userFilters: rootGetters.userFilters,
      taskTypeMap: rootGetters.taskTypeMap
    })

    return tasks
  },

  async loadPersonTasks(
    { commit, rootGetters },
    { personId, date, withTimeSpents }
  ) {
    const userFilters = rootGetters.userFilters
    const taskTypeMap = rootGetters.taskTypeMap
    commit(LOAD_PERSON_TASKS_END, {
      personId,
      tasks: [],
      userFilters,
      taskTypeMap
    })
    commit(LOAD_PERSON_DONE_TASKS_END, [])

    const read = `${personId}/${date}`
    timeSpentsRead = read
    const tasksToken = {}
    tasksRead = tasksToken
    doneTasksRead = tasksToken
    const [tasks, timeSpents] = await Promise.allSettled([
      peopleApi.getPersonTasks(personId),
      withTimeSpents ? peopleApi.getTimeSpents(personId, date) : []
    ])
    // A failed read reaches the page, which says so: an empty list would
    // read as a person with no task or no time spent.
    if (timeSpentsRead === read && timeSpents.status === 'fulfilled') {
      commit(PERSON_LOAD_TIME_SPENTS_END, {
        personId,
        date,
        timeSpents: timeSpents.value || []
      })
    }
    if (tasks.status === 'rejected') throw tasks.reason
    if (tasksRead === tasksToken) {
      commit(LOAD_PERSON_TASKS_END, {
        personId,
        tasks: tasks.value,
        userFilters,
        taskTypeMap
      })
    }
    return {
      timeSpentsError:
        timeSpents.status === 'rejected' ? timeSpents.reason : null
    }
  },

  async loadPersonDoneTasks({ commit }, personId) {
    const doneTasksToken = {}
    doneTasksRead = doneTasksToken
    const doneTasks = (await peopleApi.getPersonDoneTasks(personId)) || []
    if (doneTasksRead === doneTasksToken) {
      commit(LOAD_PERSON_DONE_TASKS_END, doneTasks)
    }
    return doneTasks
  },

  async loadPersonTimeSpents({ commit }, { personId, date }) {
    const read = `${personId}/${date}`
    timeSpentsRead = read
    const timeSpents = (await peopleApi.getTimeSpents(personId, date)) || []
    if (timeSpentsRead === read) {
      commit(PERSON_LOAD_TIME_SPENTS_END, { personId, date, timeSpents })
    }
  },

  loadPersonTimeSpentsByPeriod({}, { personId, startDate, endDate }) {
    return peopleApi.getTimeSpentsByPeriod(personId, startDate, endDate)
  },

  loadUserTimeSpentsByPeriod({}, { startDate, endDate }) {
    return peopleApi.getUserTimeSpentsByPeriod(startDate, endDate)
  },

  loadProductionTimeSpents({ rootGetters }, { taskType, startDate, endDate }) {
    return peopleApi.getProjectTimeSpentsByTaskType(
      rootGetters.currentProduction.id,
      taskType.id,
      startDate,
      endDate
    )
  },

  loadAggregatedPersonTimeSpents(
    {},
    { personId, detailLevel, year, month, week, day, productionId, studioId }
  ) {
    return peopleApi.getAggregatedPersonTimeSpents(
      personId,
      detailLevel,
      year,
      month,
      week,
      day,
      productionId,
      studioId
    )
  },

  loadAggregatedPersonDaysOff(
    {},
    { personId, detailLevel, year, month, week }
  ) {
    if (detailLevel === 'day') {
      return Promise.resolve([])
    } else {
      return peopleApi.getAggregatedPersonDaysOff(
        personId,
        detailLevel,
        year,
        month,
        week
      )
    }
  },

  setPersonTasksSearch({ commit }, searchText) {
    commit(SET_PERSON_TASKS_SEARCH, searchText)
  },

  async savePersonTasksSearch({ commit }, searchFilter) {
    const searchQuery = await peopleApi.createFilter(
      'persontasks',
      searchFilter,
      null,
      null
    )
    commit(SAVE_PERSON_TASKS_SEARCH_END, { searchQuery })
  },

  async removePersonTasksSearch({ commit }, searchQuery) {
    await peopleApi.removeFilter(searchQuery)
    commit(REMOVE_PERSON_TASKS_SEARCH_END, { searchQuery })
  },

  setTimeSpent({ commit }, { personId, taskId, date, duration }) {
    const key = `${taskId}/${personId}/${date}`
    const last = timeSpentWrites.get(key)
    if (last && !last.isSent) {
      last.duration = duration
      return last.promise
    }
    const write = { duration, isSent: false }
    const previous = last?.promise.catch(() => {}) ?? Promise.resolve()
    write.promise = previous
      .then(() => {
        write.isSent = true
        return peopleApi.setTimeSpent(taskId, personId, date, write.duration)
      })
      .then(timeSpent => {
        commit(SET_TIME_SPENT, timeSpent)
      })
      .finally(() => {
        if (timeSpentWrites.get(key) === write) timeSpentWrites.delete(key)
      })
    timeSpentWrites.set(key, write)
    return write.promise
  },

  setDayOff(_, { id, personId, date, end_date, description }) {
    return id
      ? peopleApi.updateDayOff(id, personId, date, end_date, description)
      : peopleApi.createDayOff(personId, date, end_date, description)
  },

  async unsetDayOff(_, dayOff) {
    await peopleApi.deleteDayOff(dayOff)
  },

  setPersonTasksScrollPosition({ commit }, scrollPosition) {
    commit(SET_PERSON_TASKS_SCROLL_POSITION, scrollPosition)
  },

  // The studio-wide day off listing is admin-only on Zou: the year and
  // month routes scope the persons to the ones the caller may read. The
  // days off only tint the overtime cells: the grid stands without them.
  async loadTimesheets(
    { commit, getters },
    { detailLevel, year, month, productionId, studioId }
  ) {
    const read = {}
    timesheetsRead = read
    const monthString = String(month).padStart(2, '0')
    const getTableFn = {
      day: peopleApi.getDayTable,
      week: peopleApi.getWeekTable,
      year: peopleApi.getYearTable,
      month: peopleApi.getMonthTable
    }[detailLevel]
    const table = await getTableFn(year, monthString, productionId, studioId)
    if (read !== timesheetsRead) return
    commit(PEOPLE_TIMESHEET_LOADED, table)
    const years =
      detailLevel === 'year'
        ? range(getters.firstTimesheetYear, new Date().getFullYear())
        : [year]
    const { daysOff } = await settleDaysOff(
      detailLevel === 'day'
        ? [peopleApi.getDaysOff(year, monthString)]
        : years.map(columnYear => peopleApi.getDaysOff(columnYear))
    )
    if (read !== timesheetsRead) return
    commit(PEOPLE_SET_DAY_OFFS, daysOff)
  },

  // Month by month: Zou keeps the studio-wide listing for the admins, the
  // month route scopes the persons to the ones the caller may read. A
  // failed month only loses its own days off.
  async loadDaysOff({ commit }, { startDate, endDate }) {
    const { daysOff, failures, allFailed } = await settleDaysOff(
      getMonthsBetween(startDate, endDate).map(({ year, month }) =>
        peopleApi.getDaysOff(year, String(month).padStart(2, '0'))
      )
    )
    if (allFailed) throw failures[0]
    commit(PEOPLE_SET_DAYS_OFF, daysOff)
  },

  loadProductionDaysOff({ rootGetters }, { startDate, endDate }) {
    return peopleApi.getProjectDaysOff(
      rootGetters.currentProduction.id,
      startDate,
      endDate
    )
  },

  setPeopleSearch({ commit, rootGetters }, peopleSearch) {
    commit(PEOPLE_SEARCH_CHANGE, {
      peopleSearch,
      persons: rootGetters.people,
      departments: rootGetters.departments
    })
  },

  async savePeopleSearch({ commit }, searchFilter) {
    const searchQuery = await peopleApi.createFilter(
      'people',
      searchFilter,
      null,
      null
    )
    commit(SAVE_PEOPLE_SEARCH_END, { searchQuery })
  },

  async removePeopleSearch({ commit }, searchQuery) {
    await peopleApi.removeFilter(searchQuery)
    commit(REMOVE_PEOPLE_SEARCH_END, { searchQuery })
  },

  loadPersonQuotas(_, { productionId, personId, computeMode }) {
    return shotsApi.getPersonQuotas(productionId, personId, computeMode)
  },

  getPersonQuotaShots(
    _,
    {
      productionId,
      taskTypeId,
      detailLevel,
      personId,
      year,
      month,
      week,
      day,
      computeMode
    }
  ) {
    return peopleApi.getPersonQuotaShots(
      productionId,
      taskTypeId,
      personId,
      detailLevel,
      year,
      month,
      week,
      day,
      computeMode
    )
  },

  async loadSalaryScale({ commit }) {
    const scaleEntries = await peopleApi.getSalaryScales()
    const fullScale = {}
    scaleEntries.forEach(
      ({ id, department_id, position, seniority, salary }) => {
        if (!fullScale[department_id]) {
          fullScale[department_id] = {}
        }
        if (!fullScale[department_id][position]) {
          fullScale[department_id][position] = {}
        }
        fullScale[department_id][position][seniority] = { salary, id }
      }
    )
    return fullScale
  },

  async updateSalaryScale({ commit }, salaryScale) {
    await peopleApi.updateSalaryScale(salaryScale)
  }
}

// The working days come as a new array at each read.
const isSameValue = (a, b) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((item, index) => item === b[index])
    : a === b

const mutations = {
  [LOAD_PEOPLE_START](state) {
    state.isPeopleLoading = true
    state.isPeopleLoadingError = false
  },

  [LOAD_PEOPLE_ERROR](state) {
    state.isPeopleLoading = false
    state.isPeopleLoadingError = true
  },

  [LOAD_PEOPLE_END](state, { people, userFilters }) {
    state.isPeopleLoading = false
    state.isPeopleLoadingError = false
    cache.people = sortPeople(people).map(person => {
      return helpers.addAdditionalInformation(person)
    })
    cache.personMap.clear()
    cache.people.forEach(person => {
      cache.personMap.set(person.id, person)
    })
    state.personMapVersion++
    state.displayedPeople = cache.people
    cache.peopleIndex = buildPeopleIndex(cache.people)

    state.peopleSearchQueries = getSavedList(userFilters, 'people', 'all')
  },

  [LOAD_GUESTS_START](state) {
    state.isGuestsLoading = true
    state.isGuestsLoadingError = false
  },

  [LOAD_GUESTS_ERROR](state) {
    state.isGuestsLoading = false
    state.isGuestsLoadingError = true
  },

  [LOAD_GUESTS_END](state, { guests }) {
    state.isGuestsLoading = false
    state.isGuestsLoadingError = false
    cache.guests = sortPeople(guests).map(person =>
      helpers.addAdditionalInformation(person)
    )
    cache.guests.forEach(person => {
      cache.personMap.set(person.id, person)
    })
    state.personMapVersion++
    state.guests = cache.guests
    state.isGuestsLoaded = true
  },

  [DELETE_PEOPLE_END](state, person) {
    if (person) {
      // A new list: readers of the same array would miss the deletion.
      cache.people = cache.people.filter(({ id }) => id !== person.id)
      if (cache.guests.some(({ id }) => id === person.id)) {
        cache.guests = cache.guests.filter(({ id }) => id !== person.id)
        state.guests = cache.guests
      }
      cache.personMap.delete(person.id)
    }
    state.personMapVersion++
    cache.peopleIndex = buildPeopleIndex(cache.people)
    if (state.peopleSearchText) {
      const keywords = getKeyWords(state.peopleSearchText)
      state.displayedPeople =
        indexSearch(cache.peopleIndex, keywords) || cache.people
    } else {
      state.displayedPeople = cache.people
    }
  },

  [EDIT_PEOPLE_END](state, person) {
    person = helpers.addAdditionalInformation(person)
    if (person.name) {
      if (person.is_guest) {
        const guestIndex = cache.guests.findIndex(({ id }) => id === person.id)
        if (guestIndex >= 0) {
          cache.guests[guestIndex] = person
        } else {
          cache.guests.push(person)
        }
        cache.guests = sortPeople(cache.guests)
        state.guests = cache.guests
      } else {
        const personToEditIndex = cache.people.findIndex(
          ({ id }) => id === person.id
        )
        if (personToEditIndex >= 0) {
          cache.people[personToEditIndex] = person
        } else if (!cache.personMap.has(person.id)) {
          cache.people.push(person)
        }
        cache.people = sortPeople(cache.people)
        cache.peopleIndex = buildPeopleIndex(cache.people)
        if (state.peopleSearchText) {
          const keywords = getKeyWords(state.peopleSearchText)
          state.displayedPeople =
            indexSearch(cache.peopleIndex, keywords) || cache.people
        } else {
          state.displayedPeople = cache.people
        }
      }
      cache.personMap.set(person.id, person)
      state.personMapVersion++
    }
  },

  // The user module leaves it out: it reads the user on its own route, and
  // a person read older than a change of the user would undo it.
  [LOAD_PERSON_END](state, person) {
    mutations[EDIT_PEOPLE_END](state, person)
  },

  // Written through the state for Vue to see it: the rows of the People page
  // are copies that a write on the cached person alone leaves stale.
  [DISABLE_TWO_FACTOR_AUTHENTICATION_END](state, personId) {
    const person =
      state.displayedPeople.find(({ id }) => id === personId) ||
      cache.personMap.get(personId)
    if (!person) return
    Object.assign(person, {
      totp_enabled: false,
      email_otp_enabled: false,
      fido_enabled: false,
      preferred_two_factor_authentication: null
    })
    state.personMapVersion++
  },

  [IMPORT_PEOPLE_START](state) {
    state.isImportPeopleLoading = true
  },

  [IMPORT_PEOPLE_END](state) {
    state.isImportPeopleLoading = false
  },

  [IMPORT_PEOPLE_ERROR](state) {
    state.isImportPeopleLoading = false
  },

  [PERSON_CSV_FILE_SELECTED](state, formData) {
    state.personCsvFormData = formData
  },

  [UPLOAD_AVATAR_END](state, personId) {
    const person = cache.personMap.get(personId)
    if (person) {
      const timestamp = Date.now()
      person.avatarPath = `/api/pictures/thumbnails/persons/${person.id}.png?t=${timestamp}`
      person.has_avatar = true
    }
  },

  [CLEAR_AVATAR](state, personId) {
    const person = cache.personMap.get(personId)
    if (person) {
      person.has_avatar = false
    }
  },

  [LOAD_PERSON_TASKS_END](
    state,
    { personId, tasks, userFilters, taskTypeMap }
  ) {
    // The unmount reset commits no personId: fall back to the initial {}
    // so state.person never becomes undefined for later consumers.
    state.person = cache.personMap.get(personId) || {}

    tasks.forEach(populateTask)
    tasks.forEach(task => {
      const taskStatus = helpers.getTaskStatus(task.task_status_id)
      task.taskStatus = taskStatus
    })
    state.personTaskSelectionGrid = new Set()
    state.personTasks = sortTasks(tasks, taskTypeMap)

    cache.personTasksIndex = buildTaskIndex(tasks)
    const keywords = getKeyWords(state.personTasksSearchText)
    const searchResult = indexSearch(cache.personTasksIndex, keywords)

    state.displayedPersonTasks = searchResult || state.personTasks
    state.personTaskSearchQueries = getSavedList(
      userFilters,
      'persontasks',
      'all'
    )
  },

  [LOAD_PERSON_DONE_TASKS_END](state, tasks) {
    tasks.forEach(populateTask)
    state.displayedPersonDoneTasks = tasks
    cache.personDoneTasks = tasks
    cache.personDoneTasksIndex = buildTaskIndex(tasks)
  },

  // Root mutation shared with the entity modules. Only the done tasks need
  // it: the tasks module registers the todo ones in its map on
  // LOAD_PERSON_TASKS_END, and its own handler sweeps them from there.
  [SET_PREVIEW](state, { entityId, previewId }) {
    setTasksEntityPreview(state.displayedPersonDoneTasks, entityId, previewId)
  },

  // Root mutation of the tasks module, whose map does not hold the done tasks
  // the person page loads here. A displayed task is edited through the state,
  // for the page to see it; one a search hides, in the full list.
  [EDIT_TASK_DATES](state, { taskId, data }) {
    const task =
      state.displayedPersonDoneTasks.find(({ id }) => id === taskId) ??
      cache.personDoneTasks.find(({ id }) => id === taskId)
    if (task) applyTaskEdit(task, data)
  },

  [SET_PERSON_TASKS_SEARCH](state, searchText) {
    state.displayedPersonTasks = []
    const keywords = getKeyWords(searchText)
    let searchResult = indexSearch(cache.personTasksIndex, keywords)
    state.personTasksSearchText = searchText
    state.displayedPersonTasks = searchResult || state.personTasks

    searchResult = indexSearch(cache.personDoneTasksIndex, keywords)
    state.displayedPersonDoneTasks = searchResult || cache.personDoneTasks
  },

  [SAVE_PERSON_TASKS_SEARCH_END](state, { searchQuery }) {
    addSavedRow(state.personTaskSearchQueries, searchQuery)
  },

  [REMOVE_PERSON_TASKS_SEARCH_END](state, { searchQuery }) {
    const queryIndex = state.personTaskSearchQueries.findIndex(
      query => query.id === searchQuery.id
    )
    if (queryIndex >= 0) {
      state.personTaskSearchQueries.splice(queryIndex, 1)
    }
  },

  [NEW_TASK_COMMENT_END](state, { comment, taskId }) {
    const task = state.personTasks.find(task => task.id === taskId)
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

      cache.personTasksIndex = buildTaskIndex(state.personTasks)
    }
  },

  // A task reloads on each update Zou announces, the reset that follows a
  // comment deletion included: the person task takes its status and last
  // comment date.
  [LOAD_TASK_END](state, loadedTask) {
    const task = state.personTasks.find(task => task.id === loadedTask.id)
    const taskStatus = helpers.getTaskStatus(loadedTask.task_status_id)

    if (task && taskStatus) {
      Object.assign(task, {
        task_status_id: taskStatus.id,
        task_status_name: taskStatus.name,
        task_status_short_name: taskStatus.short_name,
        task_status_color: taskStatus.color,
        last_comment_date: loadedTask.last_comment_date
      })

      cache.personTasksIndex = buildTaskIndex(state.personTasks)
    }
  },

  [SET_TASK_LAST_COMMENT](state, { taskId, commentId, comment }) {
    const task = state.personTasks.find(task => task.id === taskId)
    if (task && !isPostedSince(task.last_comment, comment, commentId)) {
      task.last_comment = comment || {}
    }
  },

  [REMOVE_SELECTED_TASK](state, validationInfo) {
    state.personTaskSelectionGrid.delete(`${validationInfo.x}-0`)
  },

  [ADD_SELECTED_TASK](state, validationInfo) {
    state.personTaskSelectionGrid.add(`${validationInfo.x}-0`)
  },

  [CLEAR_SELECTED_TASKS](state) {
    if (
      taskStore.state.nbSelectedValidations > 0 ||
      taskStore.state.nbSelectedTasks > 0
    ) {
      for (const key of state.personTaskSelectionGrid) {
        state.personTaskSelectionGrid.delete(key)
      }
    }
  },

  [PEOPLE_TIMESHEET_LOADED](state, timesheet) {
    state.timesheet = timesheet
  },

  // A save answered once the timesheet shows another day or person belongs
  // to the one left.
  [SET_TIME_SPENT](state, timeSpent) {
    if (
      state.personTimeSpentKey === `${timeSpent.person_id}/${timeSpent.date}`
    ) {
      state.personTimeSpentMap[timeSpent.task_id] = timeSpent
    }
    state.personTimeSpentTotal =
      Object.values(state.personTimeSpentMap).reduce(
        (acc, timeSpent) => timeSpent.duration + acc,
        0
      ) / 60
  },

  [PERSON_LOAD_TIME_SPENTS_END](state, { personId, date, timeSpents }) {
    const timeSpentMap = {}
    timeSpents.forEach(timeSpent => {
      timeSpentMap[timeSpent.task_id] = timeSpent
    })
    // set once the list is read: the key names the time spents held
    state.personTimeSpentKey = `${personId}/${date}`
    state.personTimeSpentMap = timeSpentMap

    state.personTimeSpentTotal =
      Object.values(state.personTimeSpentMap).reduce(
        (acc, timeSpent) => timeSpent.duration + acc,
        0
      ) / 60
  },

  [PEOPLE_SET_DAYS_OFF](state, daysOff) {
    state.daysOff = daysOff
  },

  // person id, then YYYY-MM-DD date, of every day off
  [PEOPLE_SET_DAY_OFFS](state, dayOffs) {
    state.dayOffMap = getDayOffRange(dayOffs).reduce(
      (dayOffMap, { person_id, date }) => {
        dayOffMap[person_id] = { ...dayOffMap[person_id], [date]: true }
        return dayOffMap
      },
      {}
    )
  },

  [SET_PERSON_TASKS_SCROLL_POSITION](state, scrollPosition) {
    state.personTasksScrollPosition = scrollPosition
  },

  [PEOPLE_SEARCH_CHANGE](state, payload) {
    helpers.buildResult(state, payload)
  },

  [USER_SAVE_PROFILE_SUCCESS](state, form) {
    // On profile change we need to update the main list.
    const person = cache.personMap.get(form.id)
    if (person) {
      Object.assign(person, form)
      helpers.addAdditionalInformation(person)
    }
  },

  // A read that changes nothing keeps the object: the form of the settings
  // page, which follows it, keeps the edits not saved yet.
  [SET_ORGANISATION](state, organisation) {
    const isChanged = Object.entries(organisation ?? {}).some(
      ([key, value]) => !isSameValue(state.organisation[key], value)
    )
    if (isChanged) {
      state.organisation = { ...state.organisation, ...organisation }
      setWorkingDays(state.organisation.working_days)
    }
  },

  [SET_USER_LIMIT](state, userLimit) {
    state.userLimit = userLimit
  },

  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })
    cache.peopleIndex = {}
    cache.personTasksIndex = {}
    cache.personDoneTasksIndex = {}
    cache.personDoneTasks = []
    cache.guests = []
    setWorkingDays(DEFAULT_WORKING_DAYS)
  },

  [SAVE_PEOPLE_SEARCH_END](state, { searchQuery }) {
    addSavedRow(state.peopleSearchQueries, searchQuery)
  },

  [REMOVE_PEOPLE_SEARCH_END](state, { searchQuery }) {
    const queryIndex = state.peopleSearchQueries.findIndex(
      query => query.id === searchQuery.id
    )
    if (queryIndex >= 0) {
      state.peopleSearchQueries.splice(queryIndex, 1)
    }
  }
}

export default {
  state,
  getters,
  actions,
  mutations,
  helpers,
  cache
}
