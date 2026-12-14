// @vitest-environment node

import { vi } from 'vitest'
import { reactive } from 'vue'

import { useOnboarding } from '@/composables/onboarding'
import { loadOnboardingProgress, saveOnboardingProgress } from '@/lib/onboarding'

// The state is shared by every caller, like the alert and the topbar button:
// each test runs as a user of its own.
let userCount = 0
const makeUser = (data = {}) => ({
  id: `user-${++userCount}`,
  role: 'admin',
  has_avatar: false,
  ...data
})

// Every step is pending unless the test says otherwise.
const makeStore = ({ user = makeUser(), getters = {}, results = {} } = {}) => {
  const store = {
    getters: reactive({
      user,
      activePeople: [],
      openProductions: [],
      ...getters
    }),
    dispatch: vi.fn(action =>
      action in results
        ? Promise.resolve(results[action])
        : Promise.resolve(action === 'countShots' ? 0 : false)
    )
  }
  return store
}

const doneSteps = onboarding =>
  onboarding.steps.value.filter(step => step.isDone).map(({ id }) => id)

describe('useOnboarding', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  test('stays hidden until the steps of the user are checked', async () => {
    const onboarding = useOnboarding(makeStore())
    expect(onboarding.isAlertVisible.value).toBe(false)
    expect(onboarding.isButtonVisible.value).toBe(false)

    await onboarding.refresh()

    expect(onboarding.isAlertVisible.value).toBe(true)
    expect(onboarding.nbDoneSteps.value).toBe(0)
  })

  test('marks the steps done that the checks confirm, and saves them', async () => {
    const store = makeStore({
      user: makeUser({ has_avatar: true }),
      results: { countShots: 4 }
    })
    const onboarding = useOnboarding(store)

    await onboarding.refresh()

    expect(doneSteps(onboarding)).toEqual(['profile', 'shot'])
    expect(onboarding.nbDoneSteps.value).toBe(2)
    expect(onboarding.progress.value).toBe(40)
    expect(onboarding.isComplete.value).toBe(false)
    expect(loadOnboardingProgress(store.getters.user.id)).toEqual({
      doneStepIds: ['profile', 'shot'],
      checkedStepIds: [],
      isDismissed: false
    })
  })

  test('never shows the checklist to a user who did every step before', async () => {
    const store = makeStore({
      user: makeUser({ has_avatar: true }),
      getters: {
        activePeople: [{ id: 'person-2' }],
        openProductions: [{ id: 'production-1' }]
      },
      results: { countShots: 1, hasTaskAssignedBy: true }
    })
    const onboarding = useOnboarding(store)

    await onboarding.refresh()

    expect(onboarding.isComplete.value).toBe(true)
    expect(onboarding.isAlertVisible.value).toBe(false)
    expect(onboarding.isButtonVisible.value).toBe(false)
    expect(loadOnboardingProgress(store.getters.user.id).isDismissed).toBe(true)
  })

  test('congratulates a user who finishes the last step', async () => {
    const store = makeStore({
      user: makeUser({ has_avatar: true }),
      getters: {
        activePeople: [{ id: 'person-2' }],
        openProductions: [{ id: 'production-1' }]
      },
      results: { countShots: 1 }
    })
    const onboarding = useOnboarding(store)
    await onboarding.refresh()

    store.dispatch.mockResolvedValue(true)
    await onboarding.refresh({ isForced: true })

    expect(onboarding.isComplete.value).toBe(true)
    expect(onboarding.isAlertVisible.value).toBe(true)

    onboarding.dismiss()
    expect(onboarding.isAlertVisible.value).toBe(false)
    expect(onboarding.isButtonVisible.value).toBe(false)
  })

  test('checks a done step no more', async () => {
    const store = makeStore({ results: { countShots: 2 } })
    const onboarding = useOnboarding(store)
    await onboarding.refresh()
    store.dispatch.mockClear()

    await onboarding.refresh({ isForced: true })

    expect(store.dispatch).not.toHaveBeenCalledWith('countShots')
    expect(store.dispatch).toHaveBeenCalledWith(
      'hasTaskAssignedBy',
      store.getters.user.id
    )
  })

  test('keeps a step pending when its check fails', async () => {
    const error = new Error('Server down')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = makeStore()
    store.dispatch.mockRejectedValue(error)
    const onboarding = useOnboarding(store)

    await onboarding.refresh()

    expect(onboarding.nbDoneSteps.value).toBe(0)
    expect(onboarding.isAlertVisible.value).toBe(true)
    expect(console.error).toHaveBeenCalledWith(error)
  })

  test('counts a step checked by hand, saves it, and checks it no more', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()
    store.dispatch.mockClear()

    onboarding.toggleStep('shot')

    const shotStep = onboarding.steps.value.find(({ id }) => id === 'shot')
    expect(shotStep.isDone).toBe(true)
    expect(shotStep.isCheckedByHand).toBe(true)
    expect(onboarding.nbDoneSteps.value).toBe(1)
    expect(onboarding.progress.value).toBe(20)
    expect(loadOnboardingProgress(store.getters.user.id)).toEqual({
      doneStepIds: [],
      checkedStepIds: ['shot'],
      isDismissed: false
    })

    await onboarding.refresh({ isForced: true })

    expect(store.dispatch).not.toHaveBeenCalledWith('countShots')
    expect(store.dispatch).toHaveBeenCalledWith(
      'hasTaskAssignedBy',
      store.getters.user.id
    )
  })

  test('unchecks a step checked by hand, to check it again', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()

    onboarding.toggleStep('shot')
    onboarding.toggleStep('shot')

    const shotStep = onboarding.steps.value.find(({ id }) => id === 'shot')
    expect(shotStep.isDone).toBe(false)
    expect(shotStep.isCheckedByHand).toBe(false)
    expect(onboarding.nbDoneSteps.value).toBe(0)
    expect(
      loadOnboardingProgress(store.getters.user.id).checkedStepIds
    ).toEqual([])

    store.dispatch.mockClear()
    await onboarding.refresh({ isForced: true })

    expect(store.dispatch).toHaveBeenCalledWith('countShots')
  })

  // The next check would tick it again.
  test('keeps a step done that the check confirmed', async () => {
    const store = makeStore({ results: { countShots: 2 } })
    const onboarding = useOnboarding(store)
    await onboarding.refresh()

    onboarding.toggleStep('shot')

    const shotStep = onboarding.steps.value.find(({ id }) => id === 'shot')
    expect(shotStep.isDone).toBe(true)
    expect(shotStep.isCheckedByHand).toBe(false)
    expect(loadOnboardingProgress(store.getters.user.id)).toEqual({
      doneStepIds: ['shot'],
      checkedStepIds: [],
      isDismissed: false
    })
  })

  // A user who wants no picture can be done with the checklist.
  test('completes the checklist with a step checked by hand', async () => {
    const store = makeStore({
      getters: {
        activePeople: [{ id: 'person-2' }],
        openProductions: [{ id: 'production-1' }]
      },
      results: { countShots: 1, hasTaskAssignedBy: true }
    })
    const onboarding = useOnboarding(store)
    await onboarding.refresh()
    expect(onboarding.isComplete.value).toBe(false)

    onboarding.toggleStep('profile')

    expect(onboarding.isComplete.value).toBe(true)
    expect(onboarding.progress.value).toBe(100)
    expect(onboarding.isAlertVisible.value).toBe(true)

    onboarding.dismiss()

    expect(onboarding.isButtonVisible.value).toBe(false)
  })

  test('keeps its own progress when the browser cannot store it', async () => {
    const onboarding = useOnboarding(makeStore())
    await onboarding.refresh()
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    onboarding.toggleStep('shot')
    onboarding.dismiss()
    await onboarding.refresh({ isForced: true })

    expect(doneSteps(onboarding)).toEqual(['shot'])
    expect(onboarding.isButtonVisible.value).toBe(true)
    expect(consoleError).toHaveBeenCalledTimes(3)
  })

  test('moves the closed checklist to the topbar button, and back', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()

    onboarding.dismiss()

    expect(onboarding.isAlertVisible.value).toBe(false)
    expect(onboarding.isButtonVisible.value).toBe(true)
    expect(loadOnboardingProgress(store.getters.user.id).isDismissed).toBe(true)

    onboarding.reopen()

    expect(onboarding.isAlertVisible.value).toBe(true)
    expect(onboarding.isButtonVisible.value).toBe(false)
    expect(loadOnboardingProgress(store.getters.user.id).isDismissed).toBe(
      false
    )
  })

  test('checks again on reopening', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()
    onboarding.dismiss()
    store.dispatch.mockResolvedValue(true)

    await onboarding.reopen()

    expect(doneSteps(onboarding)).toContain('task_assignment')
  })

  test('shares its state between its callers', async () => {
    const store = makeStore()
    const alert = useOnboarding(store)
    const button = useOnboarding(store)
    await alert.refresh()

    alert.dismiss()

    expect(button.isButtonVisible.value).toBe(true)
  })

  test('checks at most once in a while unless forced', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()
    store.dispatch.mockClear()

    await onboarding.refresh()
    expect(store.dispatch).not.toHaveBeenCalled()

    vi.advanceTimersByTime(10000)
    await onboarding.refresh()
    expect(store.dispatch).toHaveBeenCalled()
  })

  test('runs one check at a time', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)

    await Promise.all([
      onboarding.refresh(),
      onboarding.refresh({ isForced: true })
    ])

    expect(store.dispatch).toHaveBeenCalledTimes(2)
  })

  test('shows the progress stored in the browser before any check', () => {
    const user = makeUser()
    saveOnboardingProgress(user.id, {
      doneStepIds: ['profile', 'production'],
      isDismissed: true
    })
    const onboarding = useOnboarding(makeStore({ user }))

    onboarding.refresh()

    expect(onboarding.nbDoneSteps.value).toBe(2)
    expect(onboarding.isButtonVisible.value).toBe(true)
  })

  test('shows the steps checked by hand stored in the browser', () => {
    const user = makeUser()
    saveOnboardingProgress(user.id, {
      doneStepIds: ['profile'],
      checkedStepIds: ['team_member', 'shot'],
      isDismissed: true
    })
    const onboarding = useOnboarding(makeStore({ user }))

    onboarding.refresh()

    expect(onboarding.nbDoneSteps.value).toBe(3)
    expect(
      onboarding.steps.value
        .filter(step => step.isCheckedByHand)
        .map(({ id }) => id)
    ).toEqual(['team_member', 'shot'])
  })

  test('ignores a stored step the checklist no longer has', async () => {
    const user = makeUser()
    saveOnboardingProgress(user.id, {
      doneStepIds: ['profile', 'retired_step'],
      isDismissed: false
    })
    const onboarding = useOnboarding(makeStore({ user }))

    await onboarding.refresh()

    expect(onboarding.nbDoneSteps.value).toBe(1)
    expect(onboarding.steps.value).toHaveLength(5)
  })

  test('takes the progress of the next user who logs in', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()
    onboarding.dismiss()

    const nextUser = makeUser()
    saveOnboardingProgress(nextUser.id, {
      doneStepIds: ['profile'],
      isDismissed: false
    })
    store.getters.user = nextUser
    expect(onboarding.isButtonVisible.value).toBe(false)

    await onboarding.refresh()

    expect(onboarding.isAlertVisible.value).toBe(true)
    expect(doneSteps(onboarding)).toEqual(['profile'])
  })

  test('hides everything once the user logs out', async () => {
    const store = makeStore()
    const onboarding = useOnboarding(store)
    await onboarding.refresh()

    store.getters.user = null

    expect(onboarding.isAlertVisible.value).toBe(false)
    await expect(onboarding.refresh()).resolves.toBeUndefined()
  })

  describe('roles', () => {
    const ROLES_WITHOUT_STEPS = ['user', 'client', 'vendor']
    // Kitsu 1.0.84 gave every role the steps of an admin.
    const PROGRESSES_OF_1_0_84 = [
      ['an open checklist', { doneStepIds: [], isDismissed: false }],
      ['a closed checklist', { doneStepIds: ['profile'], isDismissed: true }]
    ]

    // Nothing saved either: a promotion later starts the checklist afresh.
    test.each(ROLES_WITHOUT_STEPS)(
      'shows nothing to a %s and checks nothing',
      async role => {
        const store = makeStore({ user: makeUser({ role }) })
        const onboarding = useOnboarding(store)

        await onboarding.refresh({ isForced: true })

        expect(onboarding.steps.value).toEqual([])
        expect(onboarding.isAlertVisible.value).toBe(false)
        expect(onboarding.isButtonVisible.value).toBe(false)
        expect(store.dispatch).not.toHaveBeenCalled()
        expect(loadOnboardingProgress(store.getters.user.id)).toBeNull()
      }
    )

    test.each(
      ROLES_WITHOUT_STEPS.flatMap(role =>
        PROGRESSES_OF_1_0_84.map(([name, progress]) => [role, name, progress])
      )
    )('shows nothing to a %s with %s', async (role, name, progress) => {
      const user = makeUser({ role })
      saveOnboardingProgress(user.id, progress)
      const store = makeStore({ user })
      const onboarding = useOnboarding(store)

      await onboarding.refresh({ isForced: true })

      expect(onboarding.isAlertVisible.value).toBe(false)
      expect(onboarding.isButtonVisible.value).toBe(false)
      expect(store.dispatch).not.toHaveBeenCalled()
    })

    // A change of role reloads the user of the open page.
    test('hides the checklist of a supervisor turned artist', async () => {
      const store = makeStore({ user: makeUser({ role: 'supervisor' }) })
      const onboarding = useOnboarding(store)
      await onboarding.refresh()
      expect(onboarding.isAlertVisible.value).toBe(true)

      store.getters.user = { ...store.getters.user, role: 'user' }

      expect(onboarding.isAlertVisible.value).toBe(false)
      expect(onboarding.isButtonVisible.value).toBe(false)
    })

    test('checks the steps of a supervisor only', async () => {
      const store = makeStore({ user: makeUser({ role: 'supervisor' }) })
      const onboarding = useOnboarding(store)

      await onboarding.refresh()

      expect(onboarding.isAlertVisible.value).toBe(true)
      expect(store.dispatch).toHaveBeenCalledOnce()
      expect(store.dispatch).toHaveBeenCalledWith(
        'hasTaskAssignedBy',
        store.getters.user.id
      )
    })

    test('counts the steps of a manager in a progress of 1.0.84', async () => {
      const user = makeUser({ role: 'manager' })
      saveOnboardingProgress(user.id, {
        doneStepIds: ['profile', 'team_member', 'production', 'shot'],
        isDismissed: true
      })
      const onboarding = useOnboarding(makeStore({ user }))

      await onboarding.refresh()

      expect(doneSteps(onboarding)).toEqual(['profile', 'shot'])
      expect(onboarding.steps.value).toHaveLength(3)
      expect(onboarding.isButtonVisible.value).toBe(true)
    })
  })
})
