<template>
  <base-modal
    :active="active"
    :title="$t('playlists.share_modal.title')"
    @cancel="$emit('cancel')"
  >
    <div class="share-content">
      <p class="description">
        {{ $t('playlists.share_modal.description') }}
      </p>
      <lines-loading-skeleton
        :lines="1"
        :rows="2"
        v-if="loading.links && !shareLinks.length"
      />
      <p class="empty-links" v-else-if="!shareLinks.length">
        {{ $t('playlists.share_modal.no_links') }}
      </p>
      <div v-else class="existing-links">
        <h3 class="subtitle">
          {{ $t('playlists.share_modal.active_links') }}
        </h3>
        <div class="share-link-item" v-for="link in shareLinks" :key="link.id">
          <div
            class="share-link-row flexrow"
            v-if="confirmingRevoke !== link.token"
          >
            <input
              class="input flexrow-item"
              :value="buildShareUrl(link.token)"
              readonly
              @click="$event.target.select()"
            />
            <button
              class="button flexrow-item copy-button"
              :title="$t('playlists.share_modal.copy')"
              @click="copyLink(link.token)"
            >
              <copy-icon :size="16" />
            </button>
            <a
              class="button flexrow-item open-button"
              :href="buildShareUrl(link.token)"
              :title="$t('playlists.share_modal.open')"
              target="_blank"
              rel="noopener"
            >
              <external-link-icon :size="16" />
            </a>
            <button
              class="button flexrow-item invite-button"
              :class="{ active: openInviteToken === link.token }"
              :title="$t('playlists.share_modal.invite')"
              @click="toggleInvite(link.token)"
            >
              <send-icon :size="16" />
            </button>
            <button
              class="button flexrow-item revoke-button"
              :title="$t('playlists.share_modal.revoke')"
              @click="askRevoke(link.token)"
            >
              <x-icon :size="16" />
            </button>
          </div>
          <div class="revoke-confirm flexrow" v-else>
            <span class="revoke-confirm-text flexrow-item filler">
              {{ $t('playlists.share_modal.revoke_confirm') }}
            </span>
            <button
              class="button flexrow-item"
              @click="confirmingRevoke = null"
            >
              {{ $t('main.cancel') }}
            </button>
            <button
              class="button is-danger flexrow-item"
              @click="confirmRevoke(link.token)"
            >
              {{ $t('playlists.share_modal.revoke') }}
            </button>
          </div>
          <div class="share-link-info">
            <span class="info-tag" v-if="link.expiration_date">
              {{ $t('playlists.share_modal.expires') }}
              {{ formatDate(link.expiration_date) }}
            </span>
            <span class="info-tag" v-else>
              {{ $t('playlists.share_modal.no_expiration') }}
            </span>
            <span class="info-tag" :class="{ disabled: !link.can_comment }">
              {{
                link.can_comment
                  ? $t('playlists.share_modal.comments_enabled')
                  : $t('playlists.share_modal.comments_disabled')
              }}
            </span>
            <span class="info-tag" v-if="link.can_download">
              {{ $t('playlists.share_modal.download_enabled') }}
            </span>
          </div>
          <div class="invite-section" v-if="openInviteToken === link.token">
            <label class="label">
              {{ $t('playlists.share_modal.invite_recipients') }}
            </label>
            <multiselect
              class="invite-multiselect"
              :allow-empty="true"
              :hide-selected="false"
              :internal-search="true"
              :multiple="true"
              :options="recipientOptions"
              :placeholder="$t('playlists.share_modal.invite_placeholder')"
              :show-labels="false"
              :show-no-options="false"
              :show-no-results="false"
              :tag-placeholder="$t('playlists.share_modal.invite_add_email')"
              :taggable="true"
              label="label"
              track-by="id"
              @tag="onAddFreeEmail(link.token, $event)"
              v-model="inviteState[link.token].selected"
            />
            <label class="label mt1">
              {{ $t('playlists.share_modal.invite_message_label') }}
            </label>
            <textarea
              class="textarea"
              rows="3"
              :placeholder="
                $t('playlists.share_modal.invite_message_placeholder')
              "
              v-model="inviteState[link.token].message"
            ></textarea>
            <div class="invite-actions flexrow">
              <p
                class="invite-feedback flexrow-item filler"
                :class="{
                  success: inviteState[link.token].success,
                  error: inviteState[link.token].error
                }"
              >
                {{ inviteState[link.token].feedback }}
              </p>
              <button-simple
                class="flexrow-item"
                :is-loading="inviteState[link.token].loading"
                :disabled="!hasRecipients(link.token)"
                :text="$t('playlists.share_modal.invite_send')"
                @click="sendInvite(link.token)"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="create-section">
        <div class="add-row" v-if="!isCreateFormVisible">
          <button-simple
            icon="plus"
            :text="$t('playlists.share_modal.add_link')"
            @click="showCreateForm"
          />
        </div>
        <div class="create-card" v-else>
          <h3 class="subtitle">
            {{ $t('playlists.share_modal.create_new') }}
          </h3>
          <div class="create-form">
            <date-field
              can-delete
              is-dark
              :label="$t('playlists.share_modal.expiration')"
              :min-date="tomorrow"
              v-model="expirationDate"
            />
            <checkbox
              :toggle="true"
              :label="$t('playlists.share_modal.can_comment')"
              v-model="canComment"
            />
            <checkbox
              :toggle="true"
              :label="$t('playlists.share_modal.can_download')"
              v-model="canDownload"
            />
            <div class="form-actions">
              <p class="create-error" v-if="errors.create">
                {{ $t('playlists.share_modal.error') }}
              </p>
              <button-simple
                is-primary
                :is-loading="loading.create"
                :text="$t('playlists.share_modal.generate')"
                @click="createLink"
              />
              <button
                class="button is-link cancel-button"
                @click="hideCreateForm"
              >
                {{ $t('main.cancel') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="close-row">
        <button class="button is-link" @click="$emit('cancel')">
          {{ $t('main.close') }}
        </button>
      </div>
    </div>
  </base-modal>
</template>

<script setup>
import { CopyIcon, ExternalLinkIcon, SendIcon, XIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Multiselect from 'vue-multiselect'
import 'vue-multiselect/dist/vue-multiselect.min.css'
import { useStore } from 'vuex'

import { useTime } from '@/composables/time'
import { logRequestFailure } from '@/lib/errors'
import { formatDisplayDate, formatSimpleDate } from '@/lib/time'

import BaseModal from '@/components/modals/BaseModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import DateField from '@/components/widgets/DateField.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'

const DEFAULT_EXPIRATION_DAYS = 30
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const { t } = useI18n()
const { tomorrow, dateFormat } = useTime()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  active: { type: Boolean, default: false },
  playlist: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['cancel', 'links-updated'])

// State
// --------------------------------------------------------------------------

const shareLinks = ref([])
const expirationDate = ref(null)
const canComment = ref(true)
const canDownload = ref(false)
const loading = reactive({ links: false, create: false })
const errors = reactive({ create: false })

const openInviteToken = ref(null)
const inviteState = reactive({})
const confirmingRevoke = ref(null)
const isCreateFormVisible = ref(false)

// Computed
// --------------------------------------------------------------------------

const currentProduction = computed(() => store.getters.currentProduction)
const personMap = computed(() => store.getters.personMap)
const teamEmails = computed(() => store.getters.productionTeamEmails)

const recipientOptions = computed(() => {
  const team = currentProduction.value?.team || []
  return team
    .map(personId => personMap.value.get(personId))
    .filter(person => person?.role === 'client')
    .map(person => ({
      ...person,
      email: person.email || teamEmails.value[person.id]
    }))
    .filter(person => person.email)
    .map(person => ({
      id: person.id,
      type: 'person',
      email: person.email,
      label: `${person.full_name} <${person.email}>`
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
})

// Functions
// --------------------------------------------------------------------------

const ensureInviteState = token => {
  if (!inviteState[token]) {
    inviteState[token] = {
      selected: [],
      message: '',
      loading: false,
      success: false,
      error: false,
      feedback: ''
    }
  }
}

const toggleInvite = token => {
  ensureInviteState(token)
  openInviteToken.value = openInviteToken.value === token ? null : token
}

const hasRecipients = token => {
  ensureInviteState(token)
  return inviteState[token].selected.length > 0
}

const onAddFreeEmail = (token, raw) => {
  ensureInviteState(token)
  const email = (raw || '').trim()
  if (!email) return
  if (!EMAIL_REGEX.test(email)) {
    inviteState[token].feedback = t(
      'playlists.share_modal.invite_invalid_email'
    )
    inviteState[token].error = true
    inviteState[token].success = false
    return
  }
  const exists = inviteState[token].selected.some(
    item =>
      item.type === 'email' && item.email.toLowerCase() === email.toLowerCase()
  )
  if (exists) return
  inviteState[token].selected.push({
    id: `email:${email}`,
    type: 'email',
    email,
    label: email
  })
  inviteState[token].feedback = ''
  inviteState[token].error = false
}

const sendInvite = async token => {
  ensureInviteState(token)
  const state = inviteState[token]
  const data = {
    emails: state.selected
      .filter(item => item.type === 'email')
      .map(item => item.email),
    person_ids: state.selected
      .filter(item => item.type === 'person')
      .map(item => item.id),
    message: state.message?.trim() || null
  }
  state.loading = true
  state.error = false
  state.success = false
  state.feedback = ''
  try {
    const response = await store.dispatch('sendPlaylistShareInvitations', {
      playlistId: props.playlist.id,
      token,
      data
    })
    state.success = true
    state.feedback = t('playlists.share_modal.invite_sent', {
      count: response?.sent?.length || 0
    })
    state.selected = []
    state.message = ''
  } catch (err) {
    state.error = true
    state.feedback =
      err?.body?.error ||
      err?.message ||
      t('playlists.share_modal.invite_error')
  }
  state.loading = false
}

const buildShareUrl = token => {
  return `${window.location.origin}/playlists/shared/${token}`
}

const loadLinks = async () => {
  loading.links = true
  try {
    const links = await store.dispatch(
      'loadPlaylistShareLinks',
      props.playlist.id
    )
    shareLinks.value = links
    links.forEach(link => ensureInviteState(link.token))
    emit('links-updated', links.length)
  } catch (err) {
    console.error(err)
  } finally {
    loading.links = false
  }
}

const showCreateForm = () => {
  errors.create = false
  expirationDate.value = moment().add(DEFAULT_EXPIRATION_DAYS, 'days').toDate()
  isCreateFormVisible.value = true
}

const hideCreateForm = () => {
  isCreateFormVisible.value = false
  errors.create = false
  canComment.value = true
  canDownload.value = false
}

const createLink = async () => {
  loading.create = true
  errors.create = false
  try {
    const expDate = expirationDate.value
      ? formatSimpleDate(expirationDate.value)
      : undefined
    await store.dispatch('createPlaylistShareLink', {
      playlistId: props.playlist.id,
      data: {
        expiration_date: expDate,
        can_comment: canComment.value,
        can_download: canDownload.value
      }
    })
    await loadLinks()
    hideCreateForm()
  } catch (err) {
    console.error(err)
    errors.create = true
  }
  loading.create = false
}

const askRevoke = token => {
  confirmingRevoke.value = token
}

const confirmRevoke = async token => {
  try {
    await store.dispatch('revokePlaylistShareLink', {
      playlistId: props.playlist.id,
      token
    })
    confirmingRevoke.value = null
    await loadLinks()
  } catch (err) {
    console.error(err)
  }
}

const copyLink = token => {
  navigator.clipboard.writeText(buildShareUrl(token))
}

const formatDate = dateStr => {
  if (!dateStr) return ''
  return formatDisplayDate(dateStr, dateFormat.value)
}

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  loadLinks()
  // For whoever manages this production but not the studio, Zou leaves the
  // emails out of the persons: those of the team come with its roles.
  store.dispatch('loadProductionTeam').catch(logRequestFailure)
})
</script>

<style lang="scss" scoped>
:deep(h2.title) {
  margin-bottom: 0 !important;
}

.share-content {
  min-width: 500px;
}

.description {
  color: var(--text-alt);
  font-size: 1em;
  margin-bottom: var(--space-5);
  line-height: 1.5;
}

.subtitle {
  color: var(--text);
  font-size: 1em;
  font-weight: 600;
  margin-bottom: var(--space-2);
  border-bottom: none;
}

.existing-links {
  margin-bottom: var(--space-7);
}

.share-link-item {
  background: var(--background-alt);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  margin-bottom: var(--space-3);
  padding: var(--space-3) var(--space-3);
}

.dark .share-link-item {
  background: var(--background);
}

.share-link-row {
  align-items: center;
  gap: var(--space-1);

  .input {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    color: var(--text);
    cursor: text;
    flex: 1 1 auto;
    font-size: var(--font-size-xs);
    margin-right: var(--space-2);
    padding-left: var(--space-3);
  }

  .dark & .input {
    background: var(--background-alt);
  }

  .copy-button,
  .open-button,
  .invite-button,
  .revoke-button {
    align-items: center;
    border-radius: var(--radius-md);
    display: inline-flex;
    flex: 0 0 auto;
    justify-content: center;
    margin: 0;
  }

  .invite-button.active {
    background: var(--selectable-accent);
  }
}

.create-section {
  margin-top: var(--space-5);

  .field {
    margin-bottom: 0;
  }
}

.add-row {
  display: flex;
  justify-content: center;
}

.create-card {
  background: var(--background-alt);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  margin: 0 auto;
  max-width: 340px;
  padding: var(--space-4);
  text-align: center;

  .subtitle {
    margin-bottom: var(--space-4);
  }
}

.dark .create-card {
  background: var(--background);
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);

  :deep(.label) {
    color: var(--text);
    font-weight: 600;
    margin-bottom: var(--space-1);
    margin-top: var(--space-3);
  }

  :deep(.dp--input) {
    text-align: center;
  }
}

.form-actions {
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.revoke-confirm {
  align-items: center;
  gap: var(--space-2);
}

.revoke-confirm-text {
  color: $red;
  font-size: var(--font-size-sm);
  margin: 0;
}

.empty-links {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  margin: 0 0 var(--space-4);
  text-align: center;
}

.create-error {
  color: $red;
  font-size: var(--font-size-xs);
  margin: 0;
}

.close-row {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--space-5);
}

.share-link-info {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-1);
}

.info-tag {
  font-size: var(--font-size-2xs);
  color: var(--text-alt);
  background: var(--background-alt);
  padding: 0.15em var(--space-1);
  border-radius: var(--radius-sm);

  &.disabled {
    opacity: 0.6;
  }
}

.invite-section {
  background: var(--background-alt);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  margin-top: var(--space-2);
  padding: var(--space-3);

  .label {
    color: var(--text);
    font-weight: 600;
    margin-bottom: var(--space-1);
  }

  .label.mt1 {
    margin-top: var(--space-3);
  }

  .textarea {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    color: var(--text);
    font-family: inherit;
    font-size: var(--font-size-sm);
    padding: var(--space-2) var(--space-2);
    resize: vertical;
    width: 100%;
  }
}

.invite-multiselect {
  font-size: var(--font-size-sm);

  // Theme the chips, the "Add this email" hint and the option hover with
  // the background of Kitsu's selectable items, so the picker matches the
  // rest of the UI rather than vue-multiselect's default red/orange.
  :deep(.multiselect__tag) {
    background: var(--background-selectable);
    color: var(--text);
  }

  :deep(.multiselect__tag-icon) {
    background: transparent;

    &::after {
      color: var(--text);
    }

    &:focus,
    &:hover {
      background: rgba(0, 0, 0, 0.1);

      &::after {
        color: var(--text);
      }
    }
  }

  :deep(.multiselect__option--highlight) {
    background: var(--background-selectable);
    color: var(--text);
  }

  :deep(.multiselect__option--highlight::after) {
    background: var(--background-selectable);
    color: var(--text);
  }
}

.invite-actions {
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.invite-feedback {
  color: var(--text-alt);
  font-size: var(--font-size-xs);
  margin: 0;

  &.success {
    color: $green;
  }

  &.error {
    color: $red;
  }
}

@media screen and (max-width: 768px) {
  .share-content {
    min-width: 0;
  }

  .share-link-row {
    flex-wrap: wrap;

    .input {
      flex: 1 0 100%;
      margin: 0 0 var(--space-1);
    }

    .copy-button,
    .open-button,
    .invite-button,
    .revoke-button {
      flex: 1 1 0;
      min-height: 44px;
    }
  }

  .invite-actions,
  .revoke-confirm,
  .share-link-info {
    flex-wrap: wrap;
  }

  // iOS zooms the page on a field under 16px
  .create-form :deep(.dp--input),
  .invite-multiselect :deep(.multiselect__input),
  .invite-section .textarea,
  .share-link-row .input {
    font-size: var(--font-size-lg);
  }
}
</style>
