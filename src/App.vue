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
    store.commit('UNASSIGN_TASKS', taskIds)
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
// else, every comment but those of clients. Older Zou versions leave the
// author and the flag out of the events, and Zou reads a null flag as false.
const isUnreadableComment = eventData => {
  if (!('person_id' in eventData) || user.value.role === 'admin') return false
  const projectId = eventData.project_id
  const role = store.getters.currentUserRoleForProduction(projectId)
  if (['manager', 'supervisor'].includes(role)) return false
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

const setupAuthChannel = () => {
  const channel = auth.getBroadcastChannel()
  if (!channel) return
  channel.onmessage = async event => {
    // A shared playlist tab has no session to purge, and the redirect would
    // carry its share token to the login page, where Crisp loads.
    if (
      route.name !== 'login' &&
      !isSharedPlaylistPage() &&
      event.data === 'logout'
    ) {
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

  'project:delete': eventData => {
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
    const task = taskMap.value.get(eventData.task_id)
    if (task) {
      store.commit('DELETE_TASK_END', task)
    }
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

  'person:new': eventData => {
    if (!personMap.value.get(eventData.person_id)) {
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
    if (personMap.value.get(eventData.person_id)) {
      store
        .dispatch('loadPerson', eventData.person_id)
        .catch(errors.logRequestFailure)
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
  }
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
    const background = isDarkTheme.value ? '#36393F' : '#FFF'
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

// Lifecycle
// --------------------------------------------------------------------------

onMounted(async () => {
  const config = await store.dispatch('setMainConfig')
  lang.applyStudioLocale(config.default_locale)
  setupDarkTheme(config)
  setupCrisp(config)
  setupSentry(config)
  setupAuthChannel()
})
</script>

<style lang="scss">
:focus {
  outline: none;
}
// Keyboard navigation must stay visible even though mouse focus is
// outline-free above.
:focus-visible {
  outline: 2px solid var(--text-selected);
  outline-offset: 1px;
}
// useModal focuses the dialog itself when it opens: a frame around the
// whole dialog would only be noise.
.modal:focus,
.modal-content:focus {
  outline: none;
}
::-moz-focus-inner {
  border: 0;
}

@font-face {
  font-family: Lato;
  font-style: normal;
  font-weight: 400;
  src: url('/fonts/Lato.woff2') format('woff2');
}

html {
  height: 100%;
  overflow-y: auto;
}

body {
  height: 100%;
  min-height: 100%;
  width: 100%;
  background: #eee;
  overflow: auto;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  border: 0;
}

.dark {
  .hero {
    background-color: $dark-grey;
  }

  .input,
  select,
  textarea,
  .page,
  .loading-info,
  .side-column {
    background: #36393f;
    color: $white-grey;
  }

  textarea.input:focus {
    border-color: $green;
  }

  strong {
    color: white;
  }

  code {
    background: $dark-grey;
    border-color: black;
    color: $white-grey;
  }

  textarea[disabled] {
    background: #36393f;
    color: #bbb;
    border-color: #25282e;
  }

  select,
  textarea,
  .input {
    border-color: #25282e;
  }

  .select::after {
    border-color: #00b242;
  }

  .is-top select {
    background-color: #222427;
  }

  .title,
  .subtitle {
    color: $white-grey;
  }

  label.label {
    color: $white-grey;
  }

  .box .title,
  .box {
    background: #3d4048;
    color: $white-grey;
  }

  .button.is-link {
    background: transparent;
    border-color: transparent;
    color: #dddddd;
  }

  .is-link:hover {
    color: #dddddd;
    background: #5e6169;
  }

  .button {
    background: #4e5159;
    border-color: #25282e;
    color: $white-grey;
  }

  .button.is-danger {
    background: #ff2b56;
  }

  .main-button {
    background: #00b242;
  }

  .add-comment .select select {
    background: #4e5159;
  }

  .hero .box h1.title {
    color: #ddd;
  }

  .splitted-table {
    border-left: 1px solid #36393f;

    tr {
      border-right: 1px solid #25282e;
      border-left: 1px solid #25282e;
    }

    thead tr {
      border-right: 1px solid transparent;
      border-left: 1px solid transparent;
    }

    thead tr a {
      color: #7a7a7a;
    }

    .table-body {
      padding-top: 1em;
      position: relative;
      z-index: 1;
    }

    tbody {
      border-bottom: 1px solid #25282e;
    }

    tbody tr:first-child {
      border-top: 0;
      background: transparent;
    }

    .empty-line {
      border: 0;
    }

    .empty-line td {
      border-color: #36393f;
      background: #36393f;
      border: 0;
    }
  }

  .search-input {
    border-color: #888;
  }

  .erase-search .tag {
    background-color: #999;
    color: #333;
  }

  .erase-search .tag:hover {
    background-color: #ccc;
  }

  .search-queries .tag {
    color: #eee;
    background-color: #5e6169;
  }

  .message {
    background: $dark-grey;
    .message-body {
      border-left: 5px solid $dark-grey-lightest;
      color: $white-grey;
    }
  }

  .hero .control .icon {
    color: #555;
  }

  h2 {
    border-bottom: 1px solid $grey;
  }
} // End dark theme

.hidden {
  display: none !important;
}

@mixin visually-hidden {
  border: 0 !important;
  clip: rect(1px, 1px, 1px, 1px) !important;
  -webkit-clip-path: inset(50%) !important;
  clip-path: inset(50%) !important;
  height: 1px !important;
  margin: -1px !important;
  overflow: hidden !important;
  padding: 0 !important;
  position: absolute !important;
  width: 1px !important;
  white-space: nowrap !important;
}

.visuallyhidden {
  @include visually-hidden;
}

// Hidden on touch screens like is-hidden-touch, but still read by screen
// readers: the text of a responsive button stays its name there.
@media screen and (max-width: 999px) {
  .visuallyhidden-touch {
    @include visually-hidden;
  }
}

.page {
  padding: 0.5em 2em;
  padding-top: 70px;
  background: white;
  height: 100vh;
}

// On a tablet every page takes the side margins of the panel layout.
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .page {
    padding-left: 1em;
    padding-right: 1em;
  }

  // A tablet has no room for the first column of the desktop: a table
  // marked datatable--tablet-name narrows it. (.datatable: one class more
  // than the scoped width of the list)
  .datatable.datatable--tablet-name th.name,
  .datatable.datatable--tablet-name td.name {
    min-width: 200px;
    width: 200px;
  }
}

// A cell with an inline editor keeps its value beside it, as a .value: the
// .editor of an .editing cell stands in for it, except on the read-only
// cards of a phone (see the card layout below).
.datatable--cards .editing .value {
  display: none;
}

// The margins of the panel layout on a phone, where room is short: 0.5em on
// the sides and under the topbar.
// (a .fixed-page keeps its top padding, set further down: what it holds
// first brings the 0.5em)
@media screen and (max-width: 768px) {
  .page {
    padding: calc(60px + 0.5em) 0.5em 0.5em;
  }

  // the header of the list above it carries the gap
  .page.fixed-page > .data-list {
    margin-top: 0;
  }
}

th.actions {
  min-width: 160px;
}

td.actions {
  min-width: 160px;
}

ul {
  list-style-type: disc;
  margin-left: 1em;
}

h2 {
  border-bottom: 1px solid var(--border);
  color: var(--text);
  font-size: 1.3em;
  font-weight: 500;
  margin-top: 2em;
  margin-bottom: 1em;
  text-transform: uppercase;
}

.hero {
  background-color: #f3f3f3;
}

.avatar {
  border-radius: 50%;
  color: $white;
  overflow: hidden;

  a,
  a:hover {
    color: inherit;
  }

  img {
    border-radius: 50%;
    width: 40px;
    height: 40px;
    margin-right: 0;
  }

  &.bot::after {
    content: 'bot';
    color: $white;
    position: absolute;
    bottom: -4px;
    font-size: 10px;
    line-height: 10px;
    padding: 1px 4px;
    background-color: $grey-strong;
    border: 1px solid $white;
    border-radius: 3px;
    white-space: nowrap;
  }
}

.mention,
.mention:hover {
  color: $blue;
}

.tags {
  .tag {
    background: var(--background-tag);
    color: var(--text);

    a {
      color: var(--text);
    }

    .action {
      cursor: pointer;
      background: $light-grey;
      color: white;

      .dark & {
        background: $dark-grey;
      }

      &:hover {
        background: $dark-grey-lighter;
      }
    }
  }
}

.timecode {
  border: 1px solid $blue;
  border-radius: 5px;
  color: $blue;
  cursor: pointer;
  font-size: 0.9em;
  padding: 3px 4px;

  &:hover {
    border-color: $blue-light;
    color: $blue-light;
  }
}

.th-project {
  width: 30px;
  border-radius: 50%;
}

.grey-background {
  background-color: #cfcfcf;
}

td strong {
  font-size: 1.2em;
}

tr .actions p {
  margin-bottom: 0;
}

tr td.actions button,
tr td.actions a {
  visibility: hidden;
  color: #999;
}

tr th.actions a {
  color: #999;
}

tr:hover .actions button,
tr:hover .actions a {
  visibility: visible;
}
tr:hover .actions.datatable-row-footer {
  position: sticky;
  right: 0;
}

a {
  color: #999;
}

a:hover {
  color: #999;
}

abbr {
  text-decoration: none;
  border-bottom: 1px dotted $light-grey;
  cursor: help;

  &:hover {
    border-bottom-color: $dark-grey;
  }
}

// Bulma paints inline code in its red, which reads as an error.
code {
  color: inherit;
}

.info {
  margin-top: 1em;
  font-size: 1.4em;
}

.canceled td:not(.actions),
.canceled th,
.canceled {
  text-decoration: line-through;
  opacity: 0.7;

  div span:first-child {
    text-decoration: line-through;
  }
}

.field {
  margin-bottom: 2em;
}

.pa0 {
  padding: 0;
}

.pa02 {
  padding: 0.2em;
}

.pa03 {
  padding: 0.3em;
}

.pa05 {
  padding: 0.5em;
}

.pa1 {
  padding: 1em;
}

.pb0 {
  padding-bottom: 0;
}

.pb1 {
  padding-bottom: 1em;
}

.pt0 {
  padding-top: 0;
}

.mauto {
  margin: auto;
}

.ml05 {
  margin-left: 0.5em;
}

.ml1 {
  margin-left: 1em;
}

.mr0 {
  margin-right: 0;
}

.mr05 {
  margin-right: 0.5em;
}

.mr1 {
  margin-right: 1em;
}

.mt05 {
  margin-top: 0.5em;
}

.mt1 {
  margin-top: 1em;
}

.mt15 {
  margin-top: 1.5em;
}

.mt2 {
  margin-top: 2em;
}

.mb0 {
  margin-bottom: 0;
}

.mb05 {
  margin-bottom: 0.5em;
}

.mb1 {
  margin-bottom: 1em;
}

.mb2 {
  margin-bottom: 2em;
}

.filler {
  flex: 1;
}

.nowrap {
  white-space: nowrap;
}

.z300 {
  z-index: $z-tooltip;
}

label.label {
  color: $grey;
  text-transform: uppercase;
  font-size: 0.8em;
  letter-spacing: 1px;
  margin-left: 2px;
}

.subtitle {
  color: $grey;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

input.input {
  padding: 1em;
  height: 3em;
}

.select select {
  border-radius: 10px;

  .datatable & {
    border-radius: 3px;
  }
}

.select select:hover,
.select select:active,
.select select:focus,
input.input:focus {
  border-color: $green;
  outline: none;
}

.button,
.button.is-small {
  border-radius: 2em;
}

.button:focus {
  box-shadow: none;
}

.button.is-primary {
  border-radius: 2px;
  background: #00b242;
}

.button.is-primary:hover {
  background: #67be4b;
}

.big-button {
  border-radius: 2em;
  font-weight: bold;
  background: #00b242;
  border-color: #00b242;
  color: white;
  font-size: 1.3em;
  max-width: 280px;
  margin: 1em auto;
}

.big-button:hover {
  color: white;
  background: #67be4b;
}

input[type='checkbox']:not([disabled]) {
  cursor: pointer;
}

textarea.input {
  border-radius: 10px;
}

textarea.input:focus {
  border-color: $green;
}

.error {
  color: #ff1f4b;
}

.success {
  color: #00b242;
}

.strong {
  font-weight: bold;
}

.pull-right {
  float: right;
}

.footer-info {
  font-style: italic;
}

.container {
  max-width: 400px;
  color: #4a4a4a;
}

.button {
  border-radius: 10px;
  padding: 0 10px;

  &:hover {
    border: 1px solid var(--text);
  }
}

.button .icon {
  min-height: 18px;
  min-width: 18px;
  max-height: 18px;
}

.preview-player .button .icon,
.playlist-player .button .icon {
  min-height: 14px;
  min-width: 14px;
  max-height: 14px;
}

.main-button {
  border-radius: 5px;
  min-height: 2.6em;
  color: white;
  border-color: #5e60ba;
  padding: 12px 12px 12px 12px;
  margin: 0.3em 0 0 0;
  font-size: 1.4em;
  font-weight: 500;
  letter-spacing: 1px;
  background: #00b242;
  color: #fff;
  border: 0;
  transition: all 0.15s ease;
  width: 100%;
  display: block;
  text-align: center;
}

.main-button:hover {
  background: #67be4b;
  color: #fff;
}

.main-button:focus {
  outline: 0;
}

.modal-content {
  max-height: calc(100vh - 140px);
  .box {
    border-radius: 0.5em;
    padding: 2.8em 3em 3em 3em;

    h2.title {
      font-family: Lato;
      font-weight: 400;
      font-size: 3em;
      margin-top: 0;
      padding-top: 0;
      margin-bottom: 1em;
      text-transform: capitalize;
      border: 0;
    }

    .button {
      border-radius: 10px;
    }
  }
}

@media screen and (max-width: 768px) {
  // Centred on the screen; the max height keeps a tall dialog clear of
  // the 60px topbar, since centring then leaves 70px above it.
  .modal-content {
    margin: 0 0.5em;
    max-height: calc(100vh - 140px);

    .box {
      padding: 1em;

      h2.title {
        font-size: 1.5em;
        margin-bottom: 0.5em;
      }
    }
  }
}

.hero .box {
  margin-top: 30%;
  padding: 3em 2em 2em 2em;
  border-radius: 2px;
  box-shadow:
    rgba(0, 0, 0, 0.14902) 0 1px 1px 0,
    rgba(0, 0, 0, 0.09804) 0 1px 2px 0;
}

.box h1.title {
  color: #6a6a6a;
  font-weight: 500;
  font-size: 1.4em;
  line-height: 1.6em;
}

.hero .box .field {
  margin-bottom: 1em;
}

.hero .box .input {
  height: 2.4em;
}

.hero .box .input:focus {
  border: 1px solid #00b242;
}

.button .icon.is-small:first-child:last-child {
  margin-right: 0;
}

.actions .button .icon.is-small.icon-only:first-child:last-child {
  margin-right: 0;
}

.actions .button .icon.is-small:first-child:last-child {
  margin-right: 0;
}

.button .icon.is-small {
  height: 1.1rem;
  line-height: 1.1rem;
  width: 1.1rem;
}

.button.highlighted {
  background: #00b242;
  color: white;
}

.search-input {
  border: 0;
  box-shadow: none;
  border-radius: 0;
}

.query-list {
  margin-bottom: 2em;
  margin-left: 1em;
  max-width: 95%;
}

.fixed-page {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  padding-top: 60px;

  min-height: 0;
}

// a landscape phone gets the 44px topbar (see Topbar.vue)
@media screen and (max-height: 500px) and (orientation: landscape) {
  .fixed-page {
    padding-top: 44px;
  }

  .page {
    padding-top: 54px;
  }
}

.page-header {
  margin-top: 2em;
  margin-bottom: 0;
}

.data-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin-top: 2em;
}

.table td {
  vertical-align: middle;
}

.table td.metadata-descriptor {
  word-wrap: anywhere;
}

.table-header-wrapper {
  overflow: hidden;
}

.table-header {
  display: block;
  width: 100%;
  margin-bottom: 0;
  flex-wrap: wrap;
  position: relative;

  thead th {
    border-width: 0 0 1px;
    font-size: 0.9em;

    &.metadata-descriptor,
    &.validation-cell {
      .descriptor-name,
      .validation-name {
        flex: 1;
      }
    }
  }

  th.actions {
    width: 100%;
  }

  th:hover .header-icon {
    visibility: visible;
  }

  .header-icon {
    visibility: hidden;
  }
}

.table-body {
  flex: 1;
  overflow: auto;
  min-height: 1px;
  border-radius: 10px;
}

.table {
  margin-bottom: 0;
}

.table-info {
  margin-top: 1em;
}

.table-body .table tr:hover {
  background: $light-purple;
}

.table tr.type-header {
  border: 1px solid transparent;
  font-size: 1.1em;
}

.table tr.type-header:hover {
  background: transparent;
}

.table tr.type-header td {
  font-weight: bold;
  padding-left: 0.3em;
}

.splitted-table tbody tr {
  border-right: 1px solid #ccc;
  border-left: 1px solid #ccc;
}

.splitted-table thead tr {
  border-right: 1px solid transparent;
  border-left: 1px solid transparent;
}

.splitted-table thead tr a {
  color: #7a7a7a;
}

.splitted-table .table-body {
  padding-top: 1em;
  position: relative;
  z-index: 1;
}

.splitted-table tbody tr:first-child {
  color: #999;
  text-transform: uppercase;
}

.splitted-table tbody:last-child .empty-line:last-child {
  border: 0;
}

.splitted-table tbody {
  border-bottom: 1px solid #ccc;
}

.splitted-table {
  margin-top: 1em;
}

.table-body {
  position: relative;
  z-index: 1;
}

tbody:last-child .empty-line:last-child {
  border: 0;
}

.table-body .table .empty-line {
  background: inherit;
}

.table-header-wrapper {
  position: relative;
}

.table th {
  vertical-align: middle;
}

.datatable-wrapper {
  overflow: auto;
  margin-bottom: 1rem;
}

.datatable {
  position: relative;
  overflow-x: auto;
  white-space: nowrap;
  text-align: left;
  border-collapse: separate;
  min-width: calc(100% - 1px);
  width: auto;

  th {
    position: sticky;
  }

  th.number-cell,
  td.number-cell {
    text-align: right;
    input {
      text-align: right;
    }
  }

  .datatable-row {
    .thumbnail-wrapper,
    .thumbnail-picture,
    .thumbnail-picture.thumbnail-empty {
      margin: 0 0.35rem 0 0;
    }
    &:first-child {
      border-bottom-left-radius: 10px;
      border-bottom-right-radius: 10px;
    }

    .thumbnail-wrapper {
      .thumbnail-picture {
        margin: 0;
      }
    }

    td {
      border-top: 1px solid var(--border);
      border-left: 1px solid var(--border);
    }

    td.end-cell,
    td.actions {
      border-left: 1px solid transparent;
    }

    &:last-child {
      border-bottom-left-radius: 10px;
      border-bottom-right-radius: 10px;
      td:first-child {
        border-bottom-left-radius: 10px;
      }
      td:last-child {
        border-bottom-right-radius: 10px;
      }
    }
  }

  &.no-header {
    .datatable-row {
      &:first-child {
        td:first-child {
          border-top-left-radius: 10px;
        }
        td:last-child {
          border-top-right-radius: 10px;
        }
      }
    }
  }

  &.multi-section {
    .datatable-row {
      &:nth-child(2) {
        th:first-child {
          border-top-left-radius: 10px;
        }
        td:first-child {
          border-top-left-radius: 10px;
        }
        td:last-child {
          border-top-right-radius: 10px;
        }
      }
      &:last-child {
        th:first-child {
          border-bottom-left-radius: 10px;
        }
        td:last-child {
          border-bottom-right-radius: 10px;
        }
      }
    }
  }
}

.datatable-head {
  th {
    background-color: var(--background);
    border-bottom: 1px solid var(--border);
    padding: 0.5rem 0.75rem;
    color: var(--text-alt);
    font-size: 0.8rem;
    letter-spacing: 1px;
    text-transform: uppercase;
    top: 0;
    vertical-align: middle;
    z-index: 2;

    a {
      color: var(--text-alt);
    }

    span.dot {
      margin-right: 7px;
    }

    &:hover .header-icon {
      visibility: visible;
    }

    .descriptor-name {
      margin-right: 0;
    }
  }

  .validation-cell,
  .hidden-validation-cell {
    padding: 0;
    background-color: var(--background);
  }

  .validation-content {
    padding: 0.5rem 0.75rem;
    height: 38px;
  }
  .hidden-validation-cell {
    .validation-content {
      padding: 0.5rem 0.3rem;
    }
    .datatable-dropdown {
      display: none;
    }
    .header-icon {
      margin: 0 auto;
    }

    &:hover {
      .department-dot {
        display: none;
      }
      .validation-content {
        padding-left: 2px;
      }
    }
  }

  .datatable-row-header {
    z-index: 4;
  }
  .header-icon {
    visibility: hidden;
  }
}

.datatable th .field-header .flexrow-item:first-child {
  flex: 1;
}

.datatable th .asset-field-menu-button {
  align-items: center;
  background: var(--background-alt);
  border-radius: 50%;
  display: inline-flex;
  flex: 0 0 16px;
  height: 16px;
  justify-content: center;
  padding: 1px;
  width: 16px;
}

.datatable th .add-metadata-button {
  margin-left: 0.3em;
}

// width: 0 + flex: 1 forces the link to size from flex space (not content), so the column can be resized smaller than the longest name.
// :not(.thumbnail-wrapper, .avatar) excludes the EntityThumbnail anchor and PeopleAvatar which are also direct children of .flexrow.
.datatable th.name .flexrow > a:not(.thumbnail-wrapper, .avatar),
.datatable td.name .flexrow > a:not(.thumbnail-wrapper, .avatar) {
  flex: 1;
  width: 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.datatable-dropdown {
  flex-grow: 1;
}

.datatable-row {
  user-select: none;
  &,
  & .datatable-row-header {
    background-color: var(--background);
  }

  &:nth-child(even),
  &:nth-child(even) .datatable-row-header {
    background-color: var(--background-alt);
  }

  &:hover,
  &:hover .datatable-row-header,
  &:hover .datatable-row-footer {
    background-color: var(--background-hover);
  }

  &:last-child th,
  &:last-child td {
    border-bottom: 1px solid var(--border);
  }

  &:last-child {
    background: transparent !important;

    td,
    .datatable-row-header,
    .validation-cell,
    .hidden-validation-cell {
      background-color: var(--background);
    }

    &:nth-child(even) td,
    &:nth-child(even) .datatable-row-header,
    &:nth-child(even) .validation-cell,
    &:nth-child(even) .hidden-validation-cell {
      background-color: var(--background-alt);
    }

    &:hover td,
    &:hover .datatable-row-header,
    &:hover .datatable-row-footer {
      background-color: var(--background-hover);
    }

    &.datatable-row--selectable:hover td,
    &.datatable-row--selectable:hover .datatable-row-header,
    &.datatable-row--selectable:hover .datatable-row-footer {
      background-color: var(--background-selectable);
    }

    &.selected td,
    &.selected .datatable-row-header,
    &.selected:hover td,
    &.selected:hover .datatable-row-header,
    &.selected:hover .datatable-row-footer {
      background-color: var(--background-selected);
    }

    td:first-child,
    td:first-child.datatable-row-header {
      border-bottom-left-radius: 10px;
    }

    td:last-child,
    td:last-child.datatable-row-footer {
      border-bottom-right-radius: 10px;
    }
  }

  &.datatable-row--selectable {
    cursor: pointer;

    &:hover,
    &:hover .datatable-row-header,
    &:hover .datatable-row-footer {
      background: var(--background-selectable);
    }
  }

  &.datatable-row.selected {
    &,
    & .datatable-row-header,
    &:hover,
    &:hover .datatable-row-header--no-bd,
    &:hover .datatable-row-header,
    &:hover .datatable-row-footer {
      background-color: var(--background-selected);
    }
  }

  th,
  td {
    box-sizing: border-box;
    border-top: 1px solid var(--border);
    padding: 0.5rem 0.75rem;
    vertical-align: middle;
    color: var(--text);

    &:first-child {
      border-left: 1px solid var(--border);
    }

    &:last-child {
      border-right: 1px solid var(--border);
    }
  }
  td {
    white-space: normal;
  }
  .hidden-validation-cell {
    min-width: 30px;
    max-width: 30px;
    width: 30px;
    padding: 0.3rem;
  }

  .numeric-cell {
    min-width: 80px;
    max-width: 80px;
    width: 80px;
  }

  .input.stylehidden {
    border-color: transparent;
    background-color: transparent;
    box-shadow: none;
  }

  th.metadata-descriptor {
    padding: 0;
  }

  td.metadata-descriptor {
    padding: 0;
    position: relative;
    vertical-align: top;

    &.datatable-row-header {
      position: sticky;
    }
  }
}

.multi-section .datatable-row {
  &:nth-child(odd),
  &:nth-child(odd) .datatable-row-header {
    background-color: var(--background-alt);
  }

  &:nth-child(even),
  &:nth-child(even) .datatable-row-header {
    background-color: var(--background);
  }

  &:hover,
  &:hover .datatable-row-header {
    background: var(--background-hover);
  }

  &:last-child:nth-child(odd) td,
  &:last-child:nth-child(odd) .datatable-row-header {
    background-color: var(--background-alt);
  }

  &:last-child:nth-child(even) td,
  &:last-child:nth-child(even) .datatable-row-header {
    background-color: var(--background);
  }
}

.datatable-row-header {
  position: sticky;
  left: 0;
  z-index: 1;
  border-right: 1px solid rgba(var(--border-rgb), 0.5);

  &::after {
    content: '';
    display: block;
    position: absolute;
    left: calc(100% + 1px);
    top: 0;
    bottom: 0;
    width: 0.75rem;
    background: linear-gradient(
      90deg,
      rgba(var(--border-rgb), 0.4) 0%,
      rgba(var(--border-rgb), 0.3) 20%,
      rgba(var(--border-rgb), 0.2) 50%,
      rgba(var(--border-rgb), 0) 100%
    );
  }
  .datatable-type-header & {
    border-right: 0;

    &::after {
      display: none;
    }
  }
}

.datatable-row-header--nobd {
  border-right: 0;

  &::after {
    display: none;
  }
}

.datatable-type-header {
  border-bottom: 1px solid var(--background);

  th {
    padding: 1.5rem 0 0.5rem;
    left: 0;

    span,
    div {
      display: inline-block;
      text-indent: 0.3rem;
      font-size: 1.1em;
      color: var(--text);
    }
  }
}

.datatable tbody:first-of-type .datatable-type-header th::before {
  display: none;
}

th .input-editor,
td .input-editor {
  background: transparent;
  border: 1px solid transparent;
  color: $grey-strong;
  height: 100%;
  padding: 0.5rem;
  width: 100%;
  z-index: 100;

  &:active,
  &:focus,
  &:hover {
    background: transparent;
    background: white;
  }

  &:active,
  &:focus {
    border: 1px solid $green;
  }

  &:hover {
    border: 1px solid $light-green;
  }

  &:invalid,
  &.error {
    color: $red;
  }
}

.dark {
  th .input-editor,
  td .select select,
  td .input-editor {
    color: $white;

    option {
      background: $dark-grey-light;
      color: $white;
    }

    &:focus,
    &:active,
    &:hover {
      background: $dark-grey-light;
    }
  }
}

td.frames,
td.framein,
td.frameout,
td.max-retakes,
td.resolution,
td.fps {
  height: 3.1rem;
  padding: 0;
}

.resizable {
  th {
    .resizable-knob {
      position: absolute;
      right: 0;
      top: 0;
      bottom: 0;
      width: 0.3rem;
      background: transparent;
      cursor: col-resize;
    }
    &:hover .resizable-knob {
      background: var(--border);
    }
  }
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
}

@mixin ellipsis-line-clamp($lines) {
  display: -webkit-box;
  -webkit-line-clamp: $lines;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ellipsis-2-lines {
  @include ellipsis-line-clamp(2);
}
.ellipsis-3-lines {
  @include ellipsis-line-clamp(3);
}
.ellipsis-4-lines {
  @include ellipsis-line-clamp(4);
}

.header-icon {
  min-width: 15px;
}

.flexrow {
  display: flex;
  align-items: center;
}

.flexrow-reverse {
  flex-direction: row-reverse;
}

.flexrow-item {
  margin-right: 1rem;

  &.no-margin {
    margin-right: 0;
  }

  &.mr02 {
    margin-right: 0.2em;
  }
}

.flexcolumn {
  display: flex;
  flex-direction: column;
}

.flexcolumn-item {
  width: 100%;
}

.flexrow-item:last-child {
  margin-right: 0;
}

.pointer {
  cursor: pointer;
}

.menu-mask {
  position: fixed;
  background: blue;
  z-index: 100;
  top: 0;
  left: 0;
  opacity: 0;
  overflow: hidden;
  background-color: #000;
  width: 100%;
  height: 100%;
}

.button:focus,
.button:active {
  border-color: #666;
}

.combobox {
  border-radius: 10px;
}

.thumbnail-picture {
  border: 1px solid #ccc;
}

.modal-content {
  .button {
    margin-left: 0.5em;
  }

  h2 {
    margin-bottom: 0;
    border-bottom: 0;
  }
}

.modal-content label.button {
  margin-left: 0;
}

.modal-content .box p.text {
  margin-bottom: 1em;
}

.modal-content p.is-danger {
  color: $red;
  font-style: italic;
  margin-bottom: 2em;
}

.selectable {
  user-select: text;
}

.unselectable {
  user-select: none;
}

.columns {
  display: flex;
  flex-direction: row;
  padding: 0;
  margin: 0;
}

.columns:last-child {
  margin: 0;
}

.column {
  overflow-y: auto;
  padding: 0;
}

.content {
  ul {
    margin: 0;
  }

  .comment-text img {
    max-height: 1em;
  }

  .comment-text ul {
    margin-left: 1em;
  }

  blockquote {
    background: var(--background-tag);
    border-left: 0.4em solid var(--background-hover);
  }

  table tr:hover {
    background: var(--background-hover);
  }

  table thead th {
    color: inherit;
  }
}

.playlist-column .video-player-box .video-js {
  margin: auto;
}

// underline look shared by every tab bar (RouteTabs, RouteSectionTabs and
// the raw Bulma markup pages): plain labels sitting on a hairline, the
// active one marked by a 2px rule, so the bar reads as text anchored to its
// content rather than as a row of buttons
.tabs {
  ul {
    border-bottom: 1px solid var(--border-alt);
  }

  li a {
    border-bottom: 2px solid transparent;
    color: var(--text);
    margin-bottom: -1px;
    padding: 0.5em 0.9em;
    transition: color 0.15s ease;

    &:hover {
      border-bottom-color: transparent;
      color: var(--text-strong);
    }
  }

  li.is-active a {
    border-bottom-color: var(--text-selected);
    color: var(--text-strong);
    font-weight: 600;

    &:hover {
      border-bottom-color: var(--text-selected);
    }
  }
}

.page .columns:last-child {
  margin-bottom: 1em;
}

.side-column {
  background: white;
  margin-top: 60px;
  max-width: 400px;
  width: 400px;
}

.left-side-column {
  width: 300px;
  max-width: 300px;
}

// The backdrop of a side panel that slides over its page as a drawer, on a
// tablet (side-drawer in PanelLayout): it catches the taps outside the
// drawer, to close it. On a phone the panel is a sheet in place of the page.
.drawer-backdrop {
  display: none;
}

@media (min-width: 769px) and (max-width: 1024px) {
  .drawer-backdrop {
    background: rgba(0, 0, 0, 0.4);
    bottom: 0;
    display: block;
    left: 0;
    opacity: 0;
    pointer-events: none;
    position: fixed;
    right: 0;
    top: 0;
    transition: opacity 0.25s ease;
    z-index: 249;

    &.is-open {
      opacity: 1;
      pointer-events: auto;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .drawer-backdrop {
    transition: none;
  }
}

.empty-list {
  margin-top: 2em;
  font-size: 1.5em;
}

.list-error {
  background-color: $red;
  border-radius: 0.5em;
  color: white;
  font-size: 1.1em;
  font-weight: bold;
  margin: auto;
  padding: 1em 2em;
}

.entity-thumbnail {
  border-radius: 0.5em;
  box-shadow: 0 0 6px var(--box-shadow);
  cursor: pointer;
  transition: transform ease 0.3s;
  max-width: 90px;

  &:hover {
    transform: scale(1.1);
  }
}

.entity-title {
  margin: 0;
  flex: 1;
  font-size: 2em;
  font-weight: 500;
  color: $grey;
}

th.validation-cell {
  &:hover {
    text-decoration: underline $light-grey;
  }
}

.tooltip {
  background: var(--background);
  border-radius: 1em;
  box-shadow: 0 0 2px 2px var(--box-shadow);
  color: var(--text);
  padding: 1em;
  z-index: 2;

  .popover-arrow {
    border-color: var(--background);
  }
}

.block {
  background: var(--background-block);
  border-radius: 1em;
  box-shadow: 0 0 6px var(--box-shadow);
  color: var(--text);
  padding: 1.5em;

  &.ready-for {
    color: var(--text);
    border-radius: 1em;
    padding: 1em;
  }
}

.asset .description-cell,
.shot .description-cell,
.description-cell .tooltip {
  h1 {
    font-weight: bold;
    font-size: 1.2em;
    margin-bottom: 1em;
    text-transform: uppercase;
  }
  strong {
    font-size: inherit;
  }
  p,
  ul {
    margin-bottom: 1em;
  }
}

.project-dates .date-input {
  width: 150px;
}

.dark .button.is-on {
  box-shadow: inset 0 0 10px #111;
  border-color: #25282e;
}

.button.is-toggle {
  transition: box-shadow ease 0.3s;
}

.button.is-toggle:active,
.button.is-toggle:focus {
  border-color: #dbdbdb;
}

.dark .button.is-toggle:active,
.dark .button.is-toggle:focus {
  border-color: #25282e;
}

.break-word {
  overflow-wrap: break-word;
  hyphens: auto;
  word-wrap: anywhere;
}

.button.is-on {
  box-shadow: inset 0 0 4px #999;
}

.break-word {
  word-wrap: break-word;
  overflow-wrap: break-word;
  hyphens: auto;
}

.status-combo {
  padding: 0.3em;
  border-radius: 10px;

  .selected-status-line,
  .status-line {
    padding: 0.4em;
  }
}

.status-combo-wrapper {
  margin: 0;

  .status-combo {
    border-top-left-radius: 2em;
    border-bottom-left-radius: 2em;
  }

  .selected-status-line {
    padding: 0.1em;
    padding-left: 0.2em;
  }
}

.theme .vue-slider-dot-tooltip-inner {
  background: $purple-strong;
  border-color: $purple-strong;
}

.dark .vue-slider-dot-tooltip-inner {
  background: $dark-purple;
  border-color: $dark-purple;
}

.c-mask {
  position: fixed;
  z-index: 204;
  top: 0;
  left: 0;
  overflow: hidden;
  width: 0;
  height: 0;
  background-color: #000;
  opacity: 0;
}

.c-mask.is-active {
  width: 100%;
  height: 100%;
}

.dark .close-button:hover {
  background: $dark-grey-lightest;
}

.close-button {
  cursor: pointer;
  display: inline-block;
  text-align: center;
  padding-top: 3px;
  width: 30px;
  height: 30px;
}

.close-button:hover {
  display: inline-block;
  background: $white-grey;
  border-radius: 50%;
}

.asset-text {
  background: var(--background-tag);
  color: var(--text);
  border-radius: 0.9em;
  cursor: default;
  font-size: 0.8em;
  margin-top: 0.1em;
  margin-bottom: 0.1em;
  padding: 0.2em 0.6em;

  .asset-text-name {
    margin-right: 0;
  }

  .modify-asset {
    background: var(--background-tag-button);
    border-radius: 0.9em;
    cursor: pointer;
    font-size: 0.7em;
    padding: 0.3em 0.5em;
    margin-left: 0.5em;
  }
}

.separator {
  margin: 0.5rem;
  &:before {
    content: '';
    border-left: 1px solid $dark-grey-lightest;
    height: 0.5rem;
  }
}

#model-viewer {
  width: 100%;
  height: 100%;
  background: black;
}

.notification .comment-text {
  p {
    margin-bottom: 1em;
    max-width: 500px;
  }
}

.warning {
  color: $orange;
}

.warning-text {
  background-color: rgba($orange, 0.2);
  border-left: 4px solid $orange;
  border-bottom-right-radius: 0.5em;
  border-top-right-radius: 0.5em;
  padding: 0.5em;
}

// Lucide Icons
.icon-1x {
  width: 1em;
  height: 1em;
}

.align-middle {
  vertical-align: middle;
}

@media screen and (max-width: 1000px) {
  .button .icon.is-small {
    margin-right: 0;
  }
}

// Day-cell theming (selected/hover/today) lives in variables.scss on the
// dp theme classes: the menu teleports to <body>, #app rules never
// reach it. Only the input below renders in place.
#app .dp--input {
  border-radius: 10px;
  height: 40px;
  width: 118px;
}

#app .range .dp--input {
  width: 190px;
}

#app .datatable .dp--input {
  border-radius: 3px;
  height: 43px;
}

// vue-date-picker's default dark border (`#2d2d2d`) is too low-contrast
// against the picker background. Bump it just enough to read as a
// border without dominating, and keep the library defaults for
// everything else (background, hover/focus stay untouched).
.dp--theme-dark {
  --dp-border-color: #3a3a3a !important;
}

#app .v3-emoji-picker.v3-color-theme-dark .v3-sticky {
  text-transform: uppercase;
  font-size: 0.8em;
  color: var(--text);
}

#app .dark .v3-emoji-picker.v3-color-theme-dark {
  background: var(--background-alt);
  border: 2px solid var(--border);
}
#app .dark .v3-emoji-picker.v3-color-theme-dark .v3-sticky {
  background: var(--background-alt);
}
#app
  .dark
  .v3-emoji-picker
  .v3-body
  .v3-body-inner
  .v3-group
  .v3-emojis
  button:hover {
  background: var(--background);
}

#app .dark .v3-emoji-picker .v3-search input {
  background: var(--background);
}

#app .v3-emoji-picker .v3-footer .v3-tone .v3-icon {
  border-radius: 50%;
}

@media (min-width: 500px) {
  .container {
    margin: 0 auto;
  }
}

@media (max-width: 500px) {
  .container {
    flex: 1;
    width: 100%;
    max-width: 100%;
    display: flex;
  }

  .box {
    margin: 0;
    width: 100%;
    min-width: 100%;
    flex: 1;
  }

  .hero {
    display: flex;
    flex-direction: column;
  }
}

/* scrollbar */
::-webkit-scrollbar {
  width: 20px;
  height: 20px;
}

::-webkit-scrollbar-track,
::-webkit-scrollbar-corner {
  background-color: transparent;
}

::-webkit-scrollbar-thumb {
  background-color: #eee;
  border-radius: 20px;
  border: 6px solid transparent;
  background-clip: content-box;
}

::-webkit-scrollbar-thumb:hover {
  background-color: #ddd;
}

::-webkit-scrollbar-thumb:active {
  background-color: #ccc;
}
.dark {
  // The element itself too: a list opened in <body> carries .dark.
  &::-webkit-scrollbar-thumb,
  ::-webkit-scrollbar-thumb {
    background-color: #46494f;
  }

  &::-webkit-scrollbar-thumb:hover,
  ::-webkit-scrollbar-thumb:hover {
    background-color: #4d5560;
  }

  &::-webkit-scrollbar-thumb:active,
  ::-webkit-scrollbar-thumb:active {
    background-color: #5e6169;
  }
  .block {
    ::-webkit-scrollbar-thumb {
      background-color: #53565e;
    }

    ::-webkit-scrollbar-thumb:hover {
      background-color: #5e6169;
    }

    ::-webkit-scrollbar-thumb:active {
      background-color: #5e6169;
    }
  }
}

// vue-at caps the suggestion list of the comment fields at 180 px and clips
// the spans of its entries: a long name ends in an ellipsis, and the thin
// chip of a task type gets a line height that fits its letters.
.atwho-view {
  .flexrow,
  .tag {
    min-width: 0;
  }

  .atwho-li .tag.thin {
    line-height: 1.2em;
  }
}

// vue-at styles the suggestion list of the comment fields for a light page
// only, its scroll bar included.
.dark .atwho-view {
  background: var(--background-alt);
  color: var(--text);

  .atwho-cur {
    background: var(--background-selected);
  }

  &::-webkit-scrollbar-track {
    background-color: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background-color: var(--scrollbar-thumb-alt);
  }
}

// Opt-in card layout for data tables on mobile. Cells carrying a data-label
// become a "label / value" line, .card-head cells stack on top as plain
// blocks, every other cell is hidden. Landscape phones, wider than 768px,
// get them too.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .datatable.datatable--cards {
    background: transparent;
    display: block;
    width: 100%;

    .datatable-head {
      display: none;
    }

    .datatable-body {
      display: block;
    }

    .datatable-row,
    .datatable-row:last-child,
    .datatable-row:hover {
      background: var(--background) !important;
      border: 1px solid var(--border);
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      margin-bottom: 0.5em;
      padding: 0.5em 1.25em 0.75em;
    }

    .datatable-row.selected {
      background: var(--background-selected) !important;
    }

    .datatable-body td {
      background: transparent !important;
      border: 0;
      display: none;
      height: auto;
      max-width: none;
      min-width: 0;
      padding: 0.25em 0;
      text-align: left;
      white-space: normal;
      width: auto;
    }

    // Head cells come first whatever their column position.
    .datatable-body td.card-head {
      display: block;
      order: -1;
      padding: 0.75em 0 1em;
    }

    // Sticky first column shadow makes no sense once rows are cards.
    .datatable-body td.datatable-row-header {
      border-right: 0;
      position: static;

      &::after {
        display: none;
      }
    }

    .datatable-body td .tag {
      margin-left: 0;
      margin-right: 0;
    }

    // the priority mark ends the status line: its margin left it 3px short
    // of the edge the values share
    .datatable-body td .priority {
      margin-right: 0;
    }

    .datatable-body td .department-name {
      padding-left: 0;
      padding-right: 0;
    }

    // ValidationCell pads its tag inline, and spaces it for stacked tags:
    // the status ends its line on the edge the values share
    .datatable-body td.status .status-wrapper {
      padding: 0 !important;
    }

    .datatable-body td.status .tag {
      margin-bottom: 0;
    }

    // read-only: the cards keep the values, and no avatar opens the menu
    // that unassigns (one class more than the hover that shows it)
    .editor,
    .datatable-body .avatar-wrapper .avatar-menu {
      display: none;
    }

    .editing .value {
      display: inline;
    }

    // PeopleNameCell sizes its avatar inline for the desktop rows.
    .datatable-body td.person .avatar,
    .datatable-body td.person .avatar img {
      font-size: 11px !important;
      height: 24px !important;
      line-height: 24px;
      width: 24px !important;
    }

    .datatable-body td[data-label] {
      align-items: center;
      display: flex;
      gap: 1em;
      justify-content: space-between;
      text-align: right;
      // a long email wraps instead of running past the edge of the values
      // (not overflow-wrap: anywhere, which Safari 14 lacks)
      word-break: break-word;

      // the label must not inherit the bold of a header cell
      &::before {
        color: var(--text-alt);
        content: attr(data-label);
        flex-shrink: 0;
        font-size: 0.8em;
        font-weight: normal;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
    }
  }

  .dark .datatable.datatable--cards .datatable-row,
  .dark .datatable.datatable--cards .datatable-row:last-child {
    background: var(--background-alt) !important;
  }

  // A card of chips, for a table of one cell per day, week or month: seven
  // chips per line, between the th.card-head on a line of its own and the
  // td.card-foot that closes the card as a full line.
  .datatable.datatable--cards.datatable--chips {
    .datatable-row {
      flex-direction: row;
      flex-wrap: wrap;
      gap: 0.25em;
      padding: 0.75em;
    }

    // the head is a th, out of the shared td rules
    .datatable-row th.card-head {
      background: transparent !important;
      border: 0;
      min-width: 0;
      padding: 0 0 0.5em;
      position: static;
      width: 100%;

      // the sticky column shadow would stick out of the card
      &::after {
        display: none;
      }
    }

    .datatable-body td[data-label] {
      border-radius: 8px;
      flex-direction: column;
      gap: 0;
      justify-content: flex-start;
      padding: 0.4em 0;
      width: calc((100% - 6 * 0.25em) / 7);

      &::before {
        font-size: 0.7em;
        letter-spacing: 0;
        line-height: 1;
        margin-bottom: 0.2em;
        text-transform: none;
      }
    }

    // the tints, restated over the transparent cells of the shared cards
    .datatable-body td.weekend {
      background-color: rgba(0, 0, 0, 0.045) !important;
    }

    .datatable-body td.today {
      background-color: rgba($green, 0.08) !important;
    }

    .datatable-body td.card-foot {
      flex-direction: row;
      justify-content: space-between;
      margin-top: 0.5em;
      order: 1;
      padding: 0.75em 0.25em 0.25em;
      position: static;
      width: 100%;

      &::before {
        font-size: 0.8em;
        letter-spacing: 0.06em;
        margin-bottom: 0;
        text-transform: uppercase;
      }
    }
  }

  .dark .datatable.datatable--chips .datatable-body td.weekend {
    background-color: rgba(0, 0, 0, 0.16) !important;
  }

  // the message of an empty list has the size of the text
  .empty-list {
    font-size: 1em;
  }
}
</style>
