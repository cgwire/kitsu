vi.unmock('@/composables/tour')

import moment from 'moment'
import { createApp, effectScope, nextTick, ref } from 'vue'
import { createStore } from 'vuex'

import {
  TOURS_KEY,
  TOURS_OFF_KEY,
  useCurrentTour,
  useTour
} from '@/composables/tour'
import localPreferences from '@/lib/preferences'

const popoverTitle = () =>
  document.querySelector('.driver-popover-title')?.textContent
const waitForTitle = title => vi.waitFor(() => expect(popoverTitle()).toBe(title))
const waitForNoTour = () =>
  vi.waitFor(() => expect(document.querySelector('.driver-popover')).toBeNull())
const clickPopoverButton = name =>
  document.querySelector(`.driver-popover-${name}-btn`).click()
const turnOffButton = () => document.querySelector('.kitsu-tour-off')
const readStates = () => localPreferences.getObjectPreference(TOURS_KEY) || {}

const buildSteps = ({ isFormOpen = ref(false) } = {}) => [
  { id: 'intro', title: 'Intro', description: 'The page' },
  {
    id: 'action',
    element: '#action',
    title: 'Action',
    instruction: 'Click the button.',
    advanceOn: 'click'
  },
  {
    id: 'form',
    element: '#form',
    title: 'Form',
    instruction: 'Close the form.',
    waitForElement: 1000,
    advanceWhen: () => !isFormOpen.value
  },
  { id: 'end', element: '#end', title: 'End' }
]

