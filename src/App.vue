<template>
  <div :class="{ theme: true, dark: isDarkTheme }">
    <div
      class="has-text-centered mt2 loading-info xyz-in"
      xyz="fade"
      v-if="isDataLoading"
    >
      {{ $t('main.loading_data') }}...
      <spinner class="mt2" />
    </div>
    <router-view v-else />

    <public-page-settings v-if="isPublicPageSettingsVisible" />

    <preview-modal
      v-if="previewFileIdToShow"
      active
      :preview-file-id="previewFileIdToShow"
      :preview-file-ids="previewFileIdsToBrowse"
      @cancel="hidePreviewFile"
      @change="showPreviewFile"
    />

    <!-- Popups teleport here, not next to the router-view: Vue looks past a
         single teleport for the node after a page. -->
    <div id="theme-popups" />
  </div>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import auth from '@/lib/auth'
import crisp from '@/lib/crisp'
import { isNewShotInLoadedScope } from '@/lib/episodes'
import errors, { isMissingEntity } from '@/lib/errors'
import i18n from '@/lib/i18n'
import lang, { localeCode, pageLocaleCode } from '@/lib/lang'
import { getProductionRole } from '@/lib/people'
import localPreferences from '@/lib/preferences'
import { isPreviewFileStatus } from '@/lib/preview'
import sentry from '@/lib/sentry'
import assetsStore from '@/store/modules/assets.js'
import editStore from '@/store/modules/edits.js'
import episodeStore from '@/store/modules/episodes.js'
import sequenceStore from '@/store/modules/sequences.js'
import shotsStore from '@/store/modules/shots.js'

import PreviewModal from '@/components/modals/PreviewModal.vue'
import PublicPageSettings from '@/components/widgets/PublicPageSettings.vue'
import Spinner from '@/components/widgets/Spinner.vue'

// Composables
// --------------------------------------------------------------------------

const instance = getCurrentInstance()
const route = useRoute()
const router = useRouter()
const store = useStore()
const socket = instance.appContext.config.globalProperties.$socket

// State
// --------------------------------------------------------------------------

// Entity caches are Maps built once and mutated in place, they carry no
// reactivity and are only read from socket handlers.
const assetMap = assetsStore.cache.assetMap
const editMap = editStore.cache.editMap
const episodeMap = episodeStore.cache.episodeMap
const sequenceMap = sequenceStore.cache.sequenceMap
const shotMap = shotsStore.cache.shotMap

// Set by a socket drop or a failed connection. The first connection needs
// no catch-up: it follows the load of the context.
let isSocketDropped = false
// The socket may come back before the API: a catch-up of the columns that
// fails is made again, a little later each time, while the production stays
// on screen.
const COLUMN_CATCH_UP_RETRY_DELAYS = [2000, 4000, 8000, 16000, 32000]
let columnCatchUpRetry = null
// Each connection after a drop starts a series of tries, which stops the
// previous one, a read of it still running included.
let columnCatchUpSeries = 0
// The message of another tab that follows the same login, or of a second
// login, can come while this tab still shows the login page.
let isFollowingLogin = false
// A login announced while this tab follows another login, or has no user
// off a public page, as while it loads: its read of the session can be older.
let keptLogin = null

// Computed
// --------------------------------------------------------------------------

const assetTypeMap = computed(() => store.getters.assetTypeMap)
const currentProduction = computed(() => store.getters.currentProduction)
const departmentMap = computed(() => store.getters.departmentMap)
const isDarkTheme = computed(() => store.getters.isDarkTheme)
const isDataLoading = computed(() => store.getters.isDataLoading)
const isSavingCommentPreview = computed(
  () => store.getters.isSavingCommentPreview
)
const personMap = computed(() => store.getters.personMap)
const previewFileIdToShow = computed(() => store.getters.previewFileIdToShow)
const previewFileIdsToBrowse = computed(
  () => store.getters.previewFileIdsToBrowse
)
const productionMap = computed(() => store.getters.productionMap)
const shotsLoadingKey = computed(() => store.getters.shotsLoadingKey)
const assetsLoadingKey = computed(() => store.getters.assetsLoadingKey)
const isAssetsLoading = computed(() => store.getters.isAssetsLoading)
const isEditsLoading = computed(() => store.getters.isEditsLoading)
const isShotsLoading = computed(() => store.getters.isShotsLoading)
const taskComments = computed(() => store.getters.taskComments)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const todoMap = computed(() => store.getters.todoMap)
const user = computed(() => store.getters.user)
const isPublicPageSettingsVisible = computed(
  () => route.meta.isPublic && !user.value && !isDataLoading.value
)

