<template>
  <div class="settings page">
    <div class="settings-content">
      <header class="settings-header">
        <div class="logo-frame" v-if="form.has_avatar">
          <img class="logo-image" :src="organisationLogoPath" alt="" />
        </div>
        <div class="logo-frame logo-frame--empty" v-else>
          <img class="logo-image" src="@/assets/kitsu.png" alt="Kitsu" />
        </div>
        <h1 class="settings-name">
          {{ organisation.name || $t('main.studio') }}
        </h1>
        <div class="settings-logo-actions">
          <button class="link-button" type="button" @click="showAvatarModal">
            {{
              form.has_avatar
                ? $t('settings.change_logo')
                : $t('settings.set_logo')
            }}
          </button>
          <template v-if="form.has_avatar">
            <span class="dot">·</span>
            <button
              class="link-button muted"
              type="button"
              @click="removeAvatar"
            >
              {{ $t('settings.remove_logo') }}
            </button>
          </template>
        </div>
        <p class="error logo-error" role="alert" v-if="errors.removeAvatar">
          {{ $t('settings.remove_logo_error') }}
        </p>
      </header>

      <div class="cards">
        <card
          :title="$t('settings.title')"
          :error="errors.studio ? $t('settings.save.error') : ''"
          :save-label="$t('settings.save.button')"
          :loading="loading.studio"
          @save="saveStudio"
        >
          <text-field
            :label="$t('settings.fields.name')"
            :required="true"
            v-model.trim="form.name"
          />
          <text-field
            :label="$t('settings.fields.hours_by_day')"
            :min="1"
            :max="24"
            :required="true"
            type="number"
            v-model="form.hours_by_day"
          />
          <div class="field">
            <label class="label" id="working-days-label">
              {{ $t('settings.fields.working_days') }}
            </label>
            <div
              class="working-days"
              role="group"
              aria-describedby="working-days-help"
              aria-labelledby="working-days-label"
            >
              <boolean-field
                class="day-field"
                :key="index"
                :disabled="isLastWorkingDay(index)"
                :label="weekdayName"
                :model-value="String(form.working_days[index] > 0)"
                @update:model-value="
                  value => setWorkingDay(index, value === 'true')
                "
                v-for="(weekdayName, index) in weekdayNames"
              />
            </div>
            <p class="help" id="working-days-help">
              {{ $t('settings.fields.working_days_closures') }}
              <router-link :to="{ name: 'closures' }">{{
                $t('closures.title')
              }}</router-link>
            </p>
          </div>
        </card>

        <card
          :title="$t('settings.preferences_title')"
          :error="errors.preferences ? $t('settings.save.error') : ''"
          :save-label="$t('settings.save.button')"
          :loading="loading.preferences"
          @save="savePreferences"
        >
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('settings.fields.use_original_name')"
              v-model="form.use_original_file_name"
            />
          </div>
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('settings.fields.show_hd_default')"
              v-model="form.hd_by_default"
            />
          </div>
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('settings.fields.timesheets_locked')"
              v-model="form.timesheets_locked"
            />
          </div>
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('settings.fields.format_duration_in_hours')"
              v-model="form.format_duration_in_hours"
            />
          </div>
          <div class="toggle-row">
            <checkbox
              :toggle="true"
              :label="$t('settings.fields.dark_theme_by_default')"
              v-model="form.dark_theme_by_default"
            />
          </div>
        </card>

        <card
          :title="$t('settings.integrations')"
          :error="
            errors.webhook_error
              ? $t('settings.webhook_error')
              : errors.integrations
                ? $t('settings.save.error')
                : ''
          "
          :save-label="$t('settings.save.button')"
          :loading="loading.integrations"
          @save="saveIntegrations"
        >
          <text-field
            :label="$t('settings.fields.slack_token')"
            v-model.trim="form.chat_token_slack"
          />
          <text-field
            :label="$t('settings.fields.discord_token')"
            v-model.trim="form.chat_token_discord"
          />
          <text-field
            :label="$t('settings.fields.mattermost_webhook')"
            v-model.trim="form.chat_webhook_mattermost"
          />
        </card>
      </div>
    </div>

    <change-avatar-modal
      :active="modals.avatar"
      :is-loading="loading.saveAvatar"
      :is-error="errors.saveAvatar"
      shape="rounded"
      :title="$t('settings.change_logo')"
      @confirm="uploadAvatarFile"
      @cancel="hideAvatarModal"
    />
  </div>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useIntroTour } from '@/composables/tours/intro'
import { localeCode } from '@/lib/lang'
import { DEFAULT_WORKING_DAYS } from '@/lib/time'

import ChangeAvatarModal from '@/components/modals/ChangeAvatarModal.vue'
import BooleanField from '@/components/widgets/BooleanField.vue'
import Card from '@/components/widgets/Card.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import TextField from '@/components/widgets/TextField.vue'

const { t } = useI18n()
const store = useStore()

// State

const form = reactive({
  chat_token_discord: '',
  chat_token_slack: '',
  chat_webhook_mattermost: '',
  has_avatar: false,
  hd_by_default: false,
  hours_by_day: 0,
  name: '',
  timesheets_locked: false,
  use_original_file_name: false,
  format_duration_in_hours: false,
  dark_theme_by_default: false,
  working_days: [...DEFAULT_WORKING_DAYS]
})
const errors = reactive({
  studio: false,
  preferences: false,
  integrations: false,
  removeAvatar: false,
  saveAvatar: false,
  webhook_error: false
})
const loading = reactive({
  studio: false,
  preferences: false,
  integrations: false,
  saveAvatar: false
})
const modals = reactive({
  avatar: false
})

