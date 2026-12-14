import moment from 'moment-timezone'
import { shallowRef } from 'vue'

// Cache formatDuration results. toLocaleString is expensive (~0.05ms per
// call) and the function is hammered by tables (3000+ calls per render). Key
// includes every parameter that affects the output. Capped and cleared.
const _durationCache = new Map()

export const range = (start, end) => {
  let length = end - start + 1
  if (length < 0) length = 0
  return [...Array(length).keys()].map(i => i + start)
}

export const formatDuration = (organisation, minutes, toLocale = true) => {
  if (!minutes) {
    return 0
  }
  const inHours = organisation.format_duration_in_hours
  const hpd = organisation.hours_by_day || 8
  const cacheKey = `${minutes}-${inHours ? 1 : 0}-${toLocale ? 1 : 0}-${hpd}`
  const cached = _durationCache.get(cacheKey)
  if (cached !== undefined) return cached

  const duration = inHours ? minutes / 60 : minutesToDays(organisation, minutes)

  let result
  if (toLocale) {
    result = duration.toLocaleString('fullwide', {
      maximumFractionDigits: 2
    })
  } else {
    result = Math.round(duration * 100) / 100
  }
  if (_durationCache.size > 10000) _durationCache.clear()
  _durationCache.set(cacheKey, result)
  return result
}

export const parseDate = date => {
  return moment.tz(date, 'YYYY-MM-DDTHH:mm:ss', 'UTC')
}

export const parseSimpleDate = date => {
  if (date) {
    return moment.tz(date, 'YYYY-MM-DD', 'UTC')
  } else {
    return moment.tz(new Date(), 'YYYY-MM-DD', 'UTC')
  }
}

export const formatSimpleDate = date => {
  if (date) return moment(date).format('YYYY-MM-DD')
  else return ''
}

// A utc date field holds a day as the Date at UTC midnight of that day, the
// way parseDate reads it back, while its date picker works in local time.
export const utcDayToLocalDate = date => {
  if (!date) return null
  const day = moment.utc(date)
  return new Date(day.year(), day.month(), day.date())
}

export const localDayToUtcDate = date => {
  if (!date) return null
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
}

// The day a date (now by default) falls on for the user, at UTC midnight
// like a utc date field holds it: moment works in the time zone of the user
// profile.
export const getUserDay = date => moment(date).utc(true).startOf('day')

export const formatTimeOfDay = (
  date,
  use12HourClock = false,
  withSeconds = false
) => {
  let format
  if (use12HourClock) {
    format = withSeconds ? 'h:mm:ss A' : 'h:mm A'
  } else {
    format = withSeconds ? 'HH:mm:ss' : 'HH:mm'
  }
  return moment(date).format(format)
}

export const formatFullDate = date => {
  if (date) {
    const utcDate = moment.tz(date, 'UTC')
    return utcDate.format('YYYY-MM-DD HH:mm:ss')
  } else {
    return ''
  }
}

export const formatFullDateWithTimezone = (dateString, timezone) => {
  return moment.tz(dateString, 'UTC').tz(timezone).format('YYYY-MM-DD HH:mm:ss')
}

export const formatFullDateWithRevertedTimezone = (date, timezone) => {
  if (!date) return ''
  const dateString = formatSimpleDate(date)
  return moment.tz(dateString, timezone).tz('UTC').format('YYYY-MM-DDTHH:mm:ss')
}

export const formatDate = (
  date,
  dateFormat = 'YYYY-MM-DD',
  use12HourClock = false
) => {
  const utcDate = moment.tz(date, 'UTC')
  if (moment().diff(utcDate, 'days') > 1) {
    return `${formatDisplayDate(utcDate, dateFormat)} ${formatTimeOfDay(utcDate, use12HourClock)}`
  } else {
    return utcDate.fromNow()
  }
}

export const DATE_DISPLAY_FORMATS = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY']

export const formatDisplayDate = (date, dateFormat = 'YYYY-MM-DD') => {
  if (!date) return ''
  const format = DATE_DISPLAY_FORMATS.includes(dateFormat)
    ? dateFormat
    : 'YYYY-MM-DD'
  return moment(date).format(format)
}

