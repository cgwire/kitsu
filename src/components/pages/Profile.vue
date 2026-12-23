<template>
  <panel-layout class="profile" :max-width="748">
    <template #list>
      <div class="profile-content">
        <header class="profile-header">
          <people-avatar :is-lazy="false" :person="user" :size="120" />
          <h1 class="profile-name">{{ user.full_name }}</h1>
          <p class="profile-role" v-if="user.role">
            {{ $t(`people.role.${user.role}`) }}
          </p>
          <div class="profile-avatar-actions">
            <button
              class="link-button"
              data-tour="change-avatar"
              @click="showAvatarModal"
            >
              {{ $t('profile.change_avatar') }}
            </button>
            <span class="dot">·</span>
            <button class="link-button muted" @click="removeAvatar">
              {{ $t('profile.clear_avatar') }}
            </button>
          </div>
        </header>

        <card
          :title="$t('profile.info_title')"
          :error="infoError"
          :save-label="$t('profile.save.button')"
          :loading="loading.info"
          @save="saveInfo"
        >
          <div class="grid-two">
            <text-field
              :label="$t('people.fields.first_name')"
              :disabled="user.is_generated_from_ldap"
              v-model="form.first_name"
            />
            <text-field
              :label="$t('people.fields.last_name')"
              :disabled="user.is_generated_from_ldap"
              v-model="form.last_name"
            />
            <text-field
              :label="$t('people.fields.email')"
              :disabled="user.is_generated_from_ldap"
              v-model="form.email"
            />
            <text-field
              :label="$t('people.fields.phone')"
              v-model="form.phone"
            />
            <text-field
              autocomplete="current-password"
              :label="$t('people.fields.old_password')"
              type="password"
              v-model="currentPassword"
              v-if="isEmailChanged"
            />
          </div>
          <template v-if="emailNeedTwoFA">
            <two-factor-authentication
              :preferred-two-fa="user.preferred_two_factor_authentication"
              :two-fas-enabled="twoFAsEnabled"
              :is-loading="loading.info"
              :email="user.email"
              :text-validate-button="$t('profile.save.button')"
              :is-wrong-otp="isWrongOTP"
              :is-profile="true"
              @validate="saveInfo"
              @changed-two-fa="isWrongOTP = false"
            />
            <div class="two-fa-actions">
              <button
                class="button cancel-button"
                type="button"
                :disabled="loading.info"
                @click="closeEmailTwoFA"
              >
                {{ $t('main.cancel') }}
              </button>
            </div>
          </template>
          <div class="grid-two">
            <combobox
              :label="$t('profile.timezone')"
              :options="timezoneOptions"
              v-model="form.timezone"
            />
            <combobox
              :label="$t('profile.language')"
              :options="languages"
              v-model="form.locale"
              @update:model-value="localeChanged"
            />
            <combobox
              :label="$t('people.fields.country')"
              :options="countryOptions"
              v-model="form.country"
              v-if="user.role !== 'client' && !user.is_guest"
            />
            <combobox
              :label="$t('profile.date_format')"
              :options="dateFormatOptions"
              v-model="form.display_date_format"
            />
            <combobox
              :label="$t('profile.first_day_of_week')"
              :options="firstDayOfWeekOptions"
              v-model="form.first_day_of_week"
            />
          </div>
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('profile.use_12_hour_clock')"
              v-model="form.use_12_hour_clock"
            />
          </div>
        </card>

        <card
          :title="$t('profile.notifications_title')"
          :error="errors.notifications ? $t('profile.save.error') : ''"
          :save-label="$t('profile.save.button')"
          :loading="loading.notifications"
          @save="saveNotifications"
        >
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('profile.notifications_enabled')"
              v-model="form.notifications_enabled"
            />
          </div>

          <div class="channel">
            <checkbox
              :toggle="true"
              :label="$t('profile.notifications_slack_enabled')"
              v-model="form.notifications_slack_enabled"
            />
            <text-field
              :label="$t('profile.notifications_slack_user')"
              v-model="form.notifications_slack_userid"
              v-if="form.notifications_slack_enabled"
            />
          </div>

          <div class="channel">
            <checkbox
              :toggle="true"
              :label="$t('profile.notifications_mattermost_enabled')"
              v-model="form.notifications_mattermost_enabled"
            />
            <text-field
              :label="$t('profile.notifications_mattermost_user')"
              v-model="form.notifications_mattermost_userid"
              v-if="form.notifications_mattermost_enabled"
            />
          </div>

          <div class="channel">
            <checkbox
              :toggle="true"
              :label="$t('profile.notifications_discord_enabled')"
              v-model="form.notifications_discord_enabled"
            />
            <text-field
              :label="$t('profile.notifications_discord_user')"
              v-model="form.notifications_discord_userid"
              v-if="form.notifications_discord_enabled"
            />
          </div>
        </card>

        <card
          data-tour="password"
          :title="$t('profile.password_title')"
          :error="
            !changePassword.isValid
              ? $t('profile.change_password.unvalid')
              : changePassword.isError
                ? $t('profile.change_password.error')
                : ''
          "
          :success="
            changePassword.isSuccess
              ? $t('profile.change_password.success')
              : ''
          "
          :save-label="$t('profile.change_password.button')"
          :loading="changePassword.isLoading"
          :disabled="user.is_generated_from_ldap"
          @save="passwordChangeRequested"
        >
          <input
            type="email"
            autocomplete="username"
            :value="user.email"
            hidden
          />
          <text-field
            autocomplete="current-password"
            :label="$t('people.fields.old_password')"
            :disabled="user.is_generated_from_ldap"
            type="password"
            v-model="passwordForm.oldPassword"
          />
          <text-field
            autocomplete="new-password"
            :label="$t('people.fields.password')"
            :disabled="user.is_generated_from_ldap"
            type="password"
            v-model="passwordForm.password"
          />
          <text-field
            autocomplete="new-password"
            :label="$t('people.fields.password_2')"
            :disabled="user.is_generated_from_ldap"
            type="password"
            v-model="passwordForm.password2"
          />
        </card>

        <card :title="$t('profile.two_factor_authentication.title')">
          <two-factor-authentication-setup />
        </card>
      </div>
    </template>

    <change-avatar-modal
      data-tour="avatar-form"
      :active="changeAvatar.isModalShown"
      :is-loading="changeAvatar.isLoading"
      :is-error="changeAvatar.isLoadingError"
      :title="$t('profile.avatar.title')"
      @fileselected="selectFile"
      @confirm="uploadAvatarFile"
      @cancel="hideAvatarModal"
    />
  </panel-layout>
