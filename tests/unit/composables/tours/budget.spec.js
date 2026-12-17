// @vitest-environment node
import { ref } from 'vue'

import { buildBudgetTourSteps } from '@/composables/tours/budget'
import i18n from '@/lib/i18n'

describe('composables/tours/budget', () => {
  const { t } = i18n.global

  const build = ({ hasBudget = false } = {}) => {
    const isBudgetFormOpen = ref(false)
    const isEntryFormOpen = ref(false)
    const steps = buildBudgetTourSteps({
      t,
      hasBudget,
      isBudgetFormOpen,
      isEntryFormOpen
    }).filter(Boolean)
    return { isBudgetFormOpen, isEntryFormOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('creates a budget and an entry, then shows where to change them', () => {
    expect(stepIds()).toEqual([
      'intro',
      'new',
      'form',
      'entry',
      'entry-form',
      'actions',
      'budget-actions',
      'help'
    ])
  })

  test('adds an entry to the budget there is', () => {
    expect(stepIds({ hasBudget: true })).toEqual([
      'intro',
      'entry',
      'entry-form',
      'actions',
      'budget-actions',
      'help'
    ])
  })

  test('waits for the entry button the new budget shows', () => {
    expect(findStep(build().steps, 'entry').waitForElement).toBeGreaterThan(0)
    expect(
      findStep(build({ hasBudget: true }).steps, 'entry').waitForElement
    ).toBeUndefined()
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe(
      'Click "Create a new budget".'
    )
    expect(findStep(steps, 'entry').instruction).toBe('Click "Add an entry".')
    expect(findStep(steps, 'entry-form').instruction).toBe(
      'Click "Add an entry".'
    )
  })

  test('leaves each form step once its form is closed', () => {
    const { isBudgetFormOpen, isEntryFormOpen, steps } = build()
    const form = findStep(steps, 'form')
    const entryForm = findStep(steps, 'entry-form')
    isBudgetFormOpen.value = true
    isEntryFormOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    expect(entryForm.advanceWhen()).toBe(false)
    isBudgetFormOpen.value = false
    expect(form.advanceWhen()).toBe(true)
    expect(entryForm.advanceWhen()).toBe(false)
    isEntryFormOpen.value = false
    expect(entryForm.advanceWhen()).toBe(true)
  })
})
