// @vitest-environment node
import { ref } from 'vue'

import { buildBotsTourSteps } from '@/composables/tours/bots'
import i18n from '@/lib/i18n'

describe('composables/tours/bots', () => {
  const { t } = i18n.global

  const build = ({ isAdmin = true } = {}) => {
    const isFormOpen = ref(false)
    const isTokenOpen = ref(false)
    const steps = buildBotsTourSteps({
      t,
      isAdmin,
      isFormOpen,
      isTokenOpen
    }).filter(Boolean)
    return { isFormOpen, isTokenOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('creates a bot and its token, then shows the row actions', () => {
    expect(stepIds()).toEqual([
      'intro',
      'new',
      'form',
      'token',
      'actions',
      'help'
    ])
  })

  test('only presents the page to those who cannot create a bot', () => {
    expect(stepIds({ isAdmin: false })).toEqual(['intro', 'help'])
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'new').instruction).toBe('Click "Add a new bot".')
    expect(findStep(steps, 'form').instruction).toBe('Click "Create bot".')
  })

  test('waits for the token window the new bot opens', () => {
    const { isTokenOpen, steps } = build()
    const token = findStep(steps, 'token')
    expect(token.waitForElement).toBeGreaterThan(0)
    isTokenOpen.value = true
    expect(token.advanceWhen()).toBe(false)
    isTokenOpen.value = false
    expect(token.advanceWhen()).toBe(true)
  })
})