</template>

<script setup>
import moment from 'moment-timezone'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { useProfileTour } from '@/composables/tours/profile'
import { getCountryOptions } from '@/lib/countries'
import lang, { languages, localeCode } from '@/lib/lang'
import { getEmailRefusal } from '@/lib/people'
import stringHelpers from '@/lib/string'
import { DATE_DISPLAY_FORMATS } from '@/lib/time'
import { getFirstDayOfWeek } from '@/lib/week'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ChangeAvatarModal from '@/components/modals/ChangeAvatarModal.vue'
import Card from '@/components/widgets/Card.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import TextField from '@/components/widgets/TextField.vue'
import TwoFactorAuthentication from '@/components/widgets/TwoFactorAuthentication.vue'
import TwoFactorAuthenticationSetup from '@/components/widgets/TwoFactorAuthenticationSetup.vue'

const { t } = useI18n()
const store = useStore()

// State

const form = ref({
  first_name: '',
  last_name: '',
  notifications_enabled: false,
  notifications_slack_enabled: false,
  notifications_slack_userid: '',
  notifications_mattermost_enabled: false,
  notifications_mattermost_userid: '',
  notifications_discord_enabled: false,
  notifications_discord_userid: '',
  email: '',
  phone: '',
  country: null,
  timezone: 'Europe/Paris',
  locale: 'en_US',
  use_12_hour_clock: false,
  display_date_format: 'YYYY-MM-DD',
  first_day_of_week: null
})

const passwordForm = ref({
  oldPassword: '',
  password: '',
  password2: ''
})

const changeAvatar = reactive({
  isModalShown: false,
  isLoading: false,
  isLoadingError: false
})

const loading = reactive({ info: false, notifications: false })
const errors = reactive({ info: false, notifications: false })

// Zou asks for the current password to change one's own email, and for a
// 2FA code when the account has a method enabled.
const currentPassword = ref('')
const emailNeedTwoFA = ref(false)
const isWrongOTP = ref(false)
// Picked when the save fails: it tells why the request sent was refused.
const infoErrorKey = ref('profile.save.error')

// Computed

const user = computed(() => store.getters.user)
const changePassword = computed(() => store.getters.changePassword)

const isEmailChanged = computed(() => form.value.email !== user.value.email)

const twoFAsEnabled = computed(() => {
  const enabled = ['fido', 'totp', 'email_otp'].filter(
    method => user.value[`${method}_enabled`]
  )
  return enabled.length ? [...enabled, 'recovery_code'] : []
})

const infoError = computed(() => (errors.info ? t(infoErrorKey.value) : ''))

const timezoneOptions = computed(() =>
  moment.tz
    .names()
    .filter(tz => tz.indexOf('/') > 0 && tz.indexOf('Etc') < 0)
    .map(tz => ({ label: tz, value: tz }))
)

const countryOptions = computed(() => getCountryOptions(localeCode.value))

const dateFormatOptions = DATE_DISPLAY_FORMATS.map(format => ({
  label: `${format} (${moment().format(format)})`,
  value: format
}))

