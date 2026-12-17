// @vitest-environment node
import { ref } from 'vue'

import { buildListTourSteps, LIST_TOURS } from '@/composables/tours/list'
import i18n from '@/lib/i18n'

describe('composables/tours/list', () => {
  const { t, te } = i18n.global

  const build = (id, { canCreate = true } = {}) => {
    const isFormOpen = ref(false)
    const steps = buildListTourSteps({ t, id, canCreate, isFormOpen }).filter(
      Boolean
    )
    return { isFormOpen, steps }
  }

  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('creates a first entry, then shows the row actions', () => {
    expect(build('departments').steps.map(step => step.id)).toEqual([
      'intro',
      'new',
      'form',
      'actions',
      'help'
    ])
  })

  test('only presents the page to those who cannot create', () => {
    expect(
      build('sequences', { canCreate: false }).steps.map(step => step.id)
    ).toEqual(['intro', 'help'])
  })

  test('points to the elements marked after the id of the tour', () => {
    const { steps } = build('studios')
    expect(findStep(steps, 'new').element).toBe(
      '[data-tour="studios-header"] .new-button'
    )
    expect(findStep(steps, 'form').element).toBe(
      '[data-tour="studios-form"].is-active .modal-content'
    )
  })

  test('takes the new button of a page without a list header', () => {
    expect(findStep(build('episodes').steps, 'new').element).toBe(
      '[data-tour="new-episodes"]'
    )
  })

  test('takes the card actions of a list of cards', () => {
    expect(findStep(build('project-templates').steps, 'actions').element).toBe(
      '[data-tour="project-templates-list"] .template-actions'
    )
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build('departments')
    expect(findStep(steps, 'new').instruction).toBe(
      'Click "Add a department".'
    )
    expect(findStep(steps, 'form').instruction).toBe(
      'Click "Create a department".'
    )
  })

  test('leaves the form step once the form is closed', () => {
    const { isFormOpen, steps } = build('departments')
    const form = findStep(steps, 'form')
    expect(form.waitForElement).toBeGreaterThan(0)
    isFormOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    isFormOpen.value = false
    expect(form.advanceWhen()).toBe(true)
  })

  test.each(Object.keys(LIST_TOURS))('has the copy of the %s tour', id => {
    const key = id.replaceAll('-', '_')
    ;['intro', 'new', 'form', 'actions'].forEach(step => {
      expect(te(`tours.${key}.${step}.title`, 'en')).toBe(true)
      expect(te(`tours.${key}.${step}.text`, 'en')).toBe(true)
    })
    const { newLabel, createLabel } = LIST_TOURS[id]
    expect(te(newLabel, 'en')).toBe(true)
    expect(te(createLabel, 'en')).toBe(true)
  })
})
