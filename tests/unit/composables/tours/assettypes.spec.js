// @vitest-environment node
import { ref } from 'vue'

import { buildAssetTypesTourSteps } from '@/composables/tours/assetTypes'
import i18n from '@/lib/i18n'

describe('composables/tours/assetTypes', () => {
  const { t } = i18n.global

  const build = () => {
    const isFormOpen = ref(false)
    const steps = buildAssetTypesTourSteps({ t, isFormOpen }).filter(Boolean)
    return { isFormOpen, steps }
  }

  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('adds an asset type, then shows the row actions', () => {
    expect(build().steps.map(step => step.id)).toEqual([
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
    expect(intro.title).toBe('Asset types')
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe(
      'Click "Add an asset type".'
    )
    expect(findStep(steps, 'form').instruction).toBe(
      'Click "Create an asset type".'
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
