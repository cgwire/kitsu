// @vitest-environment node
import { buildIntroTourSteps, INTRO_TOURS } from '@/composables/tours/intro'
import i18n from '@/lib/i18n'

describe('composables/tours/intro', () => {
  const { t, te } = i18n.global

  test('presents the page, then points to the help menu', () => {
    const steps = buildIntroTourSteps({ t, id: 'timesheets' })
    expect(steps.map(step => step.id)).toEqual(['intro', 'help'])
    expect(steps[0].element).toBeUndefined()
    expect(steps[0].title).toBe('Timesheets')
  })

  test('reads the copy of an id with dashes under underscores', () => {
    const [intro] = buildIntroTourSteps({ t, id: 'main-schedule' })
    expect(intro.title).toBe(t('tours.main_schedule.intro.title'))
  })

  test.each(INTRO_TOURS)('has the copy of the %s tour', id => {
    const key = `tours.${id.replaceAll('-', '_')}.intro`
    expect(te(`${key}.title`, 'en')).toBe(true)
    expect(te(`${key}.text`, 'en')).toBe(true)
  })
})
