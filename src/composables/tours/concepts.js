import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep, openModalContent } from '@/composables/tours/steps'

/**
 * Steps of the concept tour: what the page is for, then upload concepts and
 * open one, whose panel comments on it or links it to assets.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   upload form is open
 */
export const buildConceptsTourSteps = ({ t, isFormOpen }) => [
  {
    id: 'intro',
    title: t('tours.concepts.intro.title'),
    description: t('tours.concepts.intro.text')
  },
  {
    id: 'new',
    element: '[data-tour="new-concepts"]',
    advanceOn: 'click',
    title: t('tours.concepts.new.title'),
    description: t('tours.concepts.new.text'),
    instruction: t('tours.click', { button: t('concepts.add_new_concept') }),
    align: 'end'
  },
  {
    id: 'form',
    element: openModalContent('[data-tour="concept-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.concepts.form.title'),
    description: t('tours.concepts.form.text'),
    instruction: t('tours.click', { button: t('concepts.add_confirm') }),
    side: 'right',
    align: 'center'
  },
  {
    id: 'select',
    element: '[data-tour="concept-list"] .item',
    advanceOn: 'click',
    waitForElement: 3000,
    title: t('tours.concepts.select.title'),
    description: t('tours.concepts.select.text'),
    instruction: t('tours.concepts.select.instruction')
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the concept page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the
 *   concepts are loaded
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   upload form is open
 */
export const useConceptsTour = ({ isReady, isFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'concepts',
    isReady,
    steps: () => buildConceptsTourSteps({ t, isFormOpen })
  })
}
