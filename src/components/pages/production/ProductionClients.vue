<template>
  <div class="production-clients">
    <div class="box section preview">
      <div class="preview-header">
        <h2 class="subtitle">{{ $t('productions.clients.preview_title') }}</h2>
        <span
          class="state-tag"
          :class="{ 'is-open': isOpen }"
          v-if="isEnabled && account"
        >
          {{
            isOpen
              ? $t('productions.clients.open_until', { time: openUntil })
              : $t('productions.clients.blocked')
          }}
        </span>
      </div>
      <p v-if="!isEnabled" class="unavailable">
        {{ $t('productions.clients.unavailable') }}
      </p>
      <template v-else>
        <p class="description">{{ $t('productions.clients.description') }}</p>

        <button-simple
          class="create-button"
          :disabled="isWorking || isReading"
          :is-primary="true"
          :is-loading="isWorking || isReading"
          :text="$t('productions.clients.create')"
          @click="create"
          v-if="isLoaded && !account && !hasError"
        />
        <div class="account" v-else-if="account">
          <div class="credentials">
            <div class="credential-row">
              <text-field
                class="email"
                :label="$t('people.fields.email')"
                :model-value="account.email"
                :readonly="true"
              />
              <button
                class="button copy-button copy-email"
                :title="$t('productions.clients.copy')"
                @click="copy(account.email)"
              >
                <copy-icon :size="16" />
              </button>
            </div>

            <template v-if="password">
              <div class="credential-row">
                <text-field
                  class="password-value"
                  :label="$t('productions.clients.password')"
                  :model-value="password"
                  :readonly="true"
                />
                <button
                  class="button copy-button copy-password"
                  :title="$t('productions.clients.copy')"
                  @click="copy(password)"
                >
                  <copy-icon :size="16" />
                </button>
              </div>
              <p class="hint">{{ $t('productions.clients.password_hint') }}</p>
            </template>
          </div>

          <div class="actions">
            <div class="action-group">
              <button-simple
                class="open-button"
                :is-primary="true"
                :disabled="isWorking || isReading"
                :text="$t('productions.clients.open_for_hour')"
                @click="setOpen(true)"
              />
              <button-simple
                class="block-button"
                :disabled="isWorking || isReading"
                :text="$t('productions.clients.block')"
                @click="setOpen(false)"
                v-if="isOpen"
              />
            </div>
            <div class="action-group">
              <button-simple
                class="regenerate-button"
                :disabled="isWorking || isReading"
                :text="$t('productions.clients.regenerate')"
                @click="create"
              />
              <button-simple
                class="delete-button"
                :disabled="isWorking || isReading"
                :text="$t('productions.clients.delete')"
                @click="openDeleteModal"
              />
            </div>
          </div>
        </div>

        <p v-if="hasError && !isDeleteModalActive" class="error">
          {{ $t('productions.clients.error') }}
        </p>
      </template>
    </div>

    <p v-if="saveError" class="error save-error">
      {{ $t('productions.clients.save_error') }}
    </p>

    <client-access-settings
      :key="`${productionId}-${checkboxKey}`"
      :settings="currentProduction ?? {}"
      :task-types="clientTaskTypes"
      :task-statuses="clientTaskStatuses"
      :is-saving="isSaving"
      @update-setting="setAccess"
      @set-task-type-visible="setTaskTypeVisible"
      @set-status-client-allowed="setStatusClientAllowed"
    />

    <div class="box section metadata">
      <h2 class="subtitle">{{ $t('productions.clients.metadata_title') }}</h2>
      <p class="description">
        {{ $t('productions.clients.metadata_description') }}
      </p>
      <p class="empty" v-if="!descriptors.length">
        {{ $t('productions.clients.metadata_empty') }}
      </p>
      <div
        class="descriptor"
        v-for="descriptor in descriptors"
        :key="descriptor.id"
      >
        <checkbox
          :key="`${descriptor.id}-${checkboxKey}`"
          :toggle="true"
          :label="getDescriptorLabel(descriptor)"
          :model-value="!!descriptor.for_client"
          @change="value => setForClient(descriptor, value)"
        />
      </div>
    </div>

    <div class="box section team-clients">
      <h2 class="subtitle">{{ $t('productions.clients.team_title') }}</h2>
      <p class="description">
        {{ $t('productions.clients.team_description') }}
      </p>
      <p class="empty" v-if="!teamClients.length">
        {{ $t('productions.clients.team_empty') }}
      </p>
      <ul class="client-list" v-else>
        <li class="team-client" v-for="person in teamClients" :key="person.id">
          <people-avatar :person="person" :size="30" />
          <people-name :person="person" :with-link="true" />
        </li>
      </ul>
    </div>

    <confirm-modal
      :active="isDeleteModalActive"
      :confirm-button-text="$t('productions.clients.delete_button')"
      :is-danger="true"
      :is-error="isDeleteSent && !isWorking"
      :error-text="$t('productions.clients.error')"
      :is-loading="isWorking || isReading"
      :text="$t('productions.clients.delete_confirm')"
      @cancel="isDeleteModalActive = false"
      @confirm="remove"
    />
  </div>
