// @vitest-environment node
import { ref } from 'vue'

import { buildProfileTourSteps } from '@/composables/tours/profile'
import i18n from '@/lib/i18n'

describe('composables/tours/profile', () => {
  const { t } = i18n.global

  const build = ({ hasAvatar = false, canChangePassword = true } = {}) => {
    const isAvatarFormOpen = ref(false)
    const steps = buildProfileTourSteps({
      t,
      hasAvatar,
      canChangePassword,
      isAvatarFormOpen
    }).filter(Boolean)
    return { isAvatarFormOpen, steps }
  }

  const stepIds = options => build(options).steps.map(step => step.id)
  const findStep = (steps, id) => steps.find(step => step.id === id)

  test('sets an avatar, then points to the password', () => {
    expect(stepIds()).toEqual([
      'intro',
      'avatar',
      'avatar-form',
      'password',
      'help'
    ])
  })

  test('skips the avatar once there is one', () => {
    expect(stepIds({ hasAvatar: true })).toEqual(['intro', 'password', 'help'])
  })

  test('skips the password of an LDAP account, changed in the directory', () => {
    expect(stepIds({ canChangePassword: false })).toEqual([
      'intro',
      'avatar',
      'avatar-form',
      'help'
    ])
  })

  test('opens on the page in the middle of the screen', () => {
    const [intro] = build().steps
    expect(intro.element).toBeUndefined()
    expect(intro.title).toBe('Your profile')
  })

  test('names the buttons to click in its instructions', () => {
    const { steps } = build()
    expect(findStep(steps, 'avatar').instruction).toBe(
      'Click "Change avatar".'
    )
    expect(findStep(steps, 'avatar-form').instruction).toBe(
      'Click "Save the picture".'
    )
  })

  test('leaves the avatar form step once the form is closed', () => {
    const { isAvatarFormOpen, steps } = build()
    const form = findStep(steps, 'avatar-form')
    expect(form.waitForElement).toBeGreaterThan(0)
    isAvatarFormOpen.value = true
    expect(form.advanceWhen()).toBe(false)
    isAvatarFormOpen.value = false
    expect(form.advanceWhen()).toBe(true)
  })

  test('asks for no password change, only shows where to make it', () => {
    const password = findStep(build().steps, 'password')
    expect(password.instruction).toBeUndefined()
    expect(password.advanceOn).toBeUndefined()
  })
})
