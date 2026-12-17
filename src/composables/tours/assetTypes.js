import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

/**
 * Steps of the asset type tour: what the page is for, then add a type and
 * find where to edit or delete one.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   asset type form is open
 */
export const buildAssetTypesTourSteps = ({ t, isFormOpen }) => [
  {
    id: 'intro',
    title: t('tours.asset_types.intro.title'),
    description: t('tours.asset_types.intro.text')
  },
  {
    id: 'new',
    element: '[data-tour="asset-type-header"] .new-button',
    advanceOn: 'click',
    title: t('tours.asset_types.new.title'),
    description: t('tours.asset_types.new.text'),
    instruction: t('tours.click', {
      button: t('asset_types.new_asset_type')
    }),
    align: 'end'
  },
  {
    id: 'form',
    element: openModalContent('[data-tour="asset-type-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.asset_types.form.title'),
    description: t('tours.asset_types.form.text'),
    instruction: t('tours.click', { button: t('asset_types.create') }),
    side: 'right',
    align: 'center'
  },
  {
    id: 'actions',
    element: findRowActions('[data-tour="asset-type-list"]'),
    title: t('tours.asset_types.actions.title'),
    description: t('tours.asset_types.actions.text'),
    side: 'left',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the asset type list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   asset type form is open
 */
export const useAssetTypesTour = ({ isFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'asset-types',
    steps: () => buildAssetTypesTourSteps({ t, isFormOpen })
  })
}
