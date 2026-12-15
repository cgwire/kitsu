import { getProductionPath } from '@/lib/path'
import localPreferences from '@/lib/preferences'

/**
 * The steps of the onboarding checklist. Each one names its label, the page
 * of the user documentation that explains it, the page of the app where it
 * is done (getRoute({ store, user }) returns a route location), and how to
 * tell it is done: isDone({ store, user }) returns a boolean, or a promise of
 * one when the check asks the API.
 *
 * To add a step, define it here and list it in the steps of the roles that
 * get it (STEPS_BY_ROLE), then add its label to the locales.
 */
// Shots are made, and their tasks assigned, in the shot list of a
// production: the current one, else the first open one.
const getShotsRoute = ({ store }) => {
  const production =
    store.getters.currentProduction || store.getters.openProductions[0]
  return production
    ? getProductionPath(production, 'shots')
    : { name: 'open-productions' }
}

export const ONBOARDING_STEPS = {
  profile: {
    id: 'profile',
    labelKey: 'onboarding.steps.profile',
    docPath: 'guides/team-management/profile-settings/',
    getRoute: () => ({ name: 'profile' }),
    isDone: ({ user }) => Boolean(user.has_avatar)
  },
  team_member: {
    id: 'team_member',
    labelKey: 'onboarding.steps.team_member',
    docPath: 'guides/team-management/managing-teams/',
    getRoute: () => ({ name: 'people' }),
    isDone: ({ store, user }) =>
      store.getters.activePeople.some(
        person => !person.is_bot && person.id !== user.id
      )
  },
  production: {
    id: 'production',
    labelKey: 'onboarding.steps.production',
    docPath: 'guides/production-structure/manage-productions/',
    getRoute: () => ({ name: 'new-production' }),
    isDone: ({ store }) => store.getters.openProductions.length > 0
  },
  shot: {
    id: 'shot',
    labelKey: 'onboarding.steps.shot',
    docPath: 'guides/production-structure/manage-shots/',
    getRoute: getShotsRoute,
    isDone: ({ store }) =>
      store.dispatch('countShots').then(nbShots => nbShots > 0)
  },
  task_assignment: {
    id: 'task_assignment',
    labelKey: 'onboarding.steps.task_assignment',
    docPath: 'guides/production/assign-tasks/',
    getRoute: getShotsRoute,
    isDone: ({ store, user }) =>
      store.dispatch('hasTaskAssignedBy', user.id).then(Boolean)
  }
}

// The steps each role can do. Only an admin invites a person and creates a
// production, and only a manager or an admin creates a shot. A role left
// out, such as an artist, a client, or a vendor, gets no checklist.
const STEPS_BY_ROLE = {
  admin: [
    ONBOARDING_STEPS.profile,
    ONBOARDING_STEPS.team_member,
    ONBOARDING_STEPS.production,
    ONBOARDING_STEPS.shot,
    ONBOARDING_STEPS.task_assignment
  ],
  manager: [
    ONBOARDING_STEPS.profile,
    ONBOARDING_STEPS.shot,
    ONBOARDING_STEPS.task_assignment
  ],
  supervisor: [ONBOARDING_STEPS.profile, ONBOARDING_STEPS.task_assignment]
}

export const getOnboardingSteps = role => STEPS_BY_ROLE[role] || []

export const getOnboardingStorageKey = userId => `onboarding:${userId}`

/**
 * The progress stored in this browser for a user, null when the checklist
 * was never checked for them.
 *
 * @param {string} userId
 * @returns {{ doneStepIds: string[], checkedStepIds: string[],
 *   isDismissed: boolean } | null}
 */
export const loadOnboardingProgress = userId => {
  const progress = localPreferences.getObjectPreference(
    getOnboardingStorageKey(userId)
  )
  if (!progress) return null
  return {
    doneStepIds: Array.isArray(progress.doneStepIds)
      ? progress.doneStepIds
      : [],
    checkedStepIds: Array.isArray(progress.checkedStepIds)
      ? progress.checkedStepIds
      : [],
    isDismissed: progress.isDismissed === true
  }
}

export const saveOnboardingProgress = (
  userId,
  { doneStepIds, checkedStepIds = [], isDismissed }
) =>
  localPreferences.setObjectPreference(getOnboardingStorageKey(userId), {
    doneStepIds,
    checkedStepIds,
    isDismissed
  })