// Functions
// --------------------------------------------------------------------------

// A production page replaces the task map: the todos and the person tasks it
// held are then found in their own lists.
const getHeldTask = taskId =>
  taskMap.value.get(taskId) ||
  todoMap.value.get(taskId) ||
  store.state.people?.personTasks.find(({ id }) => id === taskId)

const hidePreviewFile = () => {
  store.commit('HIDE_PREVIEW_FILE')
}

const showPreviewFile = previewFileId => {
  store.commit('SHOW_PREVIEW_FILE', previewFileId)
}

const onAssignation = (eventData, assign = true) => {
  if (currentProduction.value?.id !== eventData.project_id) {
    return
  }

  const personId = eventData.person_id
  const taskIds = [eventData.task_id]

  // for entity lists
  if (assign) {
    store.commit('ASSIGN_TASKS', { taskIds, personId })
  } else {
    store.commit('UNASSIGN_TASKS', { taskIds, personId })
  }
}

// Zou sends the column events of every production: the store reads the
// column of the production on screen, the columns of another production once
// it is on screen.
const onMetadataDescriptorChange = eventData => {
  store
    .dispatch('refreshMetadataDescriptor', {
      productionId: eventData.project_id,
      descriptorId: eventData.metadata_descriptor_id
    })
    .catch(errors.logRequestFailure)
}

// Every user counts the business days over the closures
const reloadClosures = () => {
  store.dispatch('loadClosures').catch(errors.logRequestFailure)
}

// Logs the failure of the last try only, or at once that of a production
// deleted or out of reach, which answers the same each time. Anything but a
// failed request is a bug, left to Sentry.
const retryColumnCatchUp = (productionId, attempt, series) => err => {
  if (!errors.isRequestFailure(err)) throw err
  if (series !== columnCatchUpSeries) return
  const delay = COLUMN_CATCH_UP_RETRY_DELAYS[attempt]
  if (delay === undefined || isMissingEntity(err)) {
    errors.logRequestFailure(err)
    return
  }
  columnCatchUpRetry = setTimeout(() => {
    if (currentProduction.value?.id === productionId) {
      store
        .dispatch('loadStaleMetadataDescriptors', productionId)
        .catch(retryColumnCatchUp(productionId, attempt + 1, series))
    }
  }, delay)
}

// As Zou's check_comment_access: an admin, a supervisor or a manager of the
// production reads every comment; a client, the comments flagged for it and
// those of clients, only its own on a production that isolates them; anyone
// else, every comment but drafts and those of clients. Older Zou versions
// leave the author and the flag out of the events, and Zou reads a null
// flag as false.
const isUnreadableComment = eventData => {
  if (!('person_id' in eventData) || user.value.role === 'admin') return false
  const projectId = eventData.project_id
  const role = store.getters.currentUserRoleForProduction(projectId)
  if (['manager', 'supervisor'].includes(role)) return false
  if (eventData.is_draft) return true
  const author = personMap.value.get(eventData.person_id)
  const isClientAuthor = author
    ? getProductionRole(
        author,
        store.getters.teamRolesForProduction(projectId)
      ) === 'client'
    : undefined
  if (role !== 'client') return isClientAuthor === true
  if (eventData.for_client) return false
  if (productionMap.value.get(projectId)?.is_clients_isolated) {
    return eventData.person_id !== user.value.id
  }
  return isClientAuthor === false
}

const isSharedPlaylistPage = () =>
  window.location.pathname.startsWith('/playlists/shared/')

