/*
 * First day of the week, numbered as Date.getDay(): 0 for Sunday to 6 for
 * Saturday.
 *
 * The day depends on the country, not on the language (Sunday in the United
 * States, Monday in the United Kingdom). The lists below are the countries
 * of COUNTRY_CODES that do not start on Monday, from CLDR 48 weekData
 * (firstDay), as Node 26 ships it. The Intl API that gives this day
 * (Intl.Locale weekInfo) needs Chrome 99 and Safari 17.
 */

import moment from 'moment-timezone'

export const SUNDAY_REGIONS = [
  'AG',
  'AS',
  'BD',
  'BR',
  'BS',
  'BT',
  'BW',
  'BZ',
  'CA',
  'CO',
  'DM',
  'DO',
  'ET',
  'GT',
  'GU',
  'HK',
  'HN',
  'ID',
  'IL',
  'IN',
  'IS',
  'JM',
  'JP',
  'KE',
  'KH',
  'KR',
  'LA',
  'MH',
  'MM',
  'MO',
  'MT',
  'MX',
  'MZ',
  'NI',
  'NP',
  'PA',
  'PE',
  'PH',
  'PK',
  'PR',
  'PT',
  'PY',
  'SA',
  'SG',
  'SV',
  'TH',
  'TT',
  'TW',
  'UM',
  'US',
  'VE',
  'VI',
  'WS',
  'YE',
  'ZA',
  'ZW'
]

export const SATURDAY_REGIONS = [
  'AF',
  'BH',
  'DJ',
  'DZ',
  'EG',
  'IQ',
  'IR',
  'JO',
  'KW',
  'LY',
  'OM',
  'QA',
  'SD',
  'SY'
]

export const FRIDAY_REGIONS = ['MV']

const isWeekday = value => Number.isInteger(value) && value >= 0 && value <= 6

// 'zh_Hant_TW' gives TW, and a language without a region its most likely
// one ('en' gives US).
const getLocaleRegion = locale => {
  try {
    return new Intl.Locale(locale.replace(/_/g, '-')).maximize().region
  } catch {
    return undefined
  }
}

const getRegionFirstDay = region => {
  if (SUNDAY_REGIONS.includes(region)) return 0
  if (SATURDAY_REGIONS.includes(region)) return 6
  if (FRIDAY_REGIONS.includes(region)) return 5
  return 1
}

// The day the person picked, else the one of their country, else the one
// of the region of their language.
export const getFirstDayOfWeek = person => {
  const { first_day_of_week: picked, country, locale } = person || {}
  if (isWeekday(picked)) return picked
  const region = country || (locale ? getLocaleRegion(locale) : undefined)
  return getRegionFirstDay(region)
}

// Midnight of the first day of the week holding the date. moment's own
// startOf('week') follows the week of the language instead.
export const getStartOfWeek = (date, firstDay) => {
  const start = moment(date).startOf('day')
  return start.subtract((start.day() - firstDay + 7) % 7, 'days')
}

// Whether a due date falls in the week starting on `start`. Zou sends a due
// date as a day at midnight UTC: compare the day, since the instant falls on
// the evening before west of UTC.
export const isDayInWeek = (date, start) => {
  const day = date?.slice(0, 10)
  return (
    Boolean(day) &&
    day >= start.format('YYYY-MM-DD') &&
    day < start.clone().add(1, 'week').format('YYYY-MM-DD')
  )
}
