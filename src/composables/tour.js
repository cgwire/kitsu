import moment from 'moment'
import { computed, onScopeDispose, ref, shallowRef, toValue, watch } from 'vue'
import { useStore } from 'vuex'

import { usePhoneLayout } from '@/composables/phoneLayout'
import i18n from '@/lib/i18n'
import { isFreeEscape } from '@/lib/keyboard'
import localPreferences from '@/lib/preferences'
import { parseDate } from '@/lib/time'

// Local storage key of the tour states, by tour id: { status, step }, where
// status is 'paused' (step holds the id of the step it stopped at) or 'done'.
// A tour with no state was never seen.
export const TOURS_KEY = 'tours'
// Local storage key of the "Don't show tours again" choice: no tour starts by
// itself any more, the help menu still starts them.
export const TOURS_OFF_KEY = 'tours-off'

// The age of an account, in days, from which no tour starts by itself.
const NEW_ACCOUNT_DAYS = 7

// The popups of a form open out of it: the ones of App.vue, the list of
// ComboboxTaskType and the date pickers. driver.js takes the clicks from all
// the page but the element of the step and these.
const POPUPS_SELECTOR =
  '#theme-popups > *, body > .select-input, .dp--menu-wrapper'

// A stack, as in helpPage.js: the next page can register before the previous
// one unmounts.
const tours = shallowRef([])
// { tour, driver, watchers }: the watchers of the advanceWhen conditions
const running = shallowRef(null)
// localStorage is not reactive: each write bumps it.
const stateVersion = ref(0)

// Escape decides on keydown, while the layer it closes is still open:
// driver.js acts on keyup.
let isLastEscapeFree = true

// Functions
// --------------------------------------------------------------------------

const readStates = () => {
  const states = localPreferences.getObjectPreference(TOURS_KEY)
  return states && typeof states === 'object' ? states : {}
}

const setTourState = (id, state) => {
  localPreferences.setObjectPreference(TOURS_KEY, {
    ...readStates(),
    [id]: state
  })
  stateVersion.value += 1
}

const getStatus = id => readStates()[id]?.status ?? 'new'

const readToursOff = () => {
  stateVersion.value // eslint-disable-line no-unused-expressions
  return localPreferences.getBoolPreference(TOURS_OFF_KEY)
}

const setToursOff = isOff => {
  localPreferences.setBoolPreference(TOURS_OFF_KEY, isOff)
  stateVersion.value += 1
}

// A closed modal or a v-show panel keeps its markup in the page: a step
// points to the first match on screen.
const isDisplayed = element =>
  !element ||
  (getComputedStyle(element).display !== 'none' &&
    isDisplayed(element.parentElement))

const findDisplayed = selector => () =>
  Array.from(document.querySelectorAll(selector)).find(element =>
    isDisplayed(element)
  )

const loadDriver = async () => {
  const [{ driver }] = await Promise.all([
    import('driver.js'),
    import('driver.js/dist/driver.css'),
    import('@/styles/tour.scss')
  ])
  return driver
}

// The popover lives in <body>, out of the themed root of App.vue.
const isDarkTheme = () => Boolean(document.querySelector('.theme.dark'))

// The previous step is deselected after the next one is highlighted: each
// step stops its own watcher. The watcher starts with the highlight, which
// then animates for a while: the condition may turn true before the end,
// when driver.js takes the advance.
const toDriveStep = (step, getDriver, watchers) => {
  let stopWatcher = null
  const unwatch = () => {
    stopWatcher?.()
    watchers.delete(stopWatcher)
    stopWatcher = null
  }
  const advanceIfDone = isDone => {
    if (isDone) getDriver().advance()
  }
  return {
    element:
      typeof step.element === 'string'
        ? findDisplayed(step.element)
        : step.element,
    advanceOn: step.advanceOn,
    // A form opened from a button that a step only shows would stay under
    // the overlay, out of reach.
    disableActiveInteraction: !step.instruction && !step.isInteractive,
    waitForElement: step.waitForElement,
    data: { id: step.id },
    popover: {
      title: step.title,
      description: step.description,
      instruction: step.instruction,
      side: step.side,
      align: step.align
    },
    onHighlightStarted: () => {
      unwatch()
      if (step.advanceWhen) {
        stopWatcher = watch(step.advanceWhen, advanceIfDone)
        watchers.add(stopWatcher)
      }
    },
    onHighlighted: () => {
      if (step.advanceWhen) advanceIfDone(step.advanceWhen())
    },
    onDeselected: unwatch
  }
}

const onKeyDown = event => {
  if (event.key === 'Escape') isLastEscapeFree = isFreeEscape(event)
}

const closeTour = getState => {
  const current = running.value
  if (current) {
    const state = getState(current.driver)
    current.watchers.forEach(stop => stop())
    running.value = null
    window.removeEventListener('keydown', onKeyDown, true)
    setTourState(current.tour.id, state)
    current.driver.destroy()
  }
}

const pauseTour = () =>
  closeTour(driver => ({
    status: 'paused',
    step: driver.getActiveStep()?.data.id
  }))

// The tour is paused at its step, so that the help menu resumes it there.
const turnOffTours = () => {
  setToursOff(true)
  pauseTour()
}

// Below the footer, on every step: the user may give up at any point.
const addTurnOffButton = (popover, tour) => {
  if (tour.isNewAccount.value && !readToursOff()) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'kitsu-tour-off'
    button.textContent = i18n.global.t('tours.turn_off')
    button.addEventListener('click', turnOffTours)
    popover.wrapper.appendChild(button)
  }
}