// A stored theme flag, null when unset or when the browser blocks the storage.
const getStoredTheme = key => {
  try {
    const value = localStorage.getItem(key)
    return value === 'true' || value === 'false' ? value === 'true' : null
  } catch {
    return null
  }
}

// The config answers after the first render: the page starts with the
// user's choice, else with the studio default the last config left, and
// shared playlists are always dark. index.html paints the same theme before
// the app loads.
const applyStartupTheme = () => {
  store.commit(
    'TOGGLE_DARK_THEME',
    isSharedPlaylistPage() ||
      (getStoredTheme('dark-theme') ??
        getStoredTheme('dark-theme-default') ??
        false)
  )
}

// A failed config comes as {} and keeps the startup theme.
const setupDarkTheme = config => {
  if (config.dark_theme_by_default === undefined) return
  const isDefaultDark = Boolean(config.dark_theme_by_default)
  localPreferences.setBoolPreference('dark-theme-default', isDefaultDark)
  if (getStoredTheme('dark-theme') === null && !isSharedPlaylistPage()) {
    store.commit('TOGGLE_DARK_THEME', isDefaultDark)
  }
}

const setupCrisp = config => {
  // Never load Crisp on the guest share page: the widget reports the
  // page URL, which contains the share token.
  if (window.location.pathname.startsWith('/playlists/shared/')) return
  if (config.crisp_token?.length) {
    crisp.init(config.crisp_token)
    store.dispatch(
      'setSupportChat',
      localPreferences.getBoolPreference('support:show', true)
    )
  }
}

const setupSentry = config => {
  if (config.sentry?.dsn?.length) {
    sentry.init(instance.appContext.app, router, {
      dsn: config.sentry.dsn,
      sampleRate: config.sentry.sampleRate
    })
  }
}

// Zou set the session cookie of that login for this tab too.
const onOtherTabLogin = ({ userId }) => {
  if (user.value) {
    // The message can come from a tab whose read of the session left before
    // that login: the session read again decides. On the 2FA setup page, it
    // can tell a setup another tab of that person finished.
    const isOtherPerson = user.value.id !== userId
    if (isOtherPerson || route.name === 'login-2fa') {
      store.dispatch('reloadUser').catch(err => {
        try {
          errors.logRequestFailure(err)
        } finally {
          // Unread, the session goes by the message of another person.
          if (isOtherPerson) {
            store.dispatch('leaveReplacedSession')
          }
        }
      })
    }
  } else if (route.name === 'login' && !isFollowingLogin) {
    store.dispatch('followOtherTabLogin')
    isFollowingLogin = true
    router.push(route.query.redirect || '/').finally(() => {
      isFollowingLogin = false
      // Back on the login page when its read of the session found none.
      checkKeptLogin()
    })
  } else if (isFollowingLogin || !route.meta.isPublic) {
    keptLogin = userId
  }
}

// A kept login is checked once the read of the session of this tab lands,
// followed from the login page that read leads to, and dropped on another
// public page.
const checkKeptLogin = () => {
  if (keptLogin && (user.value || route.name)) {
    const userId = keptLogin
    keptLogin = null
    onOtherTabLogin({ userId })
  }
}

const setupAuthChannel = () => {
  const channel = auth.getBroadcastChannel()
  if (!channel) return
  channel.onmessage = async event => {
    // A shared playlist tab has no session to purge or open, and the
    // redirect would carry its share token to the login page, where Crisp
    // loads.
    if (isSharedPlaylistPage()) return
    if (event.data?.type === 'login') {
      onOtherTabLogin(event.data)
    } else if (route.name !== 'login' && event.data === 'logout') {
      // Another tab logged out: purge this tab's session too, otherwise
      // store and socket keep the previous user's data. Navigate first:
      // purging while the current page is still mounted crashes the
      // computed properties reading the user. The push resolves before the
      // render flush unmounts the page, so also wait for the next tick.
      await router.push({
        name: 'login',
        query: { redirect: route.fullPath }
      })
      await nextTick()
      store.dispatch('logoutLocal')
    }
  }
}