describe('composables/tour', () => {
  const scopes = []
  let user

  // as Zou writes it: in UTC, without its zone
  const daysAgo = days =>
    moment.utc().subtract(days, 'days').format('YYYY-MM-DDTHH:mm:ss')

  const registerTour = ({ id = 'assets', isReady = true, steps } = {}) => {
    const scope = effectScope()
    const app = createApp({}).use(createStore({ getters: { user: () => user } }))
    app.runWithContext(() =>
      scope.run(() =>
        useTour({ id, isReady, steps: steps ?? (() => buildSteps()) })
      )
    )
    scopes.push(scope)
    return scope
  }

  beforeEach(() => {
    user = { id: 'user-1', created_at: daysAgo(1) }
    document.body.innerHTML = `
      <div class="theme">
        <button id="action">Act</button>
        <div id="end">End</div>
      </div>
    `
  })

  afterEach(async () => {
    scopes.splice(0).forEach(scope => scope.stop())
    await waitForNoTour()
    localStorage.clear()
    delete window.matchMedia
    document.body.innerHTML = ''
  })

  describe('auto start', () => {
    test('starts a tour never seen once the page is ready', async () => {
      const isReady = ref(false)
      registerTour({ isReady })
      await nextTick()
      expect(document.querySelector('.driver-popover')).toBeNull()

      isReady.value = true
      await waitForTitle('Intro')
    })

    test('does not start a tour the user closed or finished', async () => {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'paused', step: 'action' },
        shots: { status: 'done' }
      })
      registerTour({ id: 'assets' })
      registerTour({ id: 'shots' })
      await nextTick()
      await Promise.resolve()
      expect(document.querySelector('.driver-popover')).toBeNull()
    })

    test.each([
      ['older than a week', () => ({ id: 'user-1', created_at: daysAgo(8) })],
      ['of an unknown age', () => ({ id: 'user-1' })]
    ])('waits for the help menu on an account %s', async (_, getUser) => {
      user = getUser()
      registerTour()
      await nextTick()
      await Promise.resolve()
      expect(document.querySelector('.driver-popover')).toBeNull()

      useCurrentTour().startTour()
      await waitForTitle('Intro')
      // nothing to turn off
      expect(turnOffButton()).toBeNull()
    })

    test('stays off on a phone', async () => {
      window.matchMedia = vi.fn(query => ({
        matches: query === '(max-width: 768px)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      }))
      registerTour()
      await nextTick()
      await Promise.resolve()
      expect(document.querySelector('.driver-popover')).toBeNull()
      expect(useCurrentTour().tourId.value).toBeNull()
    })
  })

  describe('steps', () => {
    test('keeps Next disabled on an action step until the action', async () => {
      registerTour()
      await waitForTitle('Intro')
      clickPopoverButton('next')
      await waitForTitle('Action')
      expect(
        document.querySelector('.driver-popover-next-btn').ariaDisabled
      ).toBe('true')

      const isFormOpen = ref(false)
      // the form the button opens
      document.querySelector('#action').addEventListener('click', () => {
        document.body.insertAdjacentHTML('beforeend', '<div id="form"></div>')
        isFormOpen.value = true
      })
      document.querySelector('#action').click()
      await waitForTitle('Form')
    })

    // driver.js takes the clicks from the rest of the page, where the lists
    // of some comboboxes and the date pickers open.
    test('leaves the popups of a form usable', async () => {
      registerTour()
      await waitForTitle('Intro')
      document.body.insertAdjacentHTML(
        'beforeend',
        `<div id="theme-popups"><div class="question-text"></div></div>
         <div class="select-input"></div>
         <div class="dp--menu-wrapper"></div>`
      )
      await vi.waitFor(() =>
        expect(
          document.querySelectorAll(
            `.question-text.driver-allowed-element,
             .select-input.driver-allowed-element,
             .dp--menu-wrapper.driver-allowed-element`
          )
        ).toHaveLength(3)
      )
    })

    // What opens from it, such as a form, would show under the overlay.
    test('blocks the element of a step that only shows it', async () => {
      const end = document.querySelector('#end')
      registerTour({
        steps: () => [
          { id: 'shown', element: '#end', title: 'Shown' },
          {
            id: 'used',
            element: '#end',
            title: 'Used',
            isInteractive: true
          }
        ]
      })
      await waitForTitle('Shown')
      expect(end.classList).toContain('driver-no-interaction')
      clickPopoverButton('next')
      await waitForTitle('Used')
      expect(end.classList).not.toContain('driver-no-interaction')
    })

    test('moves on when the condition of the step turns true', async () => {
      const isFormOpen = ref(true)
      document.body.insertAdjacentHTML('beforeend', '<div id="form"></div>')
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'paused', step: 'action' }
      })
      registerTour({ steps: () => buildSteps({ isFormOpen }) })
      useCurrentTour().startTour()
      await waitForTitle('Action')
      document.querySelector('#action').click()
      await waitForTitle('Form')

      isFormOpen.value = false
      await waitForTitle('End')
    })
  })

  describe('state', () => {
    test('saves the step a closed tour stopped at', async () => {
      registerTour()
      await waitForTitle('Intro')
      clickPopoverButton('next')
      await waitForTitle('Action')

      clickPopoverButton('close')
      await waitForNoTour()
      expect(readStates().assets).toEqual({ status: 'paused', step: 'action' })
      expect(useCurrentTour().status.value).toBe('paused')
    })

    test('keeps the tour when Escape closes a modal', async () => {
      registerTour()
      await waitForTitle('Intro')
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div class="modal is-active"><div class="modal-content"></div></div>'
      )
      const escape = { key: 'Escape', code: 'Escape', bubbles: true }
      window.dispatchEvent(new KeyboardEvent('keydown', escape))
      window.dispatchEvent(new KeyboardEvent('keyup', escape))
      await nextTick()
      expect(popoverTitle()).toBe('Intro')
    })

    test('pauses the tour when its page goes away', async () => {
      const scope = registerTour()
      await waitForTitle('Intro')
      scope.stop()
      await waitForNoTour()
      expect(readStates().assets).toEqual({ status: 'paused', step: 'intro' })
    })

    test('marks the tour done after its last step', async () => {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'paused', step: 'end' }
      })
      registerTour()
      useCurrentTour().startTour()
      await waitForTitle('End')
      clickPopoverButton('next')
      await waitForNoTour()
      expect(readStates().assets).toEqual({ status: 'done' })
      expect(useCurrentTour().status.value).toBe('done')
    })
  })

  describe('turning the tours off', () => {
    test('offers to turn the tours off on each step', async () => {
      registerTour()
      await waitForTitle('Intro')
      expect(turnOffButton().textContent).toBe("Don't show tours again")
      clickPopoverButton('next')
      await waitForTitle('Action')
      expect(turnOffButton()).not.toBeNull()
    })

    test('closes the tour at its step and starts no other', async () => {
      registerTour()
      await waitForTitle('Intro')
      turnOffButton().click()
      await waitForNoTour()
      expect(readStates().assets).toEqual({ status: 'paused', step: 'intro' })
      expect(localPreferences.getBoolPreference(TOURS_OFF_KEY)).toBe(true)
      expect(useCurrentTour().areToursOff.value).toBe(true)

      registerTour({ id: 'shots' })
      await nextTick()
      await Promise.resolve()
      expect(document.querySelector('.driver-popover')).toBeNull()
    })

    test('still takes a tour asked for, without the button', async () => {
      localPreferences.setBoolPreference(TOURS_OFF_KEY, true)
      registerTour()
      await nextTick()
      expect(document.querySelector('.driver-popover')).toBeNull()

      useCurrentTour().startTour()
      await waitForTitle('Intro')
      expect(turnOffButton()).toBeNull()
    })

    test('offers to turn them back on to a new account only', () => {
      localPreferences.setBoolPreference(TOURS_OFF_KEY, true)
      registerTour()
      expect(useCurrentTour().areToursOff.value).toBe(true)

      user = { id: 'user-1', created_at: daysAgo(8) }
      registerTour({ id: 'shots' })
      expect(useCurrentTour().areToursOff.value).toBe(false)
    })

    test('starts the new tour of the page once turned back on', async () => {
      localPreferences.setBoolPreference(TOURS_OFF_KEY, true)
      registerTour()
      await nextTick()
      expect(document.querySelector('.driver-popover')).toBeNull()

      const { areToursOff, turnOnTours } = useCurrentTour()
      turnOnTours()
      expect(areToursOff.value).toBe(false)
      await waitForTitle('Intro')
    })
  })

  describe('useCurrentTour', () => {
    test('gives the tour of the page on screen', () => {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'done' }
      })
      const { status, tourId } = useCurrentTour()
      expect(tourId.value).toBeNull()

      registerTour({ id: 'assets', isReady: false })
      expect(tourId.value).toBe('assets')
      expect(status.value).toBe('done')

      registerTour({ id: 'shots', isReady: false })
      expect(tourId.value).toBe('shots')
      expect(status.value).toBe('new')
    })

    test('resumes a closed tour at its step', async () => {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'paused', step: 'end' }
      })
      registerTour()
      useCurrentTour().startTour()
      await waitForTitle('End')
      expect(useCurrentTour().isRunning.value).toBe(true)
    })

    test('resumes a step shown by an action from that action', async () => {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'paused', step: 'form' }
      })
      registerTour()
      useCurrentTour().startTour()
      await waitForTitle('Action')
    })

    test('restarts a finished tour from its first step', async () => {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status: 'done' }
      })
      registerTour()
      useCurrentTour().startTour()
      await waitForTitle('Intro')
    })
  })
})
