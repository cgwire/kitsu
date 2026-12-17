import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

// The first status of the list: a cell without a task has no tag.
const findTaskCell = () =>
  document
    .querySelector('[data-tour="asset-list"] .validation-cell .tag')
    ?.closest('td')

/**
 * Steps of the asset list tour: what the page is for, then create an asset,
 * open one of its tasks and find where to edit or delete it.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.isManager - whether the user can create assets
 * @param {boolean} options.hasTasks - whether the list shows a task
 * @param {import('vue').Ref<boolean>} options.isNewModalOpen - whether the
 *   asset creation form is open
 */
export const buildAssetsTourSteps = ({
  t,
  isManager,
  hasTasks,
  isNewModalOpen
}) => {
  // The asset created by the tour comes with its tasks. Without one, the
  // task steps have no cell to point to and the tour skips them.
  const canOpenTask = isManager || hasTasks
  return [
    {
      id: 'intro',
      title: t('tours.assets.intro.title'),
      description: t('tours.assets.intro.text')
    },
    isManager && {
      id: 'new',
      element: '[data-tour="new-asset"]',
      advanceOn: 'click',
      title: t('tours.assets.new.title'),
      description: t('tours.assets.new.text'),
      instruction: t('tours.click', { button: t('assets.new_assets') }),
      align: 'end'
    },
    isManager && {
      id: 'form',
      element: openModalContent('[data-tour="asset-form"]'),
      waitForElement: 3000,
      advanceWhen: () => !toValue(isNewModalOpen),
      title: t('tours.assets.form.title'),
      description: t('tours.assets.form.text'),
      instruction: t('tours.click', { button: t('assets.create') }),
      side: 'right',
      align: 'center'
    },
    canOpenTask && {
      id: 'status',
      element: findTaskCell,
      advanceOn: 'click',
      title: t('tours.assets.status.title'),
      description: t('tours.assets.status.text'),
      instruction: t('tours.assets.status.instruction')
    },
    canOpenTask && {
      id: 'panel',
      element: '.panel-layout .side-column',
      isInteractive: true,
      waitForElement: 3000,
      title: t('tours.assets.panel.title'),
      description: t('tours.assets.panel.text'),
      side: 'left',
      align: 'center'
    },
    // A shared asset has no row actions: the first row with some is shown.
    isManager && {
      id: 'actions',
      element: findRowActions('[data-tour="asset-list"]'),
      title: t('tours.assets.actions.title'),
      description: t('tours.assets.actions.text'),
      side: 'left',
      align: 'center'
    },
    buildBackStep(t)
  ]
}

/**
 * Onboarding tour of the asset list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the list is
 *   loaded
 * @param {import('vue').Ref<boolean>} options.isManager - whether the user
 *   can create assets
 * @param {import('vue').Ref<boolean>} options.isNewModalOpen - whether the
 *   asset creation form is open
 */
export const useAssetsTour = ({ isReady, isManager, isNewModalOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'assets',
    isReady,
    steps: () =>
      buildAssetsTourSteps({
        t,
        isManager: toValue(isManager),
        hasTasks: Boolean(findTaskCell()),
        isNewModalOpen
      })
  })
}