// The date format of the user in the date-fns tokens of the date picker
export const toPickerDateFormat = dateFormat => {
  const format = DATE_DISPLAY_FORMATS.includes(dateFormat)
    ? dateFormat
    : 'YYYY-MM-DD'
  return format.replace('YYYY', 'yyyy').replace('DD', 'dd')
}

const SHORT_DATE_FORMATS = {
  'DD/MM/YYYY': 'DD/MM',
  'MM/DD/YYYY': 'MM/DD'
}

// The day and the month in the order and with the separator of the user
// format
export const formatShortDate = (date, dateFormat = 'YYYY-MM-DD') => {
  if (!date) return ''
  return moment(date).format(SHORT_DATE_FORMATS[dateFormat] ?? 'MM-DD')
}

// one formatter per language and fields: an axis or a header formats a date
// per column at every render
const calendarFormats = new Map()

// new Date would read a 'YYYY-MM-DD' day as midnight UTC, the day before west
// of UTC
const calendarDay = date => {
  if (moment.isMoment(date)) return date
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return moment.utc(date)
  return moment(new Date(date)).local()
}

// The Intl fields of a date in the order of the language. The date is a
// moment, read in its own zone, a timestamp, read in the zone of the browser,
// or a 'YYYY-MM-DD' day, read in no zone. Its day is then written in UTC so no
// zone moves it. Persian keeps the Gregorian calendar and the Latin digits of
// the rest of the app.
export const formatCalendarDate = (date, locale, fields) => {
  const day = calendarDay(date)
  const key = `${locale} ${JSON.stringify(fields)}`
  if (!calendarFormats.has(key)) {
    calendarFormats.set(
      key,
      new Intl.DateTimeFormat(`${locale}-u-ca-gregory-nu-latn`, {
        ...fields,
        timeZone: 'UTC'
      })
    )
  }
  return calendarFormats
    .get(key)
    .format(Date.UTC(day.year(), day.month(), day.date()))
}

// The day and the short month name in the order of the language
export const formatDayMonth = (date, locale, { withYear = false } = {}) =>
  formatCalendarDate(date, locale, {
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' })
  })

export const formatVerboseDate = (date, dateFormat = 'YYYY-MM-DD') => {
  if (!date) return ''
  return moment(date).format(dateFormat === 'DD/MM/YYYY' ? 'D MMMM YYYY' : 'LL')
}

// "5 - 11 Oct 2026": the Monday names its month and its year only when the
// Sunday falls in another one
export const formatWeekRange = start => {
  const end = start.clone().add(6, 'days')
  const month = start.isSame(end, 'month') ? '' : ' MMM'
  const year = start.isSame(end, 'year') ? '' : ' YYYY'
  return `${start.format(`D${month}${year}`)} - ${end.format('D MMM YYYY')}`
}

export const monthToString = month => {
  return moment(`${month}`, 'M').format('MMM')
}

export const getMonthRange = (year, currentYear, currentMonth) => {
  if (currentYear === year) {
    return range(1, currentMonth)
  } else {
    return range(1, 12)
  }
}

export const getDayRange = (year, month, currentYear, currentMonth) => {
  if (currentYear === year && currentMonth === month) {
    return range(1, moment().date())
  } else {
    const currentDate = moment(`${year}-${Number(month)}`, 'YYYY-M', 'en')
    return range(1, currentDate.endOf('month').date())
  }
}

export const getWeekRange = (year, currentYear) => {
  const now = moment()
  // Late December days can belong to ISO week 1 of the next year: only
  // truncate the range at the current week when today's ISO week still
  // belongs to the displayed year.
  if (currentYear === year && now.isoWeekYear() <= year) {
    return range(1, now.isoWeek())
  } else {
    return range(1, moment(String(year), 'YYYY').isoWeeksInYear())
  }
}

// Every calendar month the [startDate, endDate] range touches, as
// { year, month } pairs with a 1-based month. Each date is read in its own
// calendar: the team schedule mixes UTC person dates with local moments,
// and a diff in months truncates the offset away, dropping the last month.
export const getMonthsBetween = (startDate, endDate) => {
  const index = date => date.year() * 12 + date.month()
  const first = moment(startDate).startOf('month')
  const count = index(moment(endDate)) - index(first) + 1
  return Array.from({ length: Math.max(count, 0) }, (_, i) => {
    const date = first.clone().add(i, 'months')
    return { year: date.year(), month: date.month() + 1 }
  })
}

