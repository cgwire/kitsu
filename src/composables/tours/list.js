import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

/**
 * The list pages whose tour creates a first entry with a form, then shows
 * the row actions. By tour id: the keys of the button opening the form and
 * of the button validating it, the new button of a page without a list
 * header, and the actions of a list of cards.
 */
export const LIST_TOURS = {
  backgrounds: {
    newLabel: 'backgrounds.new_background',
    createLabel: 'backgrounds.new_background'
  },
  'custom-actions': {
    newLabel: 'custom_actions.new_custom_action',
    createLabel: 'custom_actions.create'
  },
  departments: {
    newLabel: 'departments.new_departments',
    createLabel: 'departments.create'
  },
  edits: {
    newLabel: 'edits.new_edits',
    createLabel: 'edits.create',
    newElement: '[data-tour="new-edits"]'
  },
  episodes: {
    newLabel: 'episodes.new_episodes',
    createLabel: 'episodes.create',
    newElement: '[data-tour="new-episodes"]'
  },
  'hardware-items': {
    newLabel: 'hardware_items.new_hardware_item',
    createLabel: 'hardware_items.create'
  },
  'project-templates': {
    newLabel: 'project_templates.new_project_template',
    createLabel: 'project_templates.create',
    actionsElement: '[data-tour="project-templates-list"] .template-actions'
  },
  sequences: {
    newLabel: 'sequences.new_sequences',
    createLabel: 'sequences.create',
    newElement: '[data-tour="new-sequences"]'
  },
  'software-licenses': {
    newLabel: 'software_licenses.new_software_license',
    createLabel: 'software_licenses.create'
  },
  'status-automations': {
    newLabel: 'status_automations.new_status_automation',
    createLabel: 'status_automations.create'
  },
  studios: {
    newLabel: 'studios.new_studios',
    createLabel: 'studios.create'
  }
}

/**
 * Steps of a list tour: what the page is for, then create a first entry and
 * find where to edit or delete it. The page marks its list header (or its
 * new button), its form and its list with data-tour="<id>-header",
 * "<id>-form" and "<id>-list". The copy lives under tours.<id>, with
 * underscores.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {string} options.id - id of the tour, a key of LIST_TOURS
 * @param {boolean} options.canCreate - whether the user can create entries
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the form
 *   is open
 */
export const buildListTourSteps = ({ t, id, canCreate, isFormOpen }) => {
  const { newLabel, createLabel, newElement, actionsElement } = LIST_TOURS[id]
  const key = `tours.${id.replaceAll('-', '_')}`
  return [
    {
      id: 'intro',
      title: t(`${key}.intro.title`),
      description: t(`${key}.intro.text`)
    },
    canCreate && {
      id: 'new',
      element: newElement ?? `[data-tour="${id}-header"] .new-button`,
      advanceOn: 'click',
      title: t(`${key}.new.title`),
      description: t(`${key}.new.text`),
      instruction: t('tours.click', { button: t(newLabel) }),
      align: 'end'
    },
    canCreate && {
      id: 'form',
      element: openModalContent(`[data-tour="${id}-form"]`),
      waitForElement: 3000,
      advanceWhen: () => !toValue(isFormOpen),
      title: t(`${key}.form.title`),
      description: t(`${key}.form.text`),
      instruction: t('tours.click', { button: t(createLabel) }),
      side: 'right',
      align: 'center'
    },
    canCreate && {
      id: 'actions',
      element: actionsElement ?? findRowActions(`[data-tour="${id}-list"]`),
      title: t(`${key}.actions.title`),
      description: t(`${key}.actions.text`),
      side: 'left',
      align: 'center'
    },
    buildBackStep(t)
  ]
}

/**
 * Onboarding tour of a list page of LIST_TOURS.
 *
 * @param {Object} options
 * @param {string} options.id - id of the tour, a key of LIST_TOURS
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the form
 *   is open
 * @param {boolean|import('vue').Ref<boolean>} [options.isReady] - whether
 *   the list is loaded
 * @param {boolean|import('vue').Ref<boolean>} [options.canCreate] - whether
 *   the user can create entries
 */
export const useListTour = ({
  id,
  isFormOpen,
  isReady = true,
  canCreate = true
}) => {
  const { t } = useI18n()
  useTour({
    id,
    isReady,
    steps: () =>
      buildListTourSteps({
        t,
        id,
        canCreate: toValue(canCreate),
        isFormOpen
      })
  })
}
