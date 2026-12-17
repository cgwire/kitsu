import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep } from '@/composables/tours/steps'

/**
 * Steps of the breakdown tour: what the page is for, then select a shot and
 * cast assets in it.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.isManager - whether the user can change the
 *   casting
 * @param {import('vue').Ref<Set>} options.selection - ids of the selected
 *   shots
 */
export const buildBreakdownTourSteps = ({ t, isManager, selection }) => [
  {
    id: 'intro',
    title: t('tours.breakdown.intro.title'),
    description: t('tours.breakdown.intro.text')
  },
  isManager && {
    id: 'shot',
    element: '[data-tour="breakdown-list"] .shot',
    advanceWhen: () => toValue(selection).size > 0,
    title: t('tours.breakdown.shot.title'),
    description: t('tours.breakdown.shot.text'),
    instruction: t('tours.breakdown.shot.instruction')
  },
  isManager && {
    id: 'assets',
    element: '[data-tour="breakdown-assets"]',
    isInteractive: true,
    title: t('tours.breakdown.assets.title'),
    description: t('tours.breakdown.assets.text'),
    side: 'left',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the breakdown page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the casting
 *   is loaded
 * @param {import('vue').Ref<boolean>} options.isManager - whether the user
 *   can change the casting
 * @param {import('vue').Ref<Set>} options.selection - ids of the selected
 *   shots
 */
export const useBreakdownTour = ({ isReady, isManager, selection }) => {
  const { t } = useI18n()
  useTour({
    id: 'breakdown',
    isReady,
    steps: () =>
      buildBreakdownTourSteps({
        t,
        isManager: toValue(isManager),
        selection
      })
  })
}
