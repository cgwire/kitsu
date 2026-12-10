import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep, findRowActions } from '@/composables/tours/steps'

/**
 * Steps of the production team tour: what the page is for, then add a
 * member and find where to remove one.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.isManager - whether the user can change the team
 * @param {boolean} options.canAdd - whether someone of the studio is out of
 *   the team
 * @param {import('vue').Ref<number>} options.teamSize - number of members
 */
export const buildTeamTourSteps = ({ t, isManager, canAdd, teamSize }) => {
  const initialSize = toValue(teamSize)
  return [
    {
      id: 'intro',
      title: t('tours.team.intro.title'),
      description: t('tours.team.intro.text')
    },
    isManager &&
      canAdd && {
        id: 'add',
        element: '[data-tour="team-add"]',
        advanceWhen: () => toValue(teamSize) > initialSize,
        title: t('tours.team.add.title'),
        description: t('tours.team.add.text'),
        instruction: t('tours.team.add.instruction', {
          button: t('main.add')
        })
      },
    isManager && {
      id: 'actions',
      element: findRowActions('[data-tour="team-list"]'),
      title: t('tours.team.actions.title'),
      description: t('tours.team.actions.text'),
      side: 'left',
      align: 'center'
    },
    buildBackStep(t)
  ]
}

/**
 * Onboarding tour of the production team page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isManager - whether the user
 *   can change the team
 * @param {import('vue').Ref<boolean>} options.canAdd - whether someone of
 *   the studio is out of the team
 * @param {import('vue').Ref<number>} options.teamSize - number of members
 */
export const useTeamTour = ({ isManager, canAdd, teamSize }) => {
  const { t } = useI18n()
  useTour({
    id: 'team',
    steps: () =>
      buildTeamTourSteps({
        t,
        isManager: toValue(isManager),
        canAdd: toValue(canAdd),
        teamSize
      })
  })
}
