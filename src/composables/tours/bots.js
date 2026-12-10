import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import {
  buildBackStep,
  findRowActions,
  openModalContent
} from '@/composables/tours/steps'

/**
 * Steps of the bot tour: what the page is for, then create a bot and its
 * token, and find where to edit or delete it.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.isAdmin - whether the user can create bots
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the bot
 *   form is open
 * @param {import('vue').Ref<boolean>} options.isTokenOpen - whether the
 *   token window is open
 */
export const buildBotsTourSteps = ({ t, isAdmin, isFormOpen, isTokenOpen }) => [
  {
    id: 'intro',
    title: t('tours.bots.intro.title'),
    description: t('tours.bots.intro.text')
  },
  isAdmin && {
    id: 'new',
    element: '[data-tour="new-bot"]',
    advanceOn: 'click',
    title: t('tours.bots.new.title'),
    description: t('tours.bots.new.text'),
    instruction: t('tours.click', { button: t('bots.new_bot') })
  },
  isAdmin && {
    id: 'form',
    element: openModalContent('[data-tour="bot-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.bots.form.title'),
    description: t('tours.bots.form.text'),
    instruction: t('tours.click', { button: t('bots.create') }),
    side: 'right',
    align: 'center'
  },
  // The new bot opens the token window.
  isAdmin && {
    id: 'token',
    element: openModalContent('[data-tour="bot-token"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isTokenOpen),
    title: t('tours.bots.token.title'),
    description: t('tours.bots.token.text'),
    instruction: t('tours.bots.token.instruction'),
    side: 'right',
    align: 'center'
  },
  isAdmin && {
    id: 'actions',
    element: findRowActions('[data-tour="bot-list"]'),
    title: t('tours.bots.actions.title'),
    description: t('tours.bots.actions.text'),
    side: 'left',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the bot list.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the list is
 *   loaded
 * @param {import('vue').Ref<boolean>} options.isAdmin - whether the user can
 *   create bots
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the bot
 *   form is open
 * @param {import('vue').Ref<boolean>} options.isTokenOpen - whether the
 *   token window is open
 */
export const useBotsTour = ({ isReady, isAdmin, isFormOpen, isTokenOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'bots',
    isReady,
    steps: () =>
      buildBotsTourSteps({
        t,
        isAdmin: toValue(isAdmin),
        isFormOpen,
        isTokenOpen
      })
  })
}
