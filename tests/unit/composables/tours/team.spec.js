// @vitest-environment node
import { ref } from 'vue'

import { buildTeamTourSteps } from '@/composables/tours/team'
import i18n from '@/lib/i18n'

describe('composables/tours/team', () => {
  const { t } = i18n.global

  const build = ({ isManager = true, canAdd = true, teamSize = 2 } = {}) => {
    const size = ref(teamSize)
    const steps = buildTeamTourSteps({
      t,
      isManager,
      canAdd,
      teamSize: size
    }).filter(Boolean)
    return { size, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('adds a member, then shows where to remove one', () => {
    expect(stepIds()).toEqual(['intro', 'add', 'actions', 'help'])
  })

  test('adds no member when everyone is in the team', () => {
    expect(stepIds({ canAdd: false })).toEqual(['intro', 'actions', 'help'])
  })

  test('only presents the page to those who cannot change the team', () => {
    expect(stepIds({ isManager: false })).toEqual(['intro', 'help'])
  })

  test('leaves the add step once the team grows', () => {
    const { size, steps } = build()
    const add = findStep(steps, 'add')
    expect(add.instruction).toBe('Pick a person, then click "Add".')
    expect(add.advanceWhen()).toBe(false)
    size.value = 3
    expect(add.advanceWhen()).toBe(true)
  })
})