// The automatic option names the day the country or the language picked in
// the form gives. The day names follow localeCode, which lib/lang switches
// along with moment: to a language tried in the list, and back when it fails
// to load.
const firstDayOfWeekOptions = computed(() => {
  const dayNames = moment.localeData(localeCode.value).weekdays()
  const automaticDay = getFirstDayOfWeek({
    country: form.value.country,
    locale: form.value.locale
  })
  return [
    {
      label: t('profile.first_day_of_week_automatic', {
        day: dayNames[automaticDay]
      }),
      value: null
    },
    ...[1, 0, 6].map(day => ({
      label: stringHelpers.capitalize(dayNames[day]),
      value: day
    }))
  ]
})

// Functions

// The form holds a null toggle as false and a missing date format as the
// default one: a user value compares with a field once put the same way.
const formValue = (key, value) => {
  if (typeof form.value[key] === 'boolean') return Boolean(value)
  if (key === 'display_date_format') return value || 'YYYY-MM-DD'
  return value
}

// A text field typed then cleared holds '' where the user has null.
const isSameValue = (a, b) => (a ?? '') === (b ?? '')

const userFormValues = () =>
  Object.fromEntries(
    Object.keys(form.value)
      .filter(key => user.value && key in user.value)
      .map(key => [key, formValue(key, user.value[key])])
  )

// After a failed save, a field still equal to the user's value at the start
// of the save takes the value the user has now, changed elsewhere during the
// request.
const followUser = before => {
  Object.entries(userFormValues()).forEach(([key, value]) => {
    if (isSameValue(form.value[key], before[key])) form.value[key] = value
  })
}

// Its own fields only: a save sends the form and puts it back in the user,
// and a copy of the user taken earlier would bring back an older 2FA or role.
const syncFormFromUser = () => {
  Object.keys(form.value).forEach(key => {
    if (key in user.value) form.value[key] = user.value[key]
  })
  form.value.use_12_hour_clock = Boolean(user.value.use_12_hour_clock)
  form.value.display_date_format =
    user.value.display_date_format || 'YYYY-MM-DD'
  form.value.first_day_of_week = user.value.first_day_of_week ?? null
  form.value.notifications_enabled = Boolean(user.value.notifications_enabled)
  form.value.notifications_slack_enabled = Boolean(
    user.value.notifications_slack_enabled
  )
  form.value.notifications_mattermost_enabled = Boolean(
    user.value.notifications_mattermost_enabled
  )
  form.value.notifications_discord_enabled = Boolean(
    user.value.notifications_discord_enabled
  )
}

// Zou names the cause of a refused email in English only, in its message.
const getEmailErrorKey = body => {
  const message = body?.message ?? ''
  if (body?.data?.too_many_failed_login_attemps) {
    return 'login.too_many_failed_login_attemps'
  }
  const refusal = getEmailRefusal(message)
  if (refusal === 'server') {
    return 'profile.save.error'
  }
  if (refusal === 'domain') {
    return 'people.email_domain_error'
  }
  if (refusal === 'taken') {
    return 'people.email_exist_error'
  }
  if (refusal === 'format') {
    return 'playlists.share_modal.invite_invalid_email'
  }
  return 'profile.save.error_email'
}

const saveSection = async (section, twoFactorPayload) => {
  // The email is saved with its own card only: the form is shared, and the
  // other card has no password to send with it.
  const changesEmail = section === 'info' && isEmailChanged.value
  if (changesEmail && twoFAsEnabled.value.length && !twoFactorPayload) {
    // A new try: the refusal of the last one no longer applies.
    errors.info = false
    emailNeedTwoFA.value = true
    return
  }
  loading[section] = true
  errors[section] = false
  isWrongOTP.value = false
  const before = userFormValues()
  // The form stays open during the request: only what was sent counts.
  const sent = changesEmail
    ? { ...form.value }
    : { ...form.value, email: user.value.email }
  try {
    await store.dispatch('saveProfile', {
      form: sent,
      currentPassword: changesEmail ? currentPassword.value : undefined,
      twoFactorPayload
    })
    // Not applied: a save leaves the screen as it is, a language tried during
    // the request included.
    lang.rememberLocale(sent.locale)
    if (changesEmail) {
      currentPassword.value = ''
      emailNeedTwoFA.value = false
    }
  } catch (err) {
    followUser(before)
    // The password was right when zou gets to the code: only the code is
    // asked again.
    isWrongOTP.value = Boolean(err.body?.data?.wrong_OTP)
    errors[section] = !isWrongOTP.value
    if (section === 'info') {
      infoErrorKey.value = changesEmail
        ? getEmailErrorKey(err.body)
        : 'profile.save.error'
    }
  }
  loading[section] = false
}

