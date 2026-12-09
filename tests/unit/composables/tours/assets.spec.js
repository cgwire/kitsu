// @vitest-environment node
import { ref } from 'vue'

import { buildAssetsTourSteps } from '@/composables/tours/assets'
import i18n from '@/lib/i18n'

describe('composables/tours/assets', () => {
  const { t } = i18n.global

  const build = ({ isManager = false, hasTasks = true } = {}) => {
    const isNewModalOpen = ref(false)
    const steps = buildAssetsTourSteps({
      t,
      isManager,
      hasTasks,
      isNewModalOpen
    }).filter(Boolean)
    return { isNewModalOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)

  test('creates an asset, opens a task, then shows the row actions', () => {
    expect(stepIds({ isManager: true, hasTasks: false })).toEqual([
      'intro',
      'new',
      'form',
      'status',
      'panel',
      'actions',
      'help'
    ])
  })

  test('opens a task for the other roles, who cannot edit assets', () => {
    expect(stepIds()).toEqual(['intro', 'status', 'panel', 'help'])
  })

  test('leaves the task panel out of a list without tasks', () => {
    expect(stepIds({ hasTasks: false })).toEqual(['intro', 'help'])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = build().steps
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('The asset list')
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build({ isManager: true })
    expect(steps.find(step => step.id === 'new').instruction).toBe(
      'Click "Create assets".'
    )
    expect(steps.find(step => step.id === 'form').instruction).toBe(
      'Click "Create an asset".'
    )
  })

  test('leaves the form step once the form is closed', () => {
    const { isNewModalOpen, steps } = build({ isManager: true })
    const form = steps.find(step => step.id === 'form')
    isNewModalOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    isNewModalOpen.value = false
    expect(form.advanceWhen()).toBe(true)
  })

  test('waits for the elements its actions show', () => {
    const { steps } = build({ isManager: true })
    expect(
      steps.filter(step => step.waitForElement).map(step => step.id)
    ).toEqual(['form', 'panel'])
  })
})
