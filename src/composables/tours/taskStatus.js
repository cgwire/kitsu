import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

/**
 * Steps of the task status tour: what the page is for, then add a status
 * and find where to edit or delete one.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   status form is open
 */
export const buildTaskStatusTourSteps = ({ t, isFormOpen }) => [
  {
    id: 'intro',
    title: t('tours.task_status.intro.title'),
    description: t('tours.task_status.intro.text')
  },
  {
    id: 'new',
    element: '[data-tour="task-status-header"] .new-button',
    advanceOn: 'click',
    title: t('tours.task_status.new.title'),
    description: t('tours.task_status.new.text'),
    instruction: t('tours.click', {
      button: t('task_status.new_task_status')
    }),
    align: 'end'
  },
  {
    id: 'form',
    element: openModalContent('[data-tour="task-status-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.task_status.form.title'),
    description: t('tours.task_status.form.text'),
    instruction: t('tours.click', { button: t('task_status.create') }),
    side: 'right',
    align: 'center'
  },
  {
    id: 'actions',
    element: findRowActions('[data-tour="task-status-list"]'),
    title: t('tours.task_status.actions.title'),
    description: t('tours.task_status.actions.text'),
    side: 'left',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the task status list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   status form is open
 */
export const useTaskStatusTour = ({ isFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'task-status',
    steps: () => buildTaskStatusTourSteps({ t, isFormOpen })
  })
}