// Computed

const organisation = computed(() => store.getters.organisation)
const organisationLogoPath = computed(() => store.getters.organisationLogoPath)

// Monday first, as the studio week is stored. localeCode moves with the
// language of moment, back too when the messages of a language fail to load.
const weekdayNames = computed(() => {
  localeCode.value // eslint-disable-line no-unused-expressions
  return [1, 2, 3, 4, 5, 6, 0].map(day => moment.weekdaysShort(day))
})

const nbWorkingDays = computed(
  () => form.working_days.filter(value => value > 0).length
)

// Functions

const checkWebhook = () => {
  if (
    !form.chat_webhook_mattermost ||
    form.chat_webhook_mattermost.match('/hooks/[a-zA-Z0-9]+$')
  ) {
    errors.webhook_error = false
    return true
  }
  errors.webhook_error = true
  return false
}

// A week without a working day has no business day to count dates on.
const isLastWorkingDay = index =>
  form.working_days[index] > 0 && nbWorkingDays.value === 1

const setWorkingDay = (index, isWorking) => {
  form.working_days[index] = isWorking ? 1 : 0
}

const hideAvatarModal = () => {
  modals.avatar = false
}

// An upload can still fail after Cancel: its error is cleared on opening,
// not on closing. A new logo also makes the failed removal moot.
const showAvatarModal = () => {
  errors.removeAvatar = false
  errors.saveAvatar = false
  modals.avatar = true
}

const saveSection = async (section, validate = null) => {
  if (validate && !validate()) return
  loading[section] = true
  errors[section] = false
  try {
    await store.dispatch('saveOrganisation', { ...form })
  } catch (err) {
    console.error(err)
    errors[section] = true
  }
  loading[section] = false
}

const saveStudio = () => saveSection('studio')
const savePreferences = () => saveSection('preferences')
const saveIntegrations = () => saveSection('integrations', checkWebhook)

const uploadAvatarFile = formData => {
  loading.saveAvatar = true
  errors.saveAvatar = false
  store
    .dispatch('uploadOrganisationLogo', formData)
    .then(hideAvatarModal)
    .catch(err => {
      console.error(err)
      errors.saveAvatar = true
    })
    .finally(() => {
      loading.saveAvatar = false
    })
}

const removeAvatar = () => {
  loading.saveAvatar = true
  errors.removeAvatar = false
  store
    .dispatch('deleteOrganisationLogo')
    .catch(err => {
      console.error(err)
      errors.removeAvatar = true
    })
    .finally(() => {
      loading.saveAvatar = false
    })
}

// Watchers

watch(
  organisation,
  () => {
    Object.assign(form, {
      chat_token_discord: organisation.value.chat_token_discord,
      chat_token_slack: organisation.value.chat_token_slack,
      chat_webhook_mattermost: organisation.value.chat_webhook_mattermost,
      has_avatar: organisation.value.has_avatar,
      hd_by_default: Boolean(organisation.value.hd_by_default),
      hours_by_day: organisation.value.hours_by_day,
      name: organisation.value.name,
      timesheets_locked: Boolean(organisation.value.timesheets_locked),
      use_original_file_name: Boolean(
        organisation.value.use_original_file_name
      ),
      format_duration_in_hours: Boolean(
        organisation.value.format_duration_in_hours
      ),
      dark_theme_by_default: Boolean(organisation.value.dark_theme_by_default),
      working_days: [...organisation.value.working_days]
    })
  },
  { immediate: true }
)

// Head

useHead({ title: computed(() => `${t('settings.title')} - Kitsu`) })
useIntroTour('settings')
</script>

<style lang="scss" scoped>
.settings {
  background: var(--background-page);
  color: var(--text);
  flex: 1 1 auto;
  height: 100%;
  overflow-y: auto;
  width: 100%;
}

.settings-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  margin: var(--space-10) auto;
  // the seven working days on one line: they take 626px in French, the
  // widest
  max-width: 760px;
  padding: 0 var(--space-5);
}

.settings-header {
  align-items: center;
  display: flex;
  flex-direction: column;
  padding: var(--space-5) 0 var(--space-2);
  text-align: center;
}

.logo-frame {
  align-items: center;
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  display: flex;
  height: 120px;
  justify-content: center;
  overflow: hidden;
  padding: var(--space-3);
  width: 120px;
}

.dark .logo-frame {
  background: var(--background-alt);
}

.logo-image {
  display: block;
  height: 100%;
  object-fit: cover;
  width: 100%;
}

.logo-frame--empty {
  border-style: dashed;
}

.settings-name {
  color: var(--text);
  font-size: var(--font-size-xl);
  font-weight: 600;
  margin: var(--space-4) 0 var(--space-1);
}

.settings-logo-actions {
  align-items: center;
  display: flex;
  gap: var(--space-1);
  margin-top: var(--space-3);
}

.dot {
  color: var(--text-alt);
}

.logo-error {
  font-size: var(--font-size-sm);
  margin-top: var(--space-2);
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

.cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.working-days {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);

  .day-field {
    margin: 0;
  }
}

.help {
  margin-top: 10px;

  // The gray of the links reads too faint at this size
  a {
    color: inherit;
    text-decoration: underline;

    &:hover {
      color: var(--text-strong);
    }
  }
}

.toggle-row {
  margin-bottom: var(--space-4);
}

@media screen and (max-width: 768px) {
  // the page already keeps the margins of a phone
  .settings-content {
    margin: 0 auto;
    padding: 0;
  }
}
</style>