// A step shown by the action of the step before it, such as a modal, is
// gone with that action: the tour resumes from the action.
const getStartIndex = (steps, stepId) => {
  let index = Math.max(
    steps.findIndex(step => step.id === stepId),
    0
  )
  while (index > 0 && steps[index].waitForElement) index -= 1
  return index
}

const runTour = async tour => {
  pauseTour()
  const state = readStates()[tour.id]
  const createDriver = await loadDriver()
  // The page may be gone, or another tour started, during the import.
  if (!tours.value.includes(tour) || running.value || tour.isPhone.value) {
    return
  }

  const { t } = i18n.global
  const steps = tour.steps().filter(Boolean)
  const watchers = new Set()
  const driver = createDriver({
    allowedElements: POPUPS_SELECTOR,
    animate: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
      .matches,
    duration: 300,
    overlayOpacity: 0.5,
    stagePadding: 6,
    stageRadius: 8,
    steps: steps.map(step => toDriveStep(step, () => driver, watchers)),
    skipMissingElement: true,
    showProgress: steps.length > 1,
    progressText: t('tours.progress', {
      current: '{{current}}',
      total: '{{total}}'
    }),
    nextBtnText: t('main.next'),
    prevBtnText: t('main.previous'),
    doneBtnText: t('tours.done'),
    closeBtnLabel: t('tours.close'),
    popoverClass: 'kitsu-tour',
    onPopoverRender: popover => {
      popover.wrapper.classList.toggle('dark', isDarkTheme())
      addTurnOffButton(popover, tour)
    },
    onDestroyStarted: (element, step, { reason }) => {
      if (reason === 'escape' && !isLastEscapeFree) return
      if (reason === 'done') closeTour(() => ({ status: 'done' }))
      else pauseTour()
    }
  })
  running.value = { tour, driver, watchers }
  isLastEscapeFree = true
  window.addEventListener('keydown', onKeyDown, true)
  driver.drive(
    state?.status === 'paused' ? getStartIndex(steps, state.step) : 0
  )
}

// Composables
// --------------------------------------------------------------------------

/**
 * Registers the onboarding tour of the page while the calling component
 * lives. It starts by itself the first time the page is ready, in the first
 * week of the account, and from the help menu of the topbar after that. Tours
 * are off on phones, and stop starting by themselves once the user turns them
 * off.
 *
 * Each step is { id, element, title, description, instruction, advanceOn,
 * advanceWhen, isInteractive, waitForElement, side, align }:
 * - id: saved when the tour is closed, to resume it there.
 * - element: CSS selector of the element to show, matched on screen only.
 *   Without it, the popover stands in the middle of the page. A step whose
 *   element is missing is skipped.
 * - instruction: the action the step waits for. Next stays disabled until
 *   the action is done: a DOM event on the element (advanceOn: 'click') or a
 *   reactive condition turning true (advanceWhen: () => !isModalOpen.value).
 * - isInteractive: the user may use the element of a step without an
 *   instruction, which is only shown by default.
 * - waitForElement: how long, in ms, to wait for an element that the
 *   previous step makes appear. Such a step resumes from the previous one.
 *
 * @param {Object} options
 * @param {string} options.id - id of the tour in the local storage
 * @param {Function} options.steps - returns the steps, called when the tour
 *   starts: role conditions and translations are those of that moment
 * @param {boolean|import('vue').Ref<boolean>} [options.isReady] - whether
 *   the page shows what the steps point to
 */
export const useTour = ({ id, steps, isReady = true }) => {
  const { isPhone } = usePhoneLayout()
  const store = useStore()
  const isNewAccount = computed(() => {
    const createdAt = store.getters.user?.created_at
    return (
      Boolean(createdAt) &&
      moment().diff(parseDate(createdAt), 'days') < NEW_ACCOUNT_DAYS
    )
  })
  const tour = { id, steps, isNewAccount, isPhone }
  tours.value = [...tours.value, tour]

  watch(
    () =>
      toValue(isReady) &&
      isNewAccount.value &&
      !isPhone.value &&
      !readToursOff(),
    canStart => {
      if (canStart && getStatus(id) === 'new' && !running.value) {
        runTour(tour)
      }
    },
    { immediate: true }
  )

  watch(isPhone, () => {
    if (isPhone.value && running.value?.tour === tour) pauseTour()
  })

  onScopeDispose(() => {
    if (running.value?.tour === tour) pauseTour()
    tours.value = tours.value.filter(item => item !== tour)
  })
}

/**
 * The tour of the page on screen, for the help menu of the topbar.
 */
export const useCurrentTour = () => {
  const currentTour = computed(() => {
    const tour = tours.value[tours.value.length - 1]
    return tour && !tour.isPhone.value ? tour : null
  })

  const tourId = computed(() => currentTour.value?.id ?? null)

  const status = computed(() => {
    stateVersion.value // eslint-disable-line no-unused-expressions
    return tourId.value ? getStatus(tourId.value) : null
  })

  const isRunning = computed(
    () => Boolean(running.value) && running.value.tour === currentTour.value
  )

  // A paused tour resumes at its step, any other starts over.
  const startTour = () => {
    if (currentTour.value) runTour(currentTour.value)
  }

  // An older account has nothing to turn back on.
  const areToursOff = computed(
    () => Boolean(currentTour.value?.isNewAccount.value) && readToursOff()
  )

  // The tour of the page starts if it was never seen.
  const turnOnTours = () => setToursOff(false)

  return { areToursOff, isRunning, startTour, status, tourId, turnOnTours }
}
