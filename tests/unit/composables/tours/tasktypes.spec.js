// @vitest-environment node
import { ref } from 'vue'

import { buildTaskTypesTourSteps } from '@/composables/tours/taskTypes'
import i18n from '@/lib/i18n'

describe('composables/tours/taskTypes', () => {
  const { t } = i18n.global

  const build = ({ tab = 'assets' } = {}) => {
    const entityTab = ref(tab)
    const isFormOpen = ref(false)
    const steps = buildTaskTypesTourSteps({
      t,
      entityTab,
      isFormOpen
    }).filter(Boolean)
    return { entityTab, isFormOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('opens the shot tab, adds a task type, then shows the row actions', () => {
    expect(stepIds()).toEqual([
      'intro',
      'shots',
      'new',
      'form',
      'actions',
      'help'
    ])
  })

  test('skips the tab step when the shot tab is open', () => {
    expect(stepIds({ tab: 'shots' })).toEqual([
      'intro',
      'new',
      'form',
      'actions',
      'help'
    ])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = build().steps
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('Task types')
  })

  test('leaves the tab step once the shot tab is open', () => {
    const { entityTab, steps } = build()
    const shots = findStep(steps, 'shots')
    expect(shots.instruction).toBe('Click the "Shots" tab.')
    expect(shots.advanceWhen()).toBe(false)
    entityTab.value = 'shots'
    expect(shots.advanceWhen()).toBe(true)
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe(
      'Click "Add a task type".'
    )
    expect(findStep(steps, 'form').instruction).toBe(
      'Click "Create a new task type".'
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
