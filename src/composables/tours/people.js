import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep, openModalContent } from '@/composables/tours/steps'

/**
 * Steps of the people tour: what the page is for, then add a person to
 * their departments and invite them.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   person form is open
 */
export const buildPeopleTourSteps = ({ t, isFormOpen }) => [
  {
    id: 'intro',
    title: t('tours.people.intro.title'),
    description: t('tours.people.intro.text')
  },
  {
    id: 'new',
    element: '[data-tour="new-person"]',
    advanceOn: 'click',
    title: t('tours.people.new.title'),
    description: t('tours.people.new.text'),
    instruction: t('tours.click', { button: t('people.new_person') }),
    align: 'end'
  },
  {
    id: 'form',
    element: openModalContent('[data-tour="person-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.people.form.title'),
    description: t('tours.people.form.text'),
    instruction: t('tours.click', { button: t('people.create_invite') }),
    side: 'right',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the people list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the list is
 *   loaded
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   person form is open
 */
export const usePeopleTour = ({ isReady, isFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'people',
    isReady,
    steps: () => buildPeopleTourSteps({ t, isFormOpen })
  })
}