</template>

<script setup>
import { CopyIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStore } from 'vuex'

import { useTime } from '@/composables/time'
import { logRequestFailure } from '@/lib/errors'
import { sortTaskStatuses, sortTaskTypes } from '@/lib/sorting'
import { parseDate } from '@/lib/time'

import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import ClientAccessSettings from '@/components/pages/production/ClientAccessSettings.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import TextField from '@/components/widgets/TextField.vue'

// Composables
// --------------------------------------------------------------------------
const store = useStore()
const { formatTime } = useTime()

// State
// --------------------------------------------------------------------------
const account = ref(null)
const hasError = ref(false)
const isDeleteModalActive = ref(false)
// Still open once its own deletion has answered, the confirmation shows that
// Zou refused it, and no other error
const isDeleteSent = ref(false)
const isLoaded = ref(false)
// The buttons wait for the last account read sent
const isReading = ref(false)
const isSaving = ref(false)
const isWorking = ref(false)
const password = ref('')
const saveError = ref(false)
// Bumped on a failed save to reset the checkbox DOM state to the store value.
// The client access boxes also remount on a production switch, else a click
// still saving stays on the box of the production shown.
const checkboxKey = ref(0)
// Ticked every minute so the open state flips once the window expires
const now = ref(moment())
let clock = null
let loadCount = 0
let readCount = 0
// Saves in flight in the current load
let saveCount = 0

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const isEnabled = computed(
  () => store.getters.mainConfig?.preview_accounts_enabled === true
)
const productionId = computed(() => currentProduction.value?.id)
const personMap = computed(() => store.getters.personMap)
const productionTaskStatuses = computed(
  () => store.getters.productionTaskStatuses ?? []
)
const teamRoles = computed(() => store.getters.productionTeamRoles ?? {})

const sortedTaskTypes = computed(() =>
  sortTaskTypes(
    store.getters.productionTaskTypes ?? [],
    currentProduction.value
  )
)

const clientTaskTypes = computed(() =>
  sortedTaskTypes.value.map(taskType => ({
    ...taskType,
    is_client_visible:
      currentProduction.value?.task_type_links?.[taskType.id]?.is_client_visible
  }))
)

const clientTaskStatuses = computed(() =>
  sortTaskStatuses(
    [...productionTaskStatuses.value],
    currentProduction.value
  ).map(status => ({
    ...status,
    link_is_client_allowed:
      currentProduction.value?.task_statuses_link?.[status.id]
        ?.is_client_allowed
  }))
)

const descriptors = computed(() =>
  [
    'assetMetadataDescriptors',
    'shotMetadataDescriptors',
    'sequenceMetadataDescriptors',
    'episodeMetadataDescriptors',
    'editMetadataDescriptors'
  ].flatMap(getter => store.getters[getter] ?? [])
)

