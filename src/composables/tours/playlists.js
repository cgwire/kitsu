import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep, openModalContent } from '@/composables/tours/steps'

/**
 * Steps of the playlist tour: what the page is for, then create a playlist,
 * see how to fill it and find where to edit or delete it.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.canCreate - whether the user can create playlists
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   playlist form is open
 */
export const buildPlaylistsTourSteps = ({ t, canCreate, isFormOpen }) => [
  {
    id: 'intro',
    title: t('tours.playlists.intro.title'),
    description: t('tours.playlists.intro.text')
  },
  canCreate && {
    id: 'new',
    element: '[data-tour="new-playlist"]',
    advanceOn: 'click',
    title: t('tours.playlists.new.title'),
    description: t('tours.playlists.new.text'),
    instruction: t('tours.click', { button: t('playlists.new_playlist') })
  },
  canCreate && {
    id: 'form',
    element: openModalContent('[data-tour="playlist-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isFormOpen),
    title: t('tours.playlists.form.title'),
    description: t('tours.playlists.form.text'),
    instruction: t('tours.click', { button: t('playlists.create_title') }),
    side: 'right',
    align: 'center'
  },
  // An empty playlist opens its addition panel.
  canCreate && {
    id: 'add',
    element: '[data-tour="playlist-addition"]',
    isInteractive: true,
    waitForElement: 3000,
    title: t('tours.playlists.add.title'),
    description: t('tours.playlists.add.text')
  },
  canCreate && {
    id: 'actions',
    element: '[data-tour="playlist-actions"]',
    title: t('tours.playlists.actions.title'),
    description: t('tours.playlists.actions.text'),
    align: 'end'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the playlist page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<boolean>} options.isReady - whether the
 *   playlists are loaded
 * @param {import('vue').Ref<boolean>} options.canCreate - whether the user
 *   can create playlists
 * @param {import('vue').Ref<boolean>} options.isFormOpen - whether the
 *   playlist form is open
 */
export const usePlaylistsTour = ({ isReady, canCreate, isFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'playlists',
    isReady,
    steps: () =>
      buildPlaylistsTourSteps({
        t,
        canCreate: toValue(canCreate),
        isFormOpen
      })
  })
}
