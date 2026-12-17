import { toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTour } from '@/composables/tour'
import { buildBackStep, openModalContent } from '@/composables/tours/steps'

/**
 * Steps of the profile tour: what the page is for, then set an avatar and
 * find where to change the password.
 *
 * @param {Object} options
 * @param {Function} options.t - t of vue-i18n
 * @param {boolean} options.hasAvatar - whether the user has an avatar
 * @param {boolean} options.canChangePassword - whether the password is
 *   changed in Kitsu, and not in the LDAP directory
 * @param {import('vue').Ref<boolean>} options.isAvatarFormOpen - whether the
 *   avatar form is open
 */
export const buildProfileTourSteps = ({
  t,
  hasAvatar,
  canChangePassword,
  isAvatarFormOpen
}) => [
  {
    id: 'intro',
    title: t('tours.profile.intro.title'),
    description: t('tours.profile.intro.text')
  },
  !hasAvatar && {
    id: 'avatar',
    element: '[data-tour="change-avatar"]',
    advanceOn: 'click',
    title: t('tours.profile.avatar.title'),
    description: t('tours.profile.avatar.text'),
    instruction: t('tours.click', { button: t('profile.change_avatar') })
  },
  !hasAvatar && {
    id: 'avatar-form',
    element: openModalContent('[data-tour="avatar-form"]'),
    waitForElement: 3000,
    advanceWhen: () => !toValue(isAvatarFormOpen),
    title: t('tours.profile.avatar_form.title'),
    description: t('tours.profile.avatar_form.text'),
    instruction: t('tours.click', { button: t('main.save_picture') }),
    side: 'right',
    align: 'center'
  },
  canChangePassword && {
    id: 'password',
    element: '[data-tour="password"]',
    isInteractive: true,
    title: t('tours.profile.password.title'),
    description: t('tours.profile.password.text'),
    side: 'left',
    align: 'center'
  },
  buildBackStep(t)
]

/**
 * Onboarding tour of the profile page.
 *
 * @param {Object} options
 * @param {import('vue').Ref<Object>} options.user - the current user
 * @param {import('vue').Ref<boolean>} options.isAvatarFormOpen - whether the
 *   avatar form is open
 */
export const useProfileTour = ({ user, isAvatarFormOpen }) => {
  const { t } = useI18n()
  useTour({
    id: 'profile',
    steps: () =>
      buildProfileTourSteps({
        t,
        hasAvatar: Boolean(toValue(user).has_avatar),
        canChangePassword: !toValue(user).is_generated_from_ldap,
        isAvatarFormOpen
      })
  })
}
