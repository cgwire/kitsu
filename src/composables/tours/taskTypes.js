import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

const findShotTab = () =>
  document
    .querySelector('[data-tour="task-type-entities"] a[href*="entity=shots"]')
    ?.closest('li')

/**
 * Steps of the task type tour: what the page is for, then open the shot
 * tab, add a task type to it and find where to edit or delete one.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {import('vue').Ref<string>} options.entityTab - the open entity tab
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the task
 *   type form is open
 */
export const buildTaskTypesTourSteps = ({ t, entityTab, isFormOpen }) => [
  {
    id: 'intro',
    title: t('tours.task_types.intro.title'),
    description: t('tours.task_types.intro.text')
  },
  toValue(entityTab) !== 'shots' && {
    id: 'shots',
    element: findShotTab,
    advanceWhen: () => toValue(entityTab) === 'shots',
    title: t('tours.task_types.shots.title'),
    description: t('tours.task_types.shots.text'),
    instruction: t('tours.task_types.shots.instruction', {
      tab: t('shots.title')
    })
  },
  {
    id: 'new',
    element: '[data-tour="task-type-header"] .new-button',
    advanceOn: 'click',
    title: t('tours.task_types.new.title'),
    description: t('tours.task_types.new.text'),
    instruction: t('tours.click', { button: t('task_types.new_task_type') }),
    align: 'end'
  },
  {
    id: 'form',
    element: openModalContent('[data-tour="task-type-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.task_types.form.title'),
    description: t('tours.task_types.form.text'),
    instruction: t('tours.click', { button: t('task_types.create') }),
    side: 'right',
    align: 'center'
  },
  {
    id: 'actions',
    element: findRowActions('[data-tour="task-type-list"]'),
    title: t('tours.task_types.actions.title'),
    description: t('tours.task_types.actions.text'),
    side: 'left',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the task type list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the list is
 *   loaded
 * @param {import('vue').Ref<string>} options.entityTab - the open entity tab
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the task
 *   type form is open
 */
export const useTaskTypesTour = ({ isReady, entityTab, isFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'task-types',
    isReady,
    steps: () => buildTaskTypesTourSteps({ t, entityTab, isFormOpen })
  })
}