export const getFirstStartDate = items => {
  let startDate = items[0].startDate
  items.forEach(item => {
    if (item.startDate.isBefore(startDate)) startDate = item.startDate.clone()
  })
  return startDate
}

export const getLastEndDate = items => {
  let endDate = items[0].endDate
  items.forEach(item => {
    if (item.endDate.isAfter(endDate)) endDate = item.endDate.clone()
  })
  return endDate
}

export const getStartDateFromString = startDateString => {
  if (startDateString) {
    return parseSimpleDate(startDateString)
  } else {
    return parseSimpleDate(formatSimpleDate(moment()))
  }
}

export const getEndDateFromString = (startDate, endDateString) => {
  if (endDateString) {
    if (parseSimpleDate(endDateString).isAfter(startDate)) {
      return parseSimpleDate(endDateString)
    } else {
      return startDate.clone()
    }
  } else {
    return startDate.clone()
  }
}

export const getDatesFromStartDate = (
  organisation,
  startDate,
  dueDate,
  estimation,
  daysOff = []
) => {
  // The estimation is always expressed in days here, whatever the display
  // preference: skipping the computation for hours-displaying studios left
  // a null due date that ended up serialized as "Invalid date".
  if (estimation > 0) {
    dueDate = addBusinessDays(startDate, Math.ceil(estimation) - 1, daysOff)
  }

  if (!startDate || !dueDate) {
    const start = startDate ? formatSimpleDate(startDate) || startDate : null
    const end = dueDate ? formatSimpleDate(dueDate) || dueDate : null
    return {
      start_date: start,
      due_date: end
    }
  } else if (startDate.isAfter(dueDate)) {
    return {
      start_date: formatSimpleDate(startDate),
      due_date: formatSimpleDate(startDate)
    }
  } else {
    return {
      start_date: formatSimpleDate(startDate),
      due_date: formatSimpleDate(dueDate)
    }
  }
}

export const getDatesFromEndDate = (
  organisation,
  startDate,
  dueDate,
  estimation,
  daysOff = []
) => {
  // Same day-based contract as getDatesFromStartDate.
  if (estimation > 0) {
    startDate = removeBusinessDays(dueDate, Math.ceil(estimation) - 1, daysOff)
  }

  if (!startDate || !dueDate) {
    const start = startDate ? formatSimpleDate(startDate) || startDate : null
    const end = dueDate ? formatSimpleDate(dueDate) || dueDate : null
    return {
      start_date: start,
      due_date: end
    }
  } else if (startDate.isAfter(dueDate)) {
    return {
      start_date: formatSimpleDate(dueDate),
      due_date: formatSimpleDate(dueDate)
    }
  } else {
    return {
      start_date: formatSimpleDate(startDate),
      due_date: formatSimpleDate(dueDate)
    }
  }
}

// The working days of the studio, from Monday to Sunday: 1 for a working
// day, 0 for a day off. A ref, so that the computed values that count
// business days follow a change of the setting.
export const DEFAULT_WORKING_DAYS = Object.freeze([1, 1, 1, 1, 1, 0, 0])

const workingDays = shallowRef(DEFAULT_WORKING_DAYS)

const isValidWeek = days =>
  Array.isArray(days) &&
  days.length === 7 &&
  days.every(day => typeof day === 'number' && day >= 0 && day <= 1) &&
  days.some(day => day > 0)

// A week without a working day would make adjustBusinessDays and
// getNextWorkingDay loop forever. The organisation also updates for its other
// fields: the same week keeps the computed values that count business days.
export const setWorkingDays = days => {
  const week = isValidWeek(days) ? days : DEFAULT_WORKING_DAYS
  const isSameWeek = week.every(
    (day, index) => day === workingDays.value[index]
  )
  if (!isSameWeek) {
    workingDays.value = Object.freeze([...week])
  }
}

