import { computed, reactive } from 'vue'
import { useStore } from 'vuex'

import {
  getOnboardingStorageKey,
  getOnboardingSteps,
  loadOnboardingProgress,
  saveOnboardingProgress
} from '@/lib/onboarding'

// Each navigation asks for a check: this spaces out the requests of the API
// checks.
const MIN_REFRESH_INTERVAL = 10000

// One state for the alert and the topbar button, the one of the logged in
// user.
const state = reactive({
  userId: null,
  // The steps the checks confirmed, then the ones the user checked by hand
  doneStepIds: [],
  checkedStepIds: [],
  isDismissed: false,
  // Whether the steps of the user were ever checked, in this browser
  isLoaded: false
})
let lastRefreshAt = 0
let runningRefresh = null

const loadUser = userId => {
  const progress = loadOnboardingProgress(userId)
  state.userId = userId
  state.doneStepIds = progress?.doneStepIds || []
  state.checkedStepIds = progress?.checkedStepIds || []
  state.isDismissed = progress?.isDismissed || false
  state.isLoaded = progress !== null
  lastRefreshAt = 0
  runningRefresh = null
}

const saveProgress = () =>
  saveOnboardingProgress(state.userId, {
    doneStepIds: state.doneStepIds,
    checkedStepIds: state.checkedStepIds,
    isDismissed: state.isDismissed
  })

// Another tab of the user saved its progress: this one takes it, or its next
// save would write back what it read before. `storage` fires in the other
// tabs only, once the write succeeded.
const followOtherTab = event => {
  if (state.userId && event.key === getOnboardingStorageKey(state.userId)) {
    const progress = loadOnboardingProgress(state.userId)
    if (progress) {
      state.doneStepIds = [
        ...new Set([...state.doneStepIds, ...progress.doneStepIds])
      ]
      state.checkedStepIds = progress.checkedStepIds
      state.isDismissed = progress.isDismissed
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', followOtherTab)
}

// A failed check leaves its step pending, to be checked again later.
const runCheck = (step, context) =>
  Promise.resolve()
    .then(() => step.isDone(context))
    .catch(err => {
      console.error(err)
      return false
    })

/**
 * The onboarding checklist of the logged in user: its steps, which of them
 * are done, and whether it shows as an alert or as a button of the topbar.
 * A step once done stays done: only the pending ones are checked again. The
 * user can also check a pending step by hand, then uncheck it: such a step
 * counts as done, and is checked no more.
 *
 * @param {import('vuex').Store} store - the store, by default the one of the
 *   app
 */
export const useOnboarding = (store = useStore()) => {
  // Computed
  // --------------------------------------------------------------------------

  const user = computed(() => store.getters.user)

  const isCurrentUserLoaded = computed(
    () => Boolean(user.value?.id) && state.userId === user.value.id
  )

  const steps = computed(() =>
    getOnboardingSteps(user.value?.role).map(step => {
      const isCheckedByHand =
        !state.doneStepIds.includes(step.id) &&
        state.checkedStepIds.includes(step.id)
      return {
        ...step,
        isDone: state.doneStepIds.includes(step.id) || isCheckedByHand,
        isCheckedByHand,
        route: step.getRoute({ store, user: user.value })
      }
    })
  )

  const nbDoneSteps = computed(
    () => steps.value.filter(step => step.isDone).length
  )

  const isComplete = computed(() => nbDoneSteps.value === steps.value.length)

  const progress = computed(() =>
    steps.value.length > 0
      ? Math.round((100 * nbDoneSteps.value) / steps.value.length)
      : 100
  )

  // Nothing to show once a change of role leaves the user of the open page
  // with no step.
  const isShown = computed(
    () =>
      isCurrentUserLoaded.value &&
      state.isLoaded &&
      getOnboardingSteps(user.value.role).length > 0
  )

  const isAlertVisible = computed(() => isShown.value && !state.isDismissed)

  const isButtonVisible = computed(
    () => isShown.value && state.isDismissed && !isComplete.value
  )

  // Functions
  // --------------------------------------------------------------------------

  const checkPendingSteps = async checkedUser => {
    const isFirstCheck = !state.isLoaded
    const pendingSteps = getOnboardingSteps(checkedUser.role).filter(
      step =>
        !state.doneStepIds.includes(step.id) &&
        !state.checkedStepIds.includes(step.id)
    )
    const context = { store, user: checkedUser }
    const results = await Promise.all(
      pendingSteps.map(step => runCheck(step, context))
    )
    if (state.userId !== checkedUser.id) return
    const newDoneStepIds = pendingSteps
      .filter((step, index) => results[index])
      .map(({ id }) => id)
    // (another tab may have saved some of them done while this check ran)
    state.doneStepIds = [...new Set([...state.doneStepIds, ...newDoneStepIds])]
    // Every step done before the checklist ever showed: no newcomer.
    if (isFirstCheck && newDoneStepIds.length === pendingSteps.length) {
      state.isDismissed = true
    }
    state.isLoaded = true
    saveProgress()
  }

  const refresh = ({ isForced = false } = {}) => {
    const checkedUser = user.value
    if (!checkedUser?.id) return Promise.resolve()
    // Nothing to check, nor to save: a first check would save the checklist
    // as closed, and the user once promoted would never see it.
    if (getOnboardingSteps(checkedUser.role).length === 0) {
      return Promise.resolve()
    }
    if (state.userId !== checkedUser.id) loadUser(checkedUser.id)
    if (runningRefresh) return runningRefresh
    const now = Date.now()
    if (!isForced && now - lastRefreshAt < MIN_REFRESH_INTERVAL) {
      return Promise.resolve()
    }
    lastRefreshAt = now
    const refreshing = checkPendingSteps(checkedUser).finally(() => {
      if (runningRefresh === refreshing) runningRefresh = null
    })
    runningRefresh = refreshing
    return refreshing
  }

  // A step the checks confirmed stays done: the next check would tick it
  // again.
  const toggleStep = stepId => {
    if (!state.doneStepIds.includes(stepId)) {
      state.checkedStepIds = state.checkedStepIds.includes(stepId)
        ? state.checkedStepIds.filter(id => id !== stepId)
        : [...state.checkedStepIds, stepId]
      saveProgress()
    }
  }

  const dismiss = () => {
    state.isDismissed = true
    saveProgress()
  }

  const reopen = () => {
    state.isDismissed = false
    saveProgress()
    return refresh({ isForced: true })
  }

  return {
    steps,
    nbDoneSteps,
    isComplete,
    progress,
    isAlertVisible,
    isButtonVisible,
    refresh,
    toggleStep,
    dismiss,
    reopen
  }
}