// The preview account is in the team but hidden from personMap
const teamClients = computed(() =>
  (currentProduction.value?.team ?? [])
    .map(personId => personMap.value?.get(personId))
    .filter(
      person =>
        person && (teamRoles.value[person.id] || person.role) === 'client'
    )
    .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''))
)

// preview_open_until is a naive UTC string
const openUntilDate = computed(() =>
  account.value?.preview_open_until
    ? parseDate(account.value.preview_open_until)
    : null
)
const isOpen = computed(
  () => !!openUntilDate.value && openUntilDate.value.isAfter(now.value)
)
const openUntil = computed(() =>
  account.value?.preview_open_until
    ? formatTime(account.value.preview_open_until)
    : ''
)

// Functions
// --------------------------------------------------------------------------
// A production switch loads the tab again, and so does the switch back: an
// answer to a request sent before the last load must not land, even on the
// same production. The one exception is an action back on its production:
// it reads the account again, and its answer shows if Zou refuses that read
// while it is still the last one sent.
const trackLoad = () => {
  const count = loadCount
  return () => count === loadCount
}

// Reads of the account may answer out of order, as Zou may read it before an
// action in flight is applied: only the last one sent lands, and ends the
// loading of the tab.
const trackRead = () => {
  const count = ++readCount
  return () => count === readCount
}

// The password lives only in this component, as zou never returns it again:
// another action sent in the load shown and accepted by Zou, a production
// switch or a remount drops it. An action is done once Zou accepts it, and the
// read that follows only refreshes the account: run() returns true if the same
// load is still shown once that read ends. Back on its production, the account
// read on the way back may predate an earlier action: once it lands, read the
// account again.
const run = async action => {
  const runId = productionId.value
  const isShown = trackLoad()
  isWorking.value = true
  hasError.value = false
  try {
    const answer = await action()
    if (!isShown()) {
      if (productionId.value === runId) await loadAccount({ account: answer })
      return false
    }
    password.value = answer?.password ?? ''
    await loadAccount({ account: answer })
    return isShown()
  } catch (err) {
    if (isShown()) hasError.value = true
    logRequestFailure(err)
    return false
  } finally {
    if (isShown()) isWorking.value = false
  }
}

const create = () =>
  run(() => store.dispatch('createPreviewAccount', productionId.value))

const setOpen = isOpenValue =>
  run(() =>
    store.dispatch('setPreviewAccountOpen', {
      productionId: productionId.value,
      isOpen: isOpenValue
    })
  )

const openDeleteModal = () => {
  isDeleteSent.value = false
  isDeleteModalActive.value = true
}

const remove = async () => {
  isDeleteSent.value = true
  const isDone = await run(() =>
    store.dispatch('deletePreviewAccount', productionId.value)
  )
  if (isDone) isDeleteModalActive.value = false
}

const copy = async text => {
  try {
    await navigator.clipboard.writeText(text)
  } catch (err) {
    console.error(err)
  }
}

const save = async action => {
  const isShown = trackLoad()
  saveCount++
  isSaving.value = true
  saveError.value = false
  try {
    await action()
  } catch (err) {
    if (isShown()) {
      saveError.value = true
      checkboxKey.value++
    }
    logRequestFailure(err)
  } finally {
    if (isShown()) {
      saveCount--
      isSaving.value = saveCount > 0
    }
  }
}

const setAccess = (flag, value) =>
  save(() =>
    store.dispatch('editProduction', { id: productionId.value, [flag]: value })
  )

const setTaskTypeVisible = (taskTypeId, value) =>
  save(() =>
    store.dispatch('setTaskTypeClientVisibility', {
      taskTypeId,
      isClientVisible: value
    })
  )

// ClientAccessSettings sends null when the value goes back to the studio one
const setStatusClientAllowed = (taskStatusId, isClientAllowed) =>
  save(() =>
    store.dispatch('setTaskStatusClientAllowed', {
      taskStatusId,
      isClientAllowed
    })
  )

const getDescriptorLabel = descriptor =>
  `${descriptor.name} (${descriptor.entity_type})`

