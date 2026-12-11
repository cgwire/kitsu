// @vitest-environment node
import {
  buildOpenProductionsTourSteps,
  buildProductionsTourSteps
} from '@/composables/tours/productions'
import i18n from '@/lib/i18n'

describe('composables/tours/productions', () => {
  const { t } = i18n.global

  test('ends on the button of the production wizard', () => {
    const steps = buildProductionsTourSteps({ t })
    expect(steps.map(step => step.id)).toEqual(['intro', 'new'])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = buildProductionsTourSteps({ t })
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('The productions')
  })

  // The wizard is another page: the click finishes the tour.
  test('finishes the tour with the click on the button', () => {
    const steps = buildProductionsTourSteps({ t })
    const last = steps[steps.length - 1]
    expect(last.advanceOn).toBe('click')
    expect(last.instruction).toBe('Click "Add a production".')
  })
})

describe('composables/tours/productions, my productions', () => {
  const { t } = i18n.global

  const stepIds = isAdmin =>
    buildOpenProductionsTourSteps({ t, isAdmin }).map(step => step.id)

  test('ends on the button of the production wizard for an admin', () => {
    expect(stepIds(true)).toEqual(['intro', 'new'])
  })

  test('ends on the help menu for the others, who cannot create one', () => {
    expect(stepIds(false)).toEqual(['intro', 'help'])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = buildOpenProductionsTourSteps({ t, isAdmin: true })
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('Your productions')
  })

  test('finishes the tour with the click on the button', () => {
    const steps = buildOpenProductionsTourSteps({ t, isAdmin: true })
    const last = steps[steps.length - 1]
    expect(last.advanceOn).toBe('click')
    expect(last.instruction).toBe('Click "Create a new production".')
  })
})
