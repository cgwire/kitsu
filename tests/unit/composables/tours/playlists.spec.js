// @vitest-environment node
import { ref } from 'vue'

import { buildPlaylistsTourSteps } from '@/composables/tours/playlists'
import i18n from '@/lib/i18n'

describe('composables/tours/playlists', () => {
  const { t } = i18n.global

  const build = ({ canCreate = true } = {}) => {
    const isFormOpen = ref(false)
    const steps = buildPlaylistsTourSteps({ t, canCreate, isFormOpen }).filter(
      Boolean
    )
    return { isFormOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('creates and fills a playlist, then shows where to change it', () => {
    expect(stepIds()).toEqual(['intro', 'new', 'form', 'add', 'actions', 'help'])
  })

  test('only presents the page to those who cannot create a playlist', () => {
    expect(stepIds({ canCreate: false })).toEqual(['intro', 'help'])
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe('Click "Add a playlist".')
    expect(findStep(steps, 'form').instruction).toBe('Click "Create playlist".')
  })

  test('waits for the addition panel the new playlist opens', () => {
    const { isFormOpen, steps } = build()
    const form = findStep(steps, 'form')
    isFormOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    isFormOpen.value = false
    expect(form.advanceWhen()).toBe(true)
    expect(findStep(steps, 'add').waitForElement).toBeGreaterThan(0)
  })
})
