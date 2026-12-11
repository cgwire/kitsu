import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep } from '@/composables/tours/steps'

// The wizard is another page: the click on its button ends the tour, on its
// last step.
const buildNewStep = (t, button) => ({
  id: 'new',
  element: '[data-tour="new-production"]',
  advanceOn: 'click',
  title: t('tours.productions.new.title'),
  description: t('tours.productions.new.text'),
  instruction: t('tours.click', { button }),
  align: 'end'
})

/**
 * Steps of the production list tour: what the page is for, then open the
 * production wizard.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 */
export const buildProductionsTourSteps = ({ t }) => [
  {
    id: 'intro',
    title: t('tours.productions.intro.title'),
    description: t('tours.productions.intro.text')
  },
  buildNewStep(t, t('productions.new_production'))
]

/**
 * Steps of the My Productions tour, the home page: what the page is for,
 * then open the production wizard. The others cannot create a production:
 * their tour ends on the help menu.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.isAdmin - whether the user can create productions
 */
export const buildOpenProductionsTourSteps = ({ t, isAdmin }) => [
  {
    id: 'intro',
    title: t('tours.open_productions.intro.title'),
    description: t('tours.open_productions.intro.text')
  },
  isAdmin ? buildNewStep(t, t('productions.home.create_new')) : buildBackStep(t)
]

/**
 * Onboarding tour of the production list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the list is
 *   loaded
 */
export const useProductionsTour = ({ isReady }) => {
  const { t } = useI18n()
  useTour({
    id: 'productions',
    isReady,
    steps: () => buildProductionsTourSteps({ t })
  })
}

/**
 * Onboarding tour of the My Productions page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isAdmin - whether the user can
 *   create productions
 */
export const useOpenProductionsTour = ({ isAdmin }) => {
  const { t } = useI18n()
  useTour({
    id: 'open-productions',
    steps: () => buildOpenProductionsTourSteps({ t, isAdmin: toValue(isAdmin) })
  })
}