// zou's update schema resets the fields missing from the payload
const setForClient = (descriptor, value) =>
  save(() =>
    store.dispatch('addMetadataDescriptor', {
      ...descriptor,
      values: descriptor.choices,
      for_client: value
    })
  )

// Zou answers an action with the account it leaves, none after a deletion:
// when Zou refuses the read that follows while it is still the last one
// sent, the tab shows that answer.
const loadAccount = async (afterAction = null) => {
  const isShown = trackLoad()
  const isLastRead = trackRead()
  isReading.value = true
  try {
    const loaded = await store.dispatch('getPreviewAccount', productionId.value)
    if (isShown() && isLastRead()) {
      account.value = loaded
      hasError.value = false
      isLoaded.value = true
    }
  } catch (err) {
    if (isShown() && isLastRead()) {
      if (afterAction) account.value = afterAction.account
      hasError.value = true
    }
    logRequestFailure(err)
  } finally {
    if (isShown() && isLastRead()) isReading.value = false
  }
}

const load = async () => {
  loadCount++
  password.value = ''
  account.value = null
  hasError.value = false
  saveError.value = false
  isLoaded.value = false
  isWorking.value = false
  isSaving.value = false
  saveCount = 0
  isDeleteModalActive.value = false
  if (!productionId.value) return
  store.dispatch('loadProductionTeam').catch(logRequestFailure)
  if (isEnabled.value) await loadAccount()
}

// Watchers
// --------------------------------------------------------------------------
// A production switch loads the tab again. The config only reads the
// account, so that a save sent before it came stays part of the load.
watch([productionId, isEnabled], ([id, isOn], [previousId]) => {
  if (id !== previousId) load()
  else if (isOn && id) loadAccount()
})

// A deletion from before a round trip may land while the confirmation is
// open again: there is no account left to delete
watch(account, value => {
  if (!value) isDeleteModalActive.value = false
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  load()
  clock = setInterval(() => {
    now.value = moment()
  }, 60 * 1000)
})

onBeforeUnmount(() => clearInterval(clock))
</script>

<style lang="scss" scoped>
.description,
.unavailable {
  color: var(--text-alt);
  margin-bottom: var(--space-4);
}

.preview-header {
  align-items: center;
  display: flex;
  gap: var(--space-4);
  justify-content: space-between;
  margin-bottom: var(--space-5);

  .subtitle {
    border-bottom: 0;
    margin: 0;
  }
}

.state-tag {
  background: var(--background-alt);
  border-radius: var(--radius-pill);
  color: var(--text-alt);
  font-size: var(--font-size-xs);
  padding: 0.2em var(--space-2);
  white-space: nowrap;

  &.is-open {
    background: $green;
    color: $white;
  }
}

.credentials {
  margin-bottom: var(--space-5);

  .credential-row {
    align-items: flex-end;
    display: flex;
    gap: var(--space-2);
    margin-bottom: var(--space-4);

    .field {
      flex: 1 1 auto;
      margin-bottom: 0;
    }
  }

  // Matches the 3em height of the Kitsu text inputs
  .copy-button {
    align-items: center;
    border-radius: var(--radius-md);
    display: inline-flex;
    flex: 0 0 3em;
    height: 3em;
    justify-content: center;
    margin: 0;
  }

  .hint {
    color: var(--text-alt);
    font-size: var(--font-size-sm);
    margin-top: calc(var(--space-2) * -1);
  }
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: space-between;
}

.action-group {
  display: flex;
  gap: var(--space-2);
}

.client-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.team-client {
  align-items: center;
  display: flex;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.hint {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  margin: var(--space-1) 0 0;
}

// Every toggle line of the tab shares one height and one spacing
.descriptor {
  align-items: center;
  display: flex;
  margin: 0 0 var(--space-1);
  min-height: 2.5em;

  // The field and tag margins break the vertical centring
  > * {
    margin-bottom: 0;
    margin-top: 0;
  }
}

.empty {
  color: var(--text-alt);
}

.error {
  margin: 0 0 var(--space-4);
}

.preview .error {
  margin: var(--space-4) 0 0;
}
</style>
