import client from '@/store/api/client'
import { isNotFound } from '@/lib/errors'
import { buildQueryString } from '@/lib/query'
import { hoursToMinutes } from '@/lib/time'

const toBool = value => value === true || value === 'true'

// Zou sends no event for the saved searches: a list can still show a search
// or a group deleted from another tab or browser since its load. Zou answers
// 404 to its removal, which is then done.
const ignoreNotFound = err => {
  if (!isNotFound(err)) throw err
}

export default {
  getOrganisations() {
    return client.pget('/api/data/organisations')
  },

  updateOrganisation(organisation) {
    const data = {
      name: organisation.name,
      hours_by_day: organisation.hours_by_day,
      timesheets_locked: organisation.timesheets_locked,
      use_original_file_name: organisation.use_original_file_name,
      hd_by_default: organisation.hd_by_default,
      chat_token_slack: organisation.chat_token_slack,
      chat_webhook_mattermost: organisation.chat_webhook_mattermost,
      chat_token_discord: organisation.chat_token_discord,
      has_avatar: organisation.has_avatar,
      format_duration_in_hours: organisation.format_duration_in_hours,
      dark_theme_by_default: organisation.dark_theme_by_default,
      working_days: organisation.working_days
    }
    return client.pput(`/api/data/organisations/${organisation.id}`, data)
  },

  postOrganisationLogo(organisationId, formData) {
    return client.ppost(
      `/api/pictures/thumbnails/organisations/${organisationId}`,
      formData
    )
  },

  deleteOrganisationLogo(organisationId) {
    return client.pput(`/api/data/organisations/${organisationId}`, {
      has_avatar: false
    })
  },

  getPeople() {
    return client.pget('/api/data/persons?relations=true&is_guest=false')
  },

  getGuests() {
    return client.pget('/api/data/persons?relations=true&is_guest=true')
  },

  getPerson(personId) {
    return client.pget(`/api/data/persons/${personId}`)
  },

  createPerson(person) {
    const data = {
      first_name: person.first_name,
      last_name: person.last_name,
      email: person.email,
      phone: person.phone,
      role: person.role,
      contract_type: person.contract_type,
      active: person.active,
      position: person.position,
      seniority: person.seniority,
      daily_salary: person.daily_salary,
      departments: person.departments,
      studio_id: person.studio_id,
      country: person.country,
      is_bot: person.is_bot,
      expiration_date: person.expiration_date?.toJSON().slice(0, 10)
    }
    return client.ppost('/api/data/persons', data)
  },

  invitePerson(person) {
    return client.pget(`/api/actions/persons/${person.id}/invite`)
  },

  getResetPasswordLink(person) {
    return client.ppost(`/api/actions/persons/${person.id}/reset-password-link`)
  },

  generateToken(person) {
    const data = {
      expiration_date: person.expiration_date?.toJSON().slice(0, 10) || null
    }
    return client.pput(`/api/data/persons/${person.id}`, data)
  },

  setPersonActive(personId, active) {
    return client.pput(`/api/data/persons/${personId}`, { active })
  },

  // Zou asks for credentials (current password, 2FA code) to change one's
  // own email.
  updatePerson(person, credentials) {
    const data = {
      first_name: person.first_name,
      last_name: person.last_name,
      email: person.email,
      phone: person.phone,
      timezone: person.timezone,
      locale: person.locale,
      role: person.role,
      contract_type: person.contract_type,
      active: person.active,
      position: person.position,
      seniority: person.seniority,
      daily_salary: person.daily_salary,
      notifications_enabled: toBool(person.notifications_enabled),
      notifications_slack_enabled: toBool(person.notifications_slack_enabled),
      notifications_slack_userid: person.notifications_slack_userid,
      notifications_mattermost_enabled: toBool(
        person.notifications_mattermost_enabled
      ),
      notifications_mattermost_userid: person.notifications_mattermost_userid,
      notifications_discord_enabled: toBool(
        person.notifications_discord_enabled
      ),
      notifications_discord_userid: person.notifications_discord_userid,
      departments: person.departments,
      studio_id: person.studio_id,
      country: person.country,
      use_12_hour_clock: toBool(person.use_12_hour_clock),
      display_date_format: person.display_date_format,
      first_day_of_week: person.first_day_of_week,
      ...credentials
    }
    return client.pput(`/api/data/persons/${person.id}`, data)
  },

  updatePersonLocale(personId, locale) {
    return client.pput(`/api/data/persons/${personId}`, { locale })
  },

  deletePerson(person) {
    return client.pdel(`/api/data/persons/${person.id}?force=true`)
  },

  changePasswordPerson(person, form) {
    const data = {
      password: form.password,
      password_2: form.password2
    }
    return client.ppost(
      `/api/actions/persons/${person.id}/change-password`,
      data
    )
  },

  disableTwoFactorAuthenticationPerson(person) {
    return client.pdel(
      `/api/actions/persons/${person.id}/disable-two-factor-authentication`
    )
  },

  postCsv(formData, toUpdate) {
    let path = '/api/import/csv/persons'
    if (toUpdate) path += '?update=true'
    return client.ppost(path, formData)
  },

  postAvatar(userId, formData) {
    return client.ppost(`/api/pictures/thumbnails/persons/${userId}`, formData)
  },

  changePassword(form) {
    const data = {
      old_password: form.oldPassword,
      password: form.password,
      password_2: form.password2
    }
    return client.ppost('/api/auth/change-password', data)
  },

  getAuthenticatedUser() {
    return client.pget('/api/auth/authenticated')
  },

  preEnableTOTP() {
    return client.pput('/api/auth/totp', {})
  },

  // Zou asks for a factor already enabled to add a method: twoFactorPayload.
  enableTOTP(totp, twoFactorPayload) {
    return client
      .ppost('/api/auth/totp', { ...twoFactorPayload, totp })
      .then(body => body.otp_recovery_codes)
  },

  disableTOTP(twoFactorPayload) {
    return client.pdel('/api/auth/totp', twoFactorPayload)
  },

  sendEmailOTP(email) {
    return client.pget(`/api/auth/email-otp?email=${encodeURIComponent(email)}`)
  },

  preEnableEmailOTP() {
    return client.pput('/api/auth/email-otp', {})
  },

  enableEmailOTP(emailOTP, twoFactorPayload) {
    return client
      .ppost('/api/auth/email-otp', {
        ...twoFactorPayload,
        email_otp: emailOTP
      })
      .then(body => body.otp_recovery_codes)
  },

  disableEmailOTP(twoFactorPayload) {
    return client.pdel('/api/auth/email-otp', twoFactorPayload)
  },

  preRegisterFIDO() {
    return client.pput('/api/auth/fido', {})
  },

  registerFIDO(registrationResponse, deviceName, twoFactorPayload) {
    return client
      .ppost('/api/auth/fido', {
        ...twoFactorPayload,
        registration_response: registrationResponse,
        device_name: deviceName
      })
      .then(body => body.otp_recovery_codes)
  },

  getFIDOChallenge(email) {
    return client.pget(`/api/auth/fido?email=${encodeURIComponent(email)}`)
  },

  unregisterFIDO(deviceName, twoFactorPayload) {
    const data = { ...twoFactorPayload, device_name: deviceName }
    return client.pdel('/api/auth/fido', data)
  },

  newRecoveryCodes(twoFactorPayload) {
    return client
      .pput('/api/auth/recovery-codes', twoFactorPayload)
      .then(body => body.otp_recovery_codes)
  },

  loadTodos() {
    return client.pget('/api/data/user/tasks')
  },

  loadDone() {
    return client.pget('/api/data/user/done-tasks')
  },

  loadTasksToCheck(params = {}) {
    return client.pget(
      buildQueryString('/api/data/user/tasks-to-check', params)
    )
  },

  loadTasksToCheckFilterValues() {
    return client.pget('/api/data/user/tasks-to-check/filter-values')
  },

  loadTimeSpents(date) {
    return client.pget(`/api/data/user/time-spents/${date}`)
  },

  getUserTimeSpentsByPeriod(startDate, endDate) {
    return client.pget(
      `/api/data/user/time-spents?start_date=${startDate}&end_date=${endDate}`
    )
  },

  getPersonTasks(personId) {
    return client.pget(`/api/data/persons/${personId}/tasks`)
  },

  getPersonDoneTasks(personId) {
    return client.pget(`/api/data/persons/${personId}/done-tasks`)
  },

  createFilterGroup(
    listType,
    name,
    color,
    productionId,
    isShared,
    departmentId
  ) {
    const data = {
      list_type: listType,
      name,
      color,
      is_shared: isShared,
      project_id: productionId,
      department_id: departmentId
    }
    return client.ppost('/api/data/user/filter-groups', data)
  },

  updateFilterGroup(filterGroup) {
    const data = {
      name: filterGroup.name,
      color: filterGroup.color,
      is_shared: filterGroup.is_shared,
      project_id: filterGroup.project_id,
      department_id: filterGroup.department_id,
      position: filterGroup.position
    }
    return client.pput(`/api/data/user/filter-groups/${filterGroup.id}`, data)
  },

  removeFilterGroup(filterGroup) {
    return client
      .pdel(`/api/data/user/filter-groups/${filterGroup.id}`)
      .catch(ignoreNotFound)
  },

  getUserSearchFilters() {
    return client.pget('/api/data/user/filters')
  },

  getUserSearchFilterGroups() {
    return client.pget('/api/data/user/filter-groups')
  },

  updateFilter(searchFilter) {
    const data = {
      name: searchFilter.name,
      search_query: searchFilter.search_query,
      search_filter_group_id: searchFilter.search_filter_group_id,
      is_shared: searchFilter.is_shared,
      project_id: searchFilter.project_id,
      department_id: searchFilter.department_id,
      position: searchFilter.position
    }
    return client.pput(`/api/data/user/filters/${searchFilter.id}`, data)
  },

  createFilter(listType, searchFilter, productionId, entityType) {
    const data = {
      list_type: listType,
      name: searchFilter.name,
      query: searchFilter.search_query,
      entity_type: entityType,
      project_id: productionId,
      is_shared: searchFilter.is_shared,
      search_filter_group_id: searchFilter.search_filter_group_id,
      department_id: searchFilter.department_id
    }
    return client.ppost('/api/data/user/filters', data)
  },

  removeFilter(searchFilter) {
    return client
      .pdel(`/api/data/user/filters/${searchFilter.id}`)
      .catch(ignoreNotFound)
  },

  getTimeSpents(personId, date) {
    // Date is a string with following format: YYYYY-MM-DD.
    return client.pget(`/api/data/persons/${personId}/time-spents/${date}`)
  },

  getTimeSpentsByPeriod(personId, startDate, endDate) {
    return client.pget(
      `/api/data/persons/${personId}/time-spents/?start_date=${startDate}&end_date=${endDate}`
    )
  },

  getProjectTimeSpentsByTaskType(projectId, taskTypeId, startDate, endDate) {
    return client.pget(
      `/api/data/projects/${projectId}/task-types/${taskTypeId}/time-spents?start_date=${startDate}&end_date=${endDate}`
    )
  },

  setTimeSpent(taskId, personId, date, hours) {
    // Date is a string with following format: YYYYY-MM-DD.
    const url = `/api/actions/tasks/${taskId}/time-spents/${date}/persons/${personId}`
    const duration = hoursToMinutes(hours)
    if (duration > 0) {
      return client.ppost(url, { duration })
    } else {
      return client.pdel(url)
    }
  },

  getDaysOff(year, month) {
    let path = '/api/data/day-offs'
    if (year) {
      path = `/api/data/persons/day-offs/${year}`
      if (month) {
        path += `/${month}`
      }
    }
    return client.pget(path)
  },

  getProjectDaysOff(projectId, startDate, endDate) {
    return client.pget(
      `/api/data/projects/${projectId}/day-offs?start_date=${startDate}&end_date=${endDate}`
    )
  },

  createDayOff(personId, startDate, endDate, description) {
    // Date is a string with following format: YYYYY-MM-DD.
    const data = {
      person_id: personId,
      date: startDate,
      end_date: endDate || startDate,
      description
    }
    return client.ppost('/api/data/day-offs', data)
  },

  updateDayOff(id, personId, startDate, endDate, description) {
    // Date is a string with following format: YYYYY-MM-DD.
    const data = {
      person_id: personId,
      date: startDate,
      end_date: endDate || startDate,
      description
    }
    return client.pput(`/api/data/day-offs/${id}`, data)
  },

  deleteDayOff(dayOff) {
    return client.pdel(`/api/data/day-offs/${dayOff.id}`)
  },

  getAggregatedPersonDaysOff(personId, detailLevel, year, month, week) {
    let path = `/api/data/persons/${personId}/day-offs/`

    if (detailLevel === 'year') {
      path += `year/${year}`
    } else if (detailLevel === 'month') {
      path += `month/${year}/${month}`
    } else if (detailLevel === 'week') {
      path += `week/${year}/${week}`
    }
    return client.pget(path)
  },

  getDayTable(year, month, productionId, studioId) {
    const path = `/api/data/persons/time-spents/day-table/${year}/${month}`
    const params = {
      project_id: productionId,
      studio_id: studioId
    }
    return client.pget(buildQueryString(path, params))
  },

  getWeekTable(year, month, productionId, studioId) {
    const path = `/api/data/persons/time-spents/week-table/${year}`
    const params = {
      project_id: productionId,
      studio_id: studioId
    }
    return client.pget(buildQueryString(path, params))
  },

  getMonthTable(year, month, productionId, studioId) {
    const path = `/api/data/persons/time-spents/month-table/${year}`
    const params = {
      project_id: productionId,
      studio_id: studioId
    }
    return client.pget(buildQueryString(path, params))
  },

  getYearTable(year, month, productionId, studioId) {
    const path = '/api/data/persons/time-spents/year-table'
    const params = {
      project_id: productionId,
      studio_id: studioId
    }
    return client.pget(buildQueryString(path, params))
  },

  getAggregatedPersonTimeSpents(
    personId,
    detailLevel,
    year,
    month,
    week,
    day,
    productionId,
    studioId
  ) {
    let path = `/api/data/persons/${personId}/time-spents/`

    if (detailLevel === 'year') {
      path += `year/${year}`
    } else if (detailLevel === 'month') {
      path += `month/${year}/${month}`
    } else if (detailLevel === 'week') {
      path += `week/${year}/${week}`
    } else {
      path += `day/${year}/${month}/${day}`
    }

    const params = {
      project_id: productionId,
      studio_id: studioId
    }
    return client.pget(buildQueryString(path, params))
  },

  getPersonQuotaShots(
    productionId,
    taskTypeId,
    personId,
    detailLevel,
    year,
    month,
    week,
    day,
    computeMode
  ) {
    let path = `/api/data/persons/${personId}/quota-shots/`

    if (detailLevel === 'month') {
      path += `month/${year}/${month}`
    } else if (detailLevel === 'week') {
      path += `week/${year}/${week}`
    } else {
      path += `day/${year}/${month}/${day}`
    }

    const params = {
      project_id: productionId,
      task_type_id: taskTypeId,
      count_mode: computeMode
    }
    return client.pget(buildQueryString(path, params))
  },

  getContext() {
    return client.pget('/api/data/user/context')
  },

  clearAvatar() {
    return client.pdel('/api/actions/user/clear-avatar')
  },

  clearPersonAvatar(person) {
    return client.pdel(`/api/actions/persons/${person.id}/clear-avatar`)
  },

  getSalaryScales() {
    return client.pget('/api/data/salary-scales')
  },

  updateSalaryScale(scale) {
    const data = {
      salary: scale.salary
    }
    return client.pput(`/api/data/salary-scales/${scale.id}`, data)
  }
}
