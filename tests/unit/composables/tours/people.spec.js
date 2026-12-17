// @vitest-environment node
import { ref } from 'vue'

import { buildPeopleTourSteps } from '@/composables/tours/people'
import i18n from '@/lib/i18n'

describe('composables/tours/people', () => {
  const { t } = i18n.global

  const build = () => {
    const isFormOpen = ref(false)
    const steps = buildPeopleTourSteps({ t, isFormOpen }).filter(Boolean)
    return { isFormOpen, steps }
  }

  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('adds a person to departments, then invites them', () => {
    expect(build().steps.map(step => step.id)).toEqual([
      'intro',
      'new',
      'form',
      'help'
    ])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = build().steps
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('The studio team')
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe('Click "Add a new user".')
    expect(findStep(steps, 'form').instruction).toBe(
      'Click "Create user and send invitation".'
    )
  })

  test('leaves the form step once the form is closed', () => {
    const { isFormOpen, steps } = build()
    const form = findStep(steps, 'form')
    expect(form.waitForElement).toBeGreaterThan(0)
    isFormOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    isFormOpen.value = false
    expect(form.advanceWhen()).toBe(true)
  })
})