const reloadProduction = productionId => {
  if (productionMap.value.get(productionId)) {
    store
      .dispatch('loadProduction', productionId)
      .then(() => {
        // Zou also announces a team role change as a project update,
        // possibly one changing the role of the user.
        store
          .dispatch('reloadTeamRoles', productionId)
          .catch(errors.logRequestFailure)
      })
      .catch(err => {
        // Deleted, or no longer shared with the user.
        if ([403, 404].includes(err?.status)) {
          store.commit('REMOVE_PRODUCTION', { id: productionId })
        } else {
          errors.logRequestFailure(err)
        }
      })
  } else {
    store
      .dispatch('loadProductionIfOpen', productionId)
      .catch(errors.logRequestFailure)
  }
}

// Zou sends one project:update per change, to every user: a batch of changes
// would make each of them reload the production once per change. The first
// update reloads at once, those of the delay that follows share one reload.
const PRODUCTION_RELOAD_DELAY = 2000
const updatedProductions = new Map()

const onProductionUpdate = productionId => {
  if (updatedProductions.has(productionId)) {
    updatedProductions.set(productionId, true)
    return
  }
  updatedProductions.set(productionId, false)
  reloadProduction(productionId)
  setTimeout(() => {
    const isUpdatedAgain = updatedProductions.get(productionId)
    updatedProductions.delete(productionId)
    if (isUpdatedAgain) onProductionUpdate(productionId)
  }, PRODUCTION_RELOAD_DELAY)
}

// Zou sends one task:update per task, and a batch of changes sends them for
// a while. The first update reloads its task at once, the tasks updated in
// the delay that follows share one reload. A task out of the map, a todo
// under a production page, needs its names: it reloads in full.
const TASK_RELOAD_DELAY = 1000
const updatedTaskIds = new Set()
let taskReloadTimer = null

const reloadUpdatedTasks = () => {
  taskReloadTimer = null
  if (updatedTaskIds.size === 0) return
  const taskIds = [...updatedTaskIds]
  updatedTaskIds.clear()
  const listedIds = taskIds.filter(taskId => taskMap.value.has(taskId))
  if (listedIds.length > 0) {
    store.dispatch('reloadTasks', listedIds).catch(errors.logRequestFailure)
  }
  taskIds
    .filter(taskId => !taskMap.value.has(taskId))
    .forEach(taskId => {
      store.dispatch('loadTask', { taskId }).catch(errors.logRequestFailure)
    })
  taskReloadTimer = setTimeout(reloadUpdatedTasks, TASK_RELOAD_DELAY)
}

const onTaskUpdate = taskId => {
  updatedTaskIds.add(taskId)
  if (!taskReloadTimer) reloadUpdatedTasks()
}

// Socket events
// --------------------------------------------------------------------------

