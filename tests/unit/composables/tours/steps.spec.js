// @vitest-environment node
import { buildBackStep } from '@/composables/tours/steps'
import i18n from '@/lib/i18n'

describe('composables/tours/steps', () => {
  const { t } = i18n.global

  test('ends a tour on the help menu, where it can be taken again', () => {
    expect(buildBackStep(t)).toMatchObject({
      id: 'help',
      element: '[data-tour="help"]',
      title: 'Back to the tour'
    })
  })
})
