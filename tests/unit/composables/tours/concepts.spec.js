// @vitest-environment node
import { ref } from 'vue'

import { buildConceptsTourSteps } from '@/composables/tours/concepts'
import i18n from '@/lib/i18n'

describe('composables/tours/concepts', () => {
  const { t } = i18n.global

  const build = () => {
    const isFormOpen = ref(false)
    const steps = buildConceptsTourSteps({ t, isFormOpen }).filter(Boolean)
    return { isFormOpen, steps }
  }

  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('uploads concepts, then opens one', () => {
    expect(build().steps.map(step => step.id)).toEqual([
      'intro',
      'new',
      'form',
      'select',
      'help'
    ])
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe(
      'Click "Add new concepts".'
    )
    expect(findStep(steps, 'form').instruction).toBe(
      'Click "Add the concepts".'
    )
    expect(findStep(steps, 'select').advanceOn).toBe('click')
  })

  test('leaves the form step once the form is closed', () => {
    const { isFormOpen, steps } = build()
    const form = findStep(steps, 'form')
    isFormOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    isFormOpen.value = false
    expect(form.advanceWhen()).toBe(true)
  })
})