// 'task-type:update' is deliberately left out: reloading the task type on
// every update fires side effects while task types are being reordered.
const socketEvents = {
  'project:new': eventData => {
    if (!productionMap.value.get(eventData.project_id)) {
      store
        .dispatch('loadProductionIfShared', eventData.project_id)
        .catch(errors.logRequestFailure)
    }
  },

  'project:update': eventData => onProductionUpdate(eventData.project_id),

  // Sent once the production is gone: its deletion modal may still wait.
  'project:delete': eventData => {
    store.commit('SET_PRODUCTION_DELETION', {
      productionId: eventData.project_id,
      status: 'deleted'
    })
    if (productionMap.value.get(eventData.project_id)) {
      store.commit('REMOVE_PRODUCTION', { id: eventData.project_id })
    }
  },

  'sequence:new': eventData => {
    if (
      !sequenceMap.get(eventData.sequence_id) &&
      currentProduction.value?.id === eventData.project_id
    ) {
      store
        .dispatch('loadSequence', {
          sequenceId: eventData.sequence_id,
          onlyInScope: true
        })
        .catch(errors.logRequestFailure)
    }
  },

  'sequence:update': eventData => {
    const sequence = sequenceMap.get(eventData.sequence_id)
    if (sequence && !sequence.lock) {
      store
        .dispatch('loadSequence', {
          sequenceId: eventData.sequence_id,
          onlyInScope: true
        })
        .catch(errors.logRequestFailure)
    }
  },

  'sequence:delete': eventData => {
    if (sequenceMap.get(eventData.sequence_id)) {
      store.commit('REMOVE_SEQUENCE', { id: eventData.sequence_id })
    }
  },

  'edit:new': eventData => {
    if (
      !editMap.get(eventData.edit_id) &&
      currentProduction.value?.id === eventData.project_id
    ) {
      store
        .dispatch('loadEdit', {
          editId: eventData.edit_id,
          onlyInScope: true
        })
        .catch(errors.logRequestFailure)
    }
  },

  'edit:update': eventData => {
    const edit = editMap.get(eventData.edit_id)
    if (edit && !edit.lock) {
      store
        .dispatch('loadEdit', {
          editId: eventData.edit_id,
          onlyInScope: true
        })
        .catch(errors.logRequestFailure)
    }
  },

  // A list load in flight emptied the map and its response may still hold
  // the edit: the removal is recorded for that response.
  'edit:delete': eventData => {
    if (editMap.get(eventData.edit_id) || isEditsLoading.value) {
      store.commit('REMOVE_EDIT', { id: eventData.edit_id })
    }
  },

  'episode:new': eventData => {
    if (
      !episodeMap.get(eventData.episode_id) &&
      currentProduction.value?.id === eventData.project_id
    ) {
      store
        .dispatch('loadEpisode', eventData.episode_id)
        .catch(errors.logRequestFailure)
    }
  },

  'episode:update': eventData => {
    const episode = episodeMap.get(eventData.episode_id)
    if (episode && !episode.lock) {
      store
        .dispatch('loadEpisode', eventData.episode_id)
        .catch(errors.logRequestFailure)
    }
  },

  'episode:delete': eventData => {
    if (episodeMap.get(eventData.episode_id)) {
      store.commit('REMOVE_EPISODE', { id: eventData.episode_id })
    }
  },

  'shot:new': eventData => {
    if (
      !shotMap.get(eventData.shot_id) &&
      currentProduction.value?.id === eventData.project_id &&
      isNewShotInLoadedScope(shotsLoadingKey.value, eventData.episode_id)
    ) {
      setTimeout(() => {
        store
          .dispatch('loadShot', {
            shotId: eventData.shot_id,
            onlyInScope: true
          })
          .catch(errors.logRequestFailure)
      }, 1000)
    }
  },

  // The *:update handlers stay in scope too: an entity gone from the map by
  // the time its fetch lands belongs to a dataset replaced meanwhile, and an
  // update must not recreate it under the list displayed now.
  'shot:update': eventData => {
    const shot = shotMap.get(eventData.shot_id)
    if (
      shot &&
      !shot.lock &&
      currentProduction.value?.id === eventData.project_id
    ) {
      store
        .dispatch('loadShot', {
          shotId: eventData.shot_id,
          onlyInScope: true
        })
        .catch(errors.logRequestFailure)
    }
  },

  // A list load in flight emptied the map and its response may still hold
  // the shot: the removal is recorded for that response.
  'shot:delete': eventData => {
    if (shotMap.get(eventData.shot_id) || isShotsLoading.value) {
      store.commit('REMOVE_SHOT', { id: eventData.shot_id })
    }
  },

  // Nothing to insert into while no asset list is loaded: the store would
  // drop the fetched asset. The event carries no episode, so the store
  // checks the scope once the asset is fetched.
  'asset:new': eventData => {
    if (
      !assetMap.get(eventData.asset_id) &&
      currentProduction.value?.id === eventData.project_id &&
      assetsLoadingKey.value
    ) {
      setTimeout(() => {
        store
          .dispatch('loadAsset', {
            assetId: eventData.asset_id,
            onlyInScope: true
          })
          .catch(errors.logRequestFailure)
      }, 1000)
    }
  },

  'asset:update': eventData => {
    const asset = assetMap.get(eventData.asset_id)
    if (asset && !asset.lock) {
      store
        .dispatch('loadAsset', {
          assetId: eventData.asset_id,
          onlyInScope: true
        })
        .catch(errors.logRequestFailure)
    }
  },

  // A list load in flight emptied the map and its response may still hold
  // the asset: the removal is recorded for that response.
  'asset:delete': eventData => {
    if (assetMap.get(eventData.asset_id) || isAssetsLoading.value) {
      store.commit('REMOVE_ASSET', { id: eventData.asset_id })
    }
  },

  // Zou builds the files of an uploaded preview in a job: its routes answer
  // 404 until this event tells it ready.
  'preview-file:update': eventData => {
    if (isPreviewFileStatus(eventData.status)) {
      store.commit('SET_PREVIEW_FILE_STATUS', {
        previewFileId: eventData.preview_file_id,
        status: eventData.status
      })
    }
  },

  // Sent for every new main preview, set by hand or by the job: its status
  // goes first, so the thumbnails do not ask for a picture still processing.
  'preview-file:set-main': eventData => {
    store.dispatch('registerPreviewFileStatuses', [
      { id: eventData.preview_file_id, status: eventData.preview_file_status }
    ])
    store.commit('SET_PREVIEW', {
      entityId: eventData.entity_id,
      previewId: eventData.preview_file_id,
      taskMap: taskMap.value
    })
  },

  // Zou does not send again the events emitted while the socket was down.
  connect: () => {
    store
      .dispatch('refreshProcessingPreviewFiles')
      .catch(errors.logRequestFailure)
    if (isSocketDropped) {
      isSocketDropped = false
      store.dispatch('reloadUser').catch(errors.logRequestFailure)
      store.dispatch('getOrganisation').catch(errors.logRequestFailure)
      reloadClosures()
      clearTimeout(columnCatchUpRetry)
      columnCatchUpSeries += 1
      store
        .dispatch('resyncMetadataDescriptors')
        .catch(
          retryColumnCatchUp(
            currentProduction.value?.id,
            0,
            columnCatchUpSeries
          )
        )
    }
  },

  disconnect: () => {
    isSocketDropped = true
  },

  // The context loads before the socket connects, which may take several
  // attempts.
  connect_error: () => {
    isSocketDropped = true
  },

  'task:delete': eventData => {
    store.dispatch('dropDeletedTask', eventData.task_id)
  },

  'department:new': eventData => {
    if (!departmentMap.value.get(eventData.department_id)) {
      store
        .dispatch('loadDepartment', eventData.department_id)
        .catch(errors.logRequestFailure)
    }
  },

  'department:update': eventData => {
    store
      .dispatch('loadDepartment', eventData.department_id)
      .catch(errors.logRequestFailure)
  },

  'department:delete': eventData => {
    if (departmentMap.value.get(eventData.department_id)) {
      store.commit('DELETE_DEPARTMENTS_END', { id: eventData.department_id })
    }
  },

  'task-type:new': eventData => {
    if (!taskTypeMap.value.get(eventData.task_type_id)) {
      store
        .dispatch('loadTaskType', eventData.task_type_id)
        .catch(errors.logRequestFailure)
    }
  },

  'task-type:delete': eventData => {
    if (taskTypeMap.value.get(eventData.task_type_id)) {
      store.commit('DELETE_TASK_TYPE_END', { id: eventData.task_type_id })
    }
  },

  'task-status:new': eventData => {
    if (!taskStatusMap.value.get(eventData.task_status_id)) {
      store
        .dispatch('loadTaskStatus', eventData.task_status_id)
        .catch(errors.logRequestFailure)
    }
  },

  'task-status:update': eventData => {
    if (taskStatusMap.value.get(eventData.task_status_id)) {
      store
        .dispatch('loadTaskStatus', eventData.task_status_id)
        .catch(errors.logRequestFailure)
    }
  },

  'task-status:delete': eventData => {
    if (taskStatusMap.value.get(eventData.task_status_id)) {
      store.commit('DELETE_TASK_STATUS_END', { id: eventData.task_status_id })
    }
  },

  'asset-type:new': eventData => {
    if (!assetTypeMap.value.get(eventData.asset_type_id)) {
      store
        .dispatch('loadAssetType', eventData.asset_type_id)
        .catch(errors.logRequestFailure)
    }
  },

  'asset-type:update': eventData => {
    if (assetTypeMap.value.get(eventData.asset_type_id)) {
      store
        .dispatch('loadAssetType', eventData.asset_type_id)
        .catch(errors.logRequestFailure)
    }
  },

  'asset-type:delete': eventData => {
    if (assetTypeMap.value.get(eventData.asset_type_id)) {
      store.commit('DELETE_ASSET_TYPE_END', { id: eventData.asset_type_id })
    }
  },

  // Zou shows a client the team of their open productions only, and reads a
  // person with the global role: a new person is in no team yet.
  'person:new': eventData => {
    if (
      user.value?.role !== 'client' &&
      !personMap.value.get(eventData.person_id)
    ) {
      store
        .dispatch('loadPerson', eventData.person_id)
        .catch(errors.logRequestFailure)
    }
  },

  // A person read gives the 2FA methods to managers and admins only, and the
  // security keys to nobody, and guests, preview accounts, and a client with
  // no open production are not in personMap: the user is read on its own
  // route.
  'person:update': eventData => {
    if (eventData.person_id === user.value?.id) {
      store.dispatch('reloadUser').catch(errors.logRequestFailure)
    }
    const person = personMap.value.get(eventData.person_id)
    if (person) {
      store.dispatch('loadPerson', eventData.person_id).catch(err => {
        // The person left the teams of the client's open productions. Zou
        // also refuses every read to a token that must set up 2FA first.
        if (
          err?.status === 403 &&
          !err.body?.two_factor_authentication_required &&
          user.value?.role === 'client'
        ) {
          store.commit('DELETE_PEOPLE_END', person)
        } else {
          errors.logRequestFailure(err)
        }
      })
    }
  },

  'person:delete': eventData => {
    const person = personMap.value.get(eventData.person_id)
    if (person) {
      store.commit('DELETE_PEOPLE_END', person)
    }
  },

  'task:assign': eventData => onAssignation(eventData),

  'task:unassign': eventData => onAssignation(eventData, false),

  'comment:new': eventData => {
    // The answer of Zou brings the comment this tab posted.
    if (store.getters.isOwnCommentEvent(eventData)) return
    const commentId = eventData.comment_id
    const task = getHeldTask(eventData.task_id)
    if (!isSavingCommentPreview.value && task) {
      if (
        !isUnreadableComment(eventData) &&
        (taskComments.value[eventData.task_id] ||
          todoMap.value.get(eventData.task_id))
      ) {
        store
          .dispatch('loadComment', { commentId, taskId: eventData.task_id })
          .catch(errors.logRequestFailure)
      } else {
        store.commit('UPDATE_TASK', {
          task,
          taskStatusId: eventData.task_status_id
        })
      }
    }
  },

  'comment:update': eventData => {
    const commentId = eventData.comment_id
    const taskId = eventData.task_id
    // A list holds no comment, and a client may not read every comment of
    // the tasks it lists.
    if (!taskComments.value[taskId]) return
    // The comment the user posts with previews joins the store once its last
    // file is up: reloaded before, it would list them with no revision.
    if (store.getters.isPublishingComment(commentId)) return
    // A comment the user holds is reloaded even so: a 403 blanks it below.
    const isStored = taskComments.value[taskId].some(
      ({ id }) => id === commentId
    )
    if (!isStored && isUnreadableComment(eventData)) return
    store.dispatch('loadComment', { commentId }).catch(err => {
      // A manager may have just flipped for_client off — the client
      // loses access and gets a 403. Keep the row but blank its
      // content locally.
      if (err?.status === 403 || err?.body?.status === 403) {
        store.commit('BLANK_COMMENT_CONTENT', { taskId, commentId })
      } else {
        errors.logRequestFailure(err)
      }
    })
  },

  // The task:update of the reset that follows a comment deletion reloads a
  // task without its last comment.
  'comment:delete': eventData => {
    store.dispatch('cancelPublication', { commentId: eventData.comment_id })
    store
      .dispatch('reloadTaskLastComment', {
        commentId: eventData.comment_id,
        taskId: eventData.task_id
      })
      .catch(errors.logRequestFailure)
  },

  'task:update': eventData => {
    if (getHeldTask(eventData.task_id)) onTaskUpdate(eventData.task_id)
  },

  'task:update-casting-stats': eventData => {
    const task = taskMap.value.get(eventData.task_id)
    if (task) {
      store.commit('UPDATE_TASK', {
        task,
        nbAssetsReady: eventData.nb_assets_ready
      })
    }
  },

  'episode:casting-update': eventData => {
    const episode = episodeMap.get(eventData.episode_id)
    if (episode) {
      store.commit('UPDATE_EPISODE', {
        id: episode.id,
        nb_entities_out: eventData.nb_entities_out
      })
    }
  },

  'shot:casting-update': eventData => {
    const shot = shotMap.get(eventData.shot_id)
    if (shot) {
      store.commit('UPDATE_SHOT', {
        id: shot.id,
        nb_entities_out: eventData.nb_entities_out
      })
    }
  },

  'metadata-descriptor:new': onMetadataDescriptorChange,

  'metadata-descriptor:update': onMetadataDescriptorChange,

  'metadata-descriptor:delete': eventData => {
    store.dispatch('dropMetadataDescriptor', {
      productionId: eventData.project_id,
      descriptorId: eventData.metadata_descriptor_id
    })
  },

  'organisation:update': () => {
    store.dispatch('getOrganisation').catch(errors.logRequestFailure)
  },

  'closure:new': reloadClosures,

  'closure:update': reloadClosures,

  'closure:delete': reloadClosures
}

