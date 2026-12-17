// @vitest-environment node
import { ref } from 'vue'

import { buildBreakdownTourSteps } from '@/composables/tours/breakdown'
import i18n from '@/lib/i18n'

describe('composables/tours/breakdown', () => {
  const { t } = i18n.global

  const build = ({ isManager = true } = {}) => {
    const selection = ref(new Set())
    const steps = buildBreakdownTourSteps({ t, isManager, selection }).filter(
      Boolean
    )
    return { selection, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('selects a shot, then shows the assets to cast in it', () => {
    expect(stepIds()).toEqual(['intro', 'shot', 'assets', 'help'])
  })

  test('only presents the page to those who cannot cast', () => {
    expect(stepIds({ isManager: false })).toEqual(['intro', 'help'])
  })

  test('leaves the shot step once a shot is selected', () => {
    const { selection, steps } = build()
    const shot = findStep(steps, 'shot')
    expect(shot.instruction).toBe('Click a shot.')
    expect(shot.advanceWhen()).toBe(false)
    selection.value = new Set(['shot-1'])
    expect(shot.advanceWhen()).toBe(true)
  })
})
