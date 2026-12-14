// @vitest-environment node

import { vi } from 'vitest'

import {
  getOnboardingSteps,
  loadOnboardingProgress,
  ONBOARDING_STEPS,
  saveOnboardingProgress
} from '@/lib/onboarding'

const user = { id: 'user-1', role: 'admin', has_avatar: false }

const makeStore = ({ getters = {}, results = {} } = {}) => ({
  getters: { activePeople: [], openProductions: [], ...getters },
  dispatch: vi.fn(action => Promise.resolve(results[action]))
})

const isDone = (stepId, store = makeStore(), checkedUser = user) =>
  ONBOARDING_STEPS[stepId].isDone({ store, user: checkedUser })

describe('lib/onboarding', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  describe('steps', () => {
    const getStepIds = role => getOnboardingSteps(role).map(({ id }) => id)

    // Only an admin can invite a person and create a production, and only a
    // manager or an admin can create a shot.
    test.each([
      [
        'admin',
        ['profile', 'team_member', 'production', 'shot', 'task_assignment']
      ],
      ['manager', ['profile', 'shot', 'task_assignment']],
      ['supervisor', ['profile', 'task_assignment']]
    ])('gives a %s the steps they can do', (role, stepIds) => {
      expect(getStepIds(role)).toEqual(stepIds)
    })

    test.each(['user', 'client', 'vendor'])('gives a %s no step', role => {
      expect(getStepIds(role)).toEqual([])
    })

    test('gives an unknown role no step', () => {
      expect(getStepIds(undefined)).toEqual([])
      expect(getStepIds('director')).toEqual([])
    })

    test('labels each step and points it to a page of the documentation', () => {
      Object.values(ONBOARDING_STEPS).forEach(step => {
        expect(step.labelKey).toBe(`onboarding.steps.${step.id}`)
        expect(step.docPath).toMatch(/^guides\/.+\/$/)
      })
    })
  })

  describe('pages', () => {
    const production = { id: 'production-1', production_type: 'short' }
    const getRoute = (stepId, getters = {}) =>
      ONBOARDING_STEPS[stepId].getRoute({
        store: makeStore({ getters }),
        user
      })

    test('opens the page where each step is done', () => {
      expect(getRoute('profile')).toEqual({ name: 'profile' })
      expect(getRoute('team_member')).toEqual({ name: 'people' })
      expect(getRoute('production')).toEqual({ name: 'new-production' })
    })

    test('opens the shots of the current production', () => {
      const getters = {
        currentProduction: production,
        openProductions: [{ id: 'production-2', production_type: 'short' }]
      }
      const shotsRoute = {
        name: 'shots',
        params: { production_id: 'production-1' },
        query: { search: '' }
      }
      expect(getRoute('shot', getters)).toEqual(shotsRoute)
      expect(getRoute('task_assignment', getters)).toEqual(shotsRoute)
    })

    test('opens the shots of the first open production, out of one', () => {
      expect(getRoute('shot', { openProductions: [production] })).toEqual({
        name: 'shots',
        params: { production_id: 'production-1' },
        query: { search: '' }
      })
    })

    test('opens the shots of all the episodes of a TV show', () => {
      const tvShow = { id: 'tvshow-1', production_type: 'tvshow' }
      expect(getRoute('shot', { currentProduction: tvShow })).toEqual({
        name: 'episode-shots',
        params: { production_id: 'tvshow-1', episode_id: 'all' },
        query: { search: '' }
      })
    })

    test('opens the list of the productions while there is none', () => {
      expect(getRoute('shot')).toEqual({ name: 'open-productions' })
      expect(getRoute('task_assignment')).toEqual({ name: 'open-productions' })
    })
  })

  describe('checks', () => {
    test('sees the profile set up once it has a picture', async () => {
      expect(await isDone('profile')).toBe(false)
      expect(
        await isDone('profile', makeStore(), { ...user, has_avatar: true })
      ).toBe(true)
    })

    test('sees a team member in another active person who is no bot', async () => {
      const alone = makeStore({
        getters: {
          activePeople: [
            { id: 'user-1' },
            { id: 'bot-1', is_bot: true }
          ]
        }
      })
      const withMember = makeStore({
        getters: { activePeople: [{ id: 'user-1' }, { id: 'person-2' }] }
      })

      expect(await isDone('team_member', alone)).toBe(false)
      expect(await isDone('team_member', withMember)).toBe(true)
    })

    test('sees a production among the open ones', async () => {
      const withProduction = makeStore({
        getters: { openProductions: [{ id: 'production-1' }] }
      })

      expect(await isDone('production')).toBe(false)
      expect(await isDone('production', withProduction)).toBe(true)
    })

    test('asks the API for the number of shots', async () => {
      const store = makeStore({ results: { countShots: 3 } })

      expect(await isDone('shot')).toBe(false)
      expect(await isDone('shot', store)).toBe(true)
      expect(store.dispatch).toHaveBeenCalledWith('countShots')
    })

    test('asks the API for a task the user assigned', async () => {
      const store = makeStore({ results: { hasTaskAssignedBy: true } })

      expect(await isDone('task_assignment')).toBe(false)
      expect(await isDone('task_assignment', store)).toBe(true)
      expect(store.dispatch).toHaveBeenCalledWith('hasTaskAssignedBy', 'user-1')
    })
  })

  describe('progress', () => {
    test('has none for a user never checked', () => {
      expect(loadOnboardingProgress('user-1')).toBeNull()
    })

    test('keeps the progress of each user apart', () => {
      saveOnboardingProgress('user-1', {
        doneStepIds: ['profile'],
        checkedStepIds: ['shot'],
        isDismissed: true
      })

      expect(loadOnboardingProgress('user-1')).toEqual({
        doneStepIds: ['profile'],
        checkedStepIds: ['shot'],
        isDismissed: true
      })
      expect(loadOnboardingProgress('user-2')).toBeNull()
    })

    test('repairs a progress damaged in the storage', () => {
      localStorage.setItem(
        'onboarding:user-1',
        JSON.stringify({
          doneStepIds: 'profile',
          checkedStepIds: 'shot',
          isDismissed: 'yes'
        })
      )

      expect(loadOnboardingProgress('user-1')).toEqual({
        doneStepIds: [],
        checkedStepIds: [],
        isDismissed: false
      })
    })

    test('reads a progress saved before a step could be checked by hand', () => {
      localStorage.setItem(
        'onboarding:user-1',
        JSON.stringify({ doneStepIds: ['profile'], isDismissed: true })
      )

      expect(loadOnboardingProgress('user-1')).toEqual({
        doneStepIds: ['profile'],
        checkedStepIds: [],
        isDismissed: true
      })
    })
  })
})