// Bind before the child views mount, since Main connects the socket from its
// own mounted hook. App is the root component and never unmounts, so these
// listeners need no teardown.
Object.entries(socketEvents).forEach(([event, handler]) =>
  socket.on(event, handler)
)

// Watchers
// --------------------------------------------------------------------------

// Before the immediate watcher below, so the first frame has the theme.
applyStartupTheme()

watch(
  isDarkTheme,
  () => {
    const background = isDarkTheme.value ? '#292a32' : '#FFF'
    document.documentElement.style.background = background
    document.body.style.background = background
  },
  { immediate: true }
)

watch(
  pageLocaleCode,
  () => {
    document.documentElement.lang = pageLocaleCode.value
  },
  { immediate: true }
)

// A production whose columns changed while off screen reads them again.
watch(
  () => currentProduction.value?.id,
  productionId => {
    if (productionId) {
      store
        .dispatch('loadStaleMetadataDescriptors', productionId)
        .catch(errors.logRequestFailure)
    }
  }
)

// The production stays when a guard or the Profile page applies English.
watch(
  [currentProduction, i18n.global.locale],
  () => {
    if (localeCode.value !== 'en') return
    const variant = currentProduction.value?.production_style
    if (['nft', 'video-game'].includes(variant)) {
      i18n.global.fallbackWarn = false
      i18n.global.locale.value = `en_${variant}`
    } else {
      i18n.global.fallbackWarn = true
      i18n.global.locale.value = 'en'
    }
  },
  { immediate: true }
)

// The route guards set the context of Sentry on entering the app: a role
// changed since (person:update reloads the user in place) would leave the
// events with a stale role tag. A login is left to the guards.
watch(
  () => user.value?.role,
  (role, formerRole) => {
    if (role && formerRole) {
      sentry.setContext(store.getters.organisation, user.value)
    }
  }
)

watch([() => user.value?.id, () => route.name], checkKeptLogin)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(async () => {
  // The read of the session leaves with the one of the settings: a login of
  // another tab can come before them.
  setupAuthChannel()
  const config = await store.dispatch('setMainConfig')
  lang.applyStudioLocale(config.default_locale)
  setupDarkTheme(config)
  setupCrisp(config)
  setupSentry(config)
})
</script>

<style lang="scss" src="@/styles/app.scss"></style>
<style lang="scss" src="@/styles/skeleton.scss"></style>
