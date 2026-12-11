import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

/**
 * Steps of the shot list tour: what the page is for, then create sequences
 * and shots and find where to edit or delete them.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.isManager - whether the user can create shots
 * @param {boolean} options.isAllEpisodes - whether the list shows all the
 *   episodes, where no shot can be created
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the shot
 *   creation window is open
 */
export const buildShotsTourSteps = ({
  t,
  isManager,
  isAllEpisodes,
  isFormOpen
}) => {
  const canCreate = isManager && !isAllEpisodes
  return [
    {
      id: 'intro',
      title: t('tours.shots.intro.title'),
      description: t('tours.shots.intro.text')
    },
    canCreate && {
      id: 'new',
      element: '[data-tour="new-shots"]',
      advanceOn: 'click',
      title: t('tours.shots.new.title'),
      description: t('tours.shots.new.text'),
      instruction: t('tours.click', { button: t('shots.new_shots') }),
      align: 'end'
    },
    canCreate && {
      id: 'form',
      element: openModalContent('[data-tour="shot-form"]'),
      waitForElement: 3000,
      advanceWhen: () => !toValue(isFormOpen),
      title: t('tours.shots.form.title'),
      description: t('tours.shots.form.text'),
      instruction: t('tours.shots.form.instruction', {
        button: t('main.close')
      })
    },
    isManager && {
      id: 'actions',
      element: findRowActions('[data-tour="shot-list"]'),
      title: t('tours.shots.actions.title'),
      description: t('tours.shots.actions.text'),
      side: 'left',
      align: 'center'
    },
    buildBackStep(t)
  ]
}

/**
 * Onboarding tour of the shot list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the list is
 *   loaded
 * @param {import('vue').Ref<boolean>} options.isManager - whether the user
 *   can create shots
 * @param {import('vue').Ref<boolean>} options.isAllEpisodes - whether the
 *   list shows all the episodes
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the shot
 *   creation window is open
 */
export const useShotsTour = ({
  isReady,
  isManager,
  isAllEpisodes,
  isFormOpen
}) => {
  const { t } = useI18n()
  useTour({
    id: 'shots',
    isReady,
    steps: () =>
      buildShotsTourSteps({
        t,
        isManager: toValue(isManager),
        isAllEpisodes: toValue(isAllEpisodes),
        isFormOpen
      })
  })
}
