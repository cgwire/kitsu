// @vitest-environment node

import { describe, it, expect } from 'vitest'

import { COUNTRY_CODES } from '@/lib/countries'
import {
  FRIDAY_REGIONS,
  SATURDAY_REGIONS,
  SUNDAY_REGIONS,
  getFirstDayOfWeek
} from '@/lib/week'

describe('lib/week', () => {
  describe('getFirstDayOfWeek', () => {
    it('keeps the day the person picked', () => {
      expect(
        getFirstDayOfWeek({
          first_day_of_week: 6,
          country: 'US',
          locale: 'fr_FR'
        })
      ).toBe(6)
      expect(
        getFirstDayOfWeek({ first_day_of_week: 0, country: 'FR' })
      ).toBe(0)
      expect(
        getFirstDayOfWeek({ first_day_of_week: 1, country: 'US' })
      ).toBe(1)
    })

    it('reads the day of the country without a picked day', () => {
      expect(getFirstDayOfWeek({ country: 'US', locale: 'fr_FR' })).toBe(0)
      expect(getFirstDayOfWeek({ country: 'GB', locale: 'en_US' })).toBe(1)
      expect(getFirstDayOfWeek({ country: 'FR', locale: 'en_US' })).toBe(1)
      expect(getFirstDayOfWeek({ country: 'IR', locale: 'en_US' })).toBe(6)
      expect(getFirstDayOfWeek({ country: 'MV', locale: 'en_US' })).toBe(5)
    })

    it('reads the region of the language without a country', () => {
      expect(getFirstDayOfWeek({ locale: 'en_US' })).toBe(0)
      expect(getFirstDayOfWeek({ country: null, locale: 'fr_FR' })).toBe(1)
      expect(getFirstDayOfWeek({ locale: 'ja_JP' })).toBe(0)
      expect(getFirstDayOfWeek({ locale: 'pt_BR' })).toBe(0)
      expect(getFirstDayOfWeek({ locale: 'fa_IR' })).toBe(6)
      expect(getFirstDayOfWeek({ locale: 'zh_Hans_CN' })).toBe(1)
      expect(getFirstDayOfWeek({ locale: 'zh_Hant_TW' })).toBe(0)
    })

    it('guesses the region of a language given without one', () => {
      expect(getFirstDayOfWeek({ locale: 'en' })).toBe(0)
      expect(getFirstDayOfWeek({ locale: 'fr' })).toBe(1)
    })

    it('ignores a picked value that is no weekday', () => {
      ;[7, -1, 1.5, '1', true, null].forEach(value => {
        expect(
          getFirstDayOfWeek({ first_day_of_week: value, country: 'US' })
        ).toBe(0)
      })
    })

    it('starts on Monday when nothing tells the day', () => {
      expect(getFirstDayOfWeek({})).toBe(1)
      expect(getFirstDayOfWeek(null)).toBe(1)
      expect(getFirstDayOfWeek(undefined)).toBe(1)
      expect(getFirstDayOfWeek({ locale: 'not a locale' })).toBe(1)
    })
  })

  it('lists only countries a person can pick, each one once', () => {
    const regions = [...SUNDAY_REGIONS, ...SATURDAY_REGIONS, ...FRIDAY_REGIONS]
    expect(new Set(regions).size).toBe(regions.length)
    regions.forEach(region => expect(COUNTRY_CODES).toContain(region))
  })
})
