import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep } from '@/composables/tours/steps'

/**
 * The pages whose tour only says what the page is for, then points to the
 * help menu. Their copy lives under tours.<id>.intro, with underscores.
 */
export const INTRO_TOURS = [
  'all-tasks',
  'asset',
  'asset-library',
  'brief',
  'edit',
  'entity-chats',
  'entity-search',
  'episode',
  'episode-stats',
  'logs',
  'main-schedule',
  'my-checks',
  'new-production',
  'news-feed',
  'notifications',
  'person',
  'production-asset-types',
  'production-schedule',
  'production-settings',
  'project-template-settings',
  'quota',
  'salary-scale',
  'sequence',
  'sequence-stats',
  'settings',
  'shot',
  'task',
  'task-type',
  'team-schedule',
  'timesheets',
  'todos'
]

/**
 * Steps of an intro tour: what the page is for, then the help menu.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {string} options.id - id of the tour, one of INTRO_TOURS
 */
export const buildIntroTourSteps = ({ t, id }) => {
  const key = `tours.${id.replaceAll('-', '_')}.intro`
  return [
    {
      id: 'intro',
      title: t(`${key}.title`),
      description: t(`${key}.text`)
    },
    buildBackStep(t)
  ]
}

/**
 * Onboarding tour of a page of INTRO_TOURS.
 *
 * @param {string} id - id of the tour, one of INTRO_TOURS
 */
export const useIntroTour = id => {
  const { t } = useI18n()
  useTour({ id, steps: () => buildIntroTourSteps({ t, id }) })
}
