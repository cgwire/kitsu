// @vitest-environment node
import { ref } from 'vue'

import { buildShotsTourSteps } from '@/composables/tours/shots'
import i18n from '@/lib/i18n'

describe('composables/tours/shots', () => {
  const { t } = i18n.global

  const build = ({ isManager = true, isAllEpisodes = false } = {}) => {
    const isFormOpen = ref(false)
    const steps = buildShotsTourSteps({
      t,
      isManager,
      isAllEpisodes,
      isFormOpen
    }).filter(Boolean)
    return { isFormOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('creates sequences and shots, then shows the row actions', () => {
    expect(stepIds()).toEqual(['intro', 'new', 'form', 'actions', 'help'])
  })

  test('only presents the page to the other roles', () => {
    expect(stepIds({ isManager: false })).toEqual(['intro', 'help'])
  })

  test('creates no shot from the list of all episodes', () => {
    expect(stepIds({ isAllEpisodes: true })).toEqual([
      'intro',
      'actions',
      'help'
    ])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = build().steps
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('The shot list')
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe('Click "Create shots".')
    expect(findStep(steps, 'form').instruction).toBe(
      'Click "Close" once your shots are created.'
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