export const getWorkingDays = () => workingDays.value

// The date pickers and the calendars number the days of the week from
// Sunday, as 0
export const getWeekDaysOff = () =>
  workingDays.value
    .map((value, index) => (value > 0 ? null : (index + 1) % 7))
    .filter(day => day !== null)

export const isWeekWorkingDay = date =>
  workingDays.value[date.isoWeekday() - 1] > 0

// The closures, days off of everyone (public holidays, a summer closure), as
// ranges of days. Each closed day maps to the closures that cover it, in the
// order of the list.
const closureList = shallowRef(Object.freeze([]))
const closedDays = shallowRef(new Map())

// The order of the context of Zou: by start date, end date, then id
export const compareClosures = (a, b) =>
  a.date.localeCompare(b.date) ||
  (a.end_date || a.date).localeCompare(b.end_date || b.date) ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

const getClosureKey = closures =>
  JSON.stringify(
    closures.map(({ id, date, end_date, description }) => [
      id,
      date,
      end_date,
      description
    ])
  )

// Every user reloads the list when an admin changes it: the same dates and
// descriptions keep the computed values that count business days.
export const setClosures = closures => {
  const list = Array.isArray(closures)
    ? closures
        .filter(closure => typeof closure?.date === 'string')
        .sort(compareClosures)
    : []
  if (getClosureKey(list) !== getClosureKey(closureList.value)) {
    const days = new Map()
    list.forEach(closure => {
      getDayOffRange([closure]).forEach(({ date }) => {
        if (days.has(date)) days.get(date).push(closure)
        else days.set(date, [closure])
      })
    })
    days.forEach(Object.freeze)
    closureList.value = Object.freeze(list)
    closedDays.value = days
  }
}

export const getClosures = () => closureList.value

const NO_CLOSURES = Object.freeze([])

// The day as YYYY-MM-DD: the business day loops format each day once
const getClosuresOfKey = key => {
  const days = closedDays.value
  return (days.size && days.get(key)) || NO_CLOSURES
}

// The closures of the day, a moment or a 'YYYY-MM-DD' string, in the order
// of the list
export const getClosuresOfDay = date =>
  getClosuresOfKey(typeof date === 'string' ? date : date.format('YYYY-MM-DD'))

// The first closure of the day
export const getClosure = date => getClosuresOfDay(date)[0]

export const isWorkingDay = date => isWeekWorkingDay(date) && !getClosure(date)

// The working days of the studio week from one day to another, closures
// counted in: what a closure of these days takes off the studio week
export const countWeekWorkingDays = (startDate, endDate) => {
  const day = startDate.clone()
  let nbDays = 0
  while (day.isSameOrBefore(endDate)) {
    if (isWeekWorkingDay(day)) nbDays++
    day.add(1, 'days')
  }
  return nbDays
}

export const getNextWorkingDay = date => {
  const nextDate = date.clone().add(1, 'days')
  // An invalid date is never a working day
  while (nextDate.isValid() && !isWorkingDay(nextDate)) {
    nextDate.add(1, 'days')
  }
  return nextDate
}

export const getBusinessDays = (startDate, endDate, daysOff = []) => {
  const datesOff = new Set(
    daysOff ? getDayOffRange(daysOff).map(dayOff => dayOff.date) : []
  )
  const newDate = startDate.clone()
  let nbDays = 0
  while (newDate.isSameOrBefore(endDate)) {
    if (isWeekWorkingDay(newDate)) {
      const key = newDate.format('YYYY-MM-DD')
      if (!getClosuresOfKey(key).length && !datesOff.has(key)) nbDays++
    }
    newDate.add(1, 'days')
  }
  return nbDays
}

const adjustBusinessDays = (originalDate, numDays, daysOff, method) => {
  if (!originalDate) return
  const datesOff = new Set(
    daysOff ? getDayOffRange(daysOff).map(dayOff => dayOff.date) : []
  )
  const newDate = originalDate.clone()
  let daysRemaining = numDays
  // An invalid date is never a working day
  while (newDate.isValid() && daysRemaining >= 0) {
    if (isWeekWorkingDay(newDate)) {
      const key = newDate.format('YYYY-MM-DD')
      if (!getClosuresOfKey(key).length && !datesOff.has(key)) daysRemaining--
    }
    if (daysRemaining >= 0) {
      newDate[method](1, 'days')
    }
  }
  return newDate
}