const saveInfo = twoFactorPayload => saveSection('info', twoFactorPayload)
const saveNotifications = () => saveSection('notifications')

const closeEmailTwoFA = () => {
  emailNeedTwoFA.value = false
  isWrongOTP.value = false
}

const localeChanged = value => {
  form.value.locale = value
  lang.applyLocale(value)
}

const passwordChangeRequested = async () => {
  await store.dispatch('checkNewPasswordValidityAndSave', {
    form: passwordForm.value
  })
  if (changePassword.value.isSuccess) {
    passwordForm.value = { oldPassword: '', password: '', password2: '' }
  }
}

const selectFile = formData => {
  store.commit('CHANGE_AVATAR_FILE', formData)
}

const uploadAvatarFile = formData => {
  changeAvatar.isLoading = true
  changeAvatar.isLoadingError = false
  store
    .dispatch('uploadAvatar', formData)
    .catch(err => {
      console.error(err)
      changeAvatar.isLoadingError = true
    })
    .finally(() => {
      changeAvatar.isLoading = false
      hideAvatarModal()
    })
}

const hideAvatarModal = () => {
  changeAvatar.isModalShown = false
}

const showAvatarModal = () => {
  changeAvatar.isModalShown = true
}

const removeAvatar = () => {
  store.dispatch('clearAvatar')
}

// Watchers

// Filled before the first render: an empty form reads as an edited email.
watch(user, syncFormFromUser, { immediate: true })

// A reload of the user changes it in place: a field follows into the form
// unless it is being edited, else a reloaded email reads as one typed.
// During a save the form waits: a success puts what was sent in the user,
// and a failure takes the changes made meanwhile (followUser).
watch(
  () => Object.keys(form.value).map(key => user.value?.[key]),
  (values, previous) => {
    if (loading.info || loading.notifications) return
    Object.keys(form.value).forEach((key, index) => {
      const isEdited = !isSameValue(
        form.value[key],
        formValue(key, previous[index])
      )
      // A field the user lacks would read as unedited and take undefined.
      if (user.value && key in user.value && !isEdited) {
        form.value[key] = formValue(key, values[index])
      }
    })
  }
)

// The saved email needs no 2FA code, once Zou answered the one in flight.
watch(
  () => !isEmailChanged.value && !loading.info,
  isSavedEmail => {
    if (isSavedEmail) closeEmailTwoFA()
  }
)

// Head

useHead({ title: computed(() => `${t('profile.title')} - Kitsu`) })
useHelpPage('guides/team-management/profile-settings/')
useProfileTour({
  user,
  isAvatarFormOpen: computed(() => changeAvatar.isModalShown)
})
</script>

<style lang="scss" scoped>
// the panel keeps its height: the header and the cards scroll in it
.profile-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-5);
  min-height: 0;
  overflow-y: auto;
  padding: 0 var(--space-5) var(--space-5);
}

.profile-header {
  align-items: center;
  display: flex;
  flex-direction: column;
  padding: var(--space-5) 0 var(--space-2);
  text-align: center;
}

.profile-name {
  color: var(--text);
  font-size: var(--font-size-xl);
  font-weight: 600;
  margin: var(--space-4) 0 var(--space-1);
}

.profile-role {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  letter-spacing: 1px;
  margin: 0;
  text-transform: uppercase;
}

.profile-avatar-actions {
  align-items: center;
  display: flex;
  gap: var(--space-1);
  margin-top: var(--space-3);
}

.dot {
  color: var(--text-alt);
}

.link-button {
  background: none;
  border: none;
  color: $green;
  cursor: pointer;
  font-size: var(--font-size-sm);
  padding: 0;

  &:hover {
    text-decoration: underline;
  }

  &.muted {
    color: var(--text-alt);
  }
}

// Same look as the Cancel button of the 2FA settings.
.two-fa-actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: var(--space-5);

  .cancel-button {
    background: transparent;
    border-color: var(--border);
    border-radius: var(--radius-md);
    color: var(--text);

    &:hover:not([disabled]) {
      background: var(--background-hover);
    }
  }
}

// Combobox wraps its <select> in a Bulma .select span that is
// inline-block by default; force it block so the dropdown stretches to
// the same width as the TextField inputs above it.
.profile-content {
  :deep(.select) {
    display: block;
  }
  :deep(.combobox.select-input) {
    width: 100%;
  }
}

.grid-two {
  display: grid;
  gap: 0 var(--space-4);
  grid-template-columns: 1fr 1fr;
}

.toggle-row {
  margin-bottom: var(--space-4);
}

.channel {
  border-top: 1px solid var(--border);
  padding-top: var(--space-4);
  margin-top: var(--space-2);
}

@media screen and (max-width: 768px) {
  // the page already keeps the margins of a phone
  .profile-content {
    padding: 0;
  }

  .grid-two {
    grid-template-columns: 1fr;
  }
}
</style>
