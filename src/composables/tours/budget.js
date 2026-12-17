import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

/**
 * Steps of the budget tour: what the page is for, then create a budget and
 * its first entry, and find where to edit or delete them.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.hasBudget - whether the production has a budget
 * @param {import('vue').Ref<boolean>} options.isBudgetFormOpen - whether the
 *   budget form is open
 * @param {import('vue').Ref<boolean>} options.isEntryFormOpen - whether the
 *   budget entry form is open
 */
export const buildBudgetTourSteps = ({
  t,
  hasBudget,
  isBudgetFormOpen,
  isEntryFormOpen
}) => [
  {
    id: 'intro',
    title: t('tours.budget.intro.title'),
    description: t('tours.budget.intro.text')
  },
  !hasBudget && {
    id: 'new',
    element: '[data-tour="new-budget"]',
    advanceOn: 'click',
    title: t('tours.budget.new.title'),
    description: t('tours.budget.new.text'),
    instruction: t('tours.click', { button: t('budget.create_budget') })
  },
  !hasBudget && {
    id: 'form',
    element: openModalContent('[data-tour="budget-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isBudgetFormOpen),
    title: t('tours.budget.form.title'),
    description: t('tours.budget.form.text'),
    instruction: t('tours.click', { button: t('budget.create_budget') }),
    side: 'right',
    align: 'center'
  },
  // The new budget shows its entry button once its entries are loaded.
  {
    id: 'entry',
    element: '[data-tour="new-budget-entry"]',
    advanceOn: 'click',
    waitForElement: hasBudget ? undefined : 3000,
    title: t('tours.budget.entry.title'),
    description: t('tours.budget.entry.text'),
    instruction: t('tours.click', { button: t('budget.add_entry') })
  },
  {
    id: 'entry-form',
    element: openModalContent('[data-tour="budget-entry-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isEntryFormOpen),
    title: t('tours.budget.entry_form.title'),
    description: t('tours.budget.entry_form.text'),
    instruction: t('tours.click', { button: t('budget.add_entry') }),
    side: 'right',
    align: 'center'
  },
  {
    id: 'actions',
    element: findRowActions('[data-tour="budget-list"]'),
    title: t('tours.budget.actions.title'),
    description: t('tours.budget.actions.text'),
    side: 'left',
    align: 'center'
  },
  {
    id: 'budget-actions',
    element: '[data-tour="budget-actions"]',
    title: t('tours.budget.budget_actions.title'),
    description: t('tours.budget.budget_actions.text')
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the budget page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the budgets
 *   are loaded
 * @param {import('vue').Ref<boolean>} options.hasBudget - whether the
 *   production has a budget
 * @param {import('vue').Ref<boolean>} options.isBudgetFormOpen - whether the
 *   budget form is open
 * @param {import('vue').Ref<boolean>} options.isEntryFormOpen - whether the
 *   budget entry form is open
 */
export const useBudgetTour = ({
  isReady,
  hasBudget,
  isBudgetFormOpen,
  isEntryFormOpen
}) => {
  const { t } = useI18n()
  useTour({
    id: 'budget',
    isReady,
    steps: () =>
      buildBudgetTourSteps({
        t,
        hasBudget: toValue(hasBudget),
        isBudgetFormOpen,
        isEntryFormOpen
      })
  })
}