export const addBusinessDays = (originalDate, numDaysToAdd, daysOff = []) => {
  return adjustBusinessDays(originalDate, numDaysToAdd, daysOff, 'add')
}

export const removeBusinessDays = (
  originalDate,
  numDaysToRemove,
  daysOff = []
) => {
  return adjustBusinessDays(originalDate, numDaysToRemove, daysOff, 'subtract')
}

export const formatDayOffLabel = (
  { description, date, end_date },
  defaultText,
  dateFormat = 'YYYY-MM-DD'
) => {
  const start = formatDisplayDate(date, dateFormat)
  const period =
    end_date && date !== end_date
      ? `${start} - ${formatDisplayDate(end_date, dateFormat)}`
      : start
  return `${description || defaultText} (${period})`
}

export const getDayOffRange = (daysOff = []) => {
  return daysOff.reduce((range, dayOff) => {
    // 'YYYY-MM-DD' parses as UTC midnight, so step in UTC: a local day step
    // shifts the UTC time by an hour across a DST change.
    const startDate = new Date(dayOff.date)
    const endDate = new Date(dayOff.end_date || dayOff.date)
    while (startDate <= endDate) {
      range.push({
        ...dayOff,
        date: startDate.toISOString().slice(0, 10)
      })
      startDate.setUTCDate(startDate.getUTCDate() + 1)
    }
    return range
  }, [])
}

// Float arithmetic leaves a whole number of minutes or days a hair off
// (3 days of 7.6 hours make 1367.9999999999998 minutes, and 1368 minutes
// 3.0000000000000004 days): a floor or a day count then lands one off.
const snapToWhole = value => {
  const whole = Math.round(value)
  return Math.abs(value - whole) < 1e-6 ? whole : value
}

// The changes an edit of the planning of a task saves: its estimation ties
// its two dates, so that one moves with the other. Null for a date the task
// already has.
export const getTaskStartDateEdit = (organisation, task, date) => {
  if (!date) return { start_date: null, due_date: task.due_date }
  const startDate = moment(date)
  if (task.start_date?.substring(0, 10) === formatSimpleDate(startDate)) {
    return null
  }
  return getDatesFromStartDate(
    organisation,
    startDate,
    task.due_date ? parseSimpleDate(task.due_date) : null,
    minutesToDays(organisation, task.estimation)
  )
}

export const getTaskDueDateEdit = (organisation, task, date) => {
  if (!date) return { start_date: task.start_date, due_date: null }
  const dueDate = moment(date)
  if (task.due_date?.substring(0, 10) === formatSimpleDate(dueDate)) {
    return null
  }
  return getDatesFromEndDate(
    organisation,
    task.start_date ? parseSimpleDate(task.start_date) : null,
    dueDate,
    minutesToDays(organisation, task.estimation)
  )
}

export const getTaskEstimationEdit = (organisation, task, estimation) => {
  if (!task.start_date) return { estimation }
  return {
    ...getDatesFromStartDate(
      organisation,
      moment(task.start_date),
      task.due_date ? moment(task.due_date) : null,
      minutesToDays(organisation, estimation)
    ),
    estimation
  }
}

export const daysToMinutes = (organisation, days = 0) => {
  return Math.floor(snapToWhole(days * organisation.hours_by_day * 60))
}

export const minutesToDays = (organisation, minutes = 0) => {
  return snapToWhole(minutes / 60 / organisation.hours_by_day)
}

export const hoursToDays = (organisation, hours = 0) => {
  return hours / organisation.hours_by_day
}

export const hoursToMinutes = (hours = 0) => {
  return snapToWhole(hours * 60)
}

// Estimations are stored in minutes, and typed in the unit the organisation
// displays durations in: hours or days.
export const durationToMinutes = (organisation, duration = 0) => {
  return organisation.format_duration_in_hours
    ? snapToWhole(duration * 60)
    : daysToMinutes(organisation, duration)
}
