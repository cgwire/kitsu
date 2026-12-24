<template>
  <div class="playlists page fixed-page dark">
    <div class="columns">
      <div
        ref="playlist-list"
        class="playlist-list-column column"
        :class="{ toggled: isListToggled, 'playlist-open': isPlaylistOpen }"
        @scroll.passive="onPlaylistListScroll"
      >
        <div class="flexrow top-section">
          <combobox-task-type
            class="flexrow-item selector mb1"
            :task-type-list="taskTypeList"
            :label="$t('playlists.filter_task_type')"
            v-model="taskTypeId"
            v-if="!isListToggled && !isCurrentUserClient"
          />
          <span class="filler" v-if="!isListToggled"></span>
          <button-simple
            class="flexrow-item list-toggle"
            :title="$t('playlists.actions.playlist_list')"
            style="flex: 0"
            :icon="isListToggled ? 'right' : 'left'"
            @click="isListToggled = !isListToggled"
          />
        </div>

        <div class="flexrow">
          <combobox
            class="flexrow-item mb2"
            :label="$t('main.sorted_by')"
            :options="sortOptions"
            locale-key-prefix="playlists.fields."
            v-model="currentSort"
            v-if="!isListToggled && !isCurrentUserClient"
          />
        </div>

        <button
          class="button new-playlist-button"
          data-tour="new-playlist"
          @click="showAddModal"
          key="new-playlist-button"
          v-if="
            currentProduction &&
            (isCurrentUserManager || isCurrentUserSupervisor) &&
            !isListToggled
          "
        >
          <plus-icon class="icon is-small" />
          {{ $t('playlists.new_playlist') }}
        </button>

        <error-text
          class="playlist-not-found"
          :text="$t('playlists.playlist_not_found')"
          v-if="errors.playlistNotFound && isPhoneWidth"
        />
        <div class="playlists" v-if="!loading.playlists">
          <router-link
            class="playlist-item"
            :class="{
              'for-client': playlist.for_client,
              selected: playlist.id === currentPlaylist.id
            }"
            :key="playlist.id"
            :to="getPlaylistPath(playlist.id)"
            v-for="playlist in playlists"
          >
            <div class="playlist-item-content">
              <div class="flexrow" v-if="!isListToggled">
                <light-entity-thumbnail
                  class="playlist-thumbnail"
                  :preview-file-id="playlist.first_preview_file_id"
                  type="previews"
                  width="64px"
                  height="36px"
                  max-width="64px"
                  max-height="36px"
                />
                <div class="playlist-infos-text">
                  <div class="playlist-name" :title="playlist.name">
                    {{ playlist.name }}
                  </div>
                  <div class="playlist-details">
                    <template v-if="taskTypeMap.get(playlist.task_type_id)">
                      <span
                        class="task-type-dot"
                        :style="{
                          background: taskTypeMap.get(playlist.task_type_id)
                            .color
                        }"
                      ></span>
                      <span
                        class="playlist-task-type"
                        :title="taskTypeMap.get(playlist.task_type_id).name"
                      >
                        {{ taskTypeMap.get(playlist.task_type_id).name }}
                      </span>
                      <span class="separator">&middot;</span>
                    </template>
                    <span class="playlist-date">
                      {{ formatDate(getSortDate(playlist)) }}
                    </span>
                    <span
                      class="tag client-tag"
                      :title="$t('playlists.client_playlist')"
                      v-if="playlist.for_client"
                    >
                      {{ $t('people.role.client') }}
                    </span>
                  </div>
                </div>
              </div>
              <div class="has-text-centered" v-else>
                <light-entity-thumbnail
                  :preview-file-id="playlist.first_preview_file_id"
                  type="previews"
                  width="38px"
                  height="30px"
                  max-width="38px"
                  max-height="30px"
                  empty-width="38px"
                  empty-height="30px"
                  :title="playlist.name"
                  v-if="playlist.first_preview_file_id"
                />
              </div>
            </div>
          </router-link>
        </div>
        <lines-loading-skeleton lead="thumbnail" :rows="6" v-else />
        <div
          class="pa1"
          v-if="playlists.length >= 20 && !loading.playlists && isMorePlaylists"
        >
          <button-simple
            :is-loading="loading.morePlaylists"
            :text="$t('main.load_more')"
            @click="onLoadMoreClicked"
          />
        </div>
        <error-text
          :text="$t('playlists.loading_error')"
          v-if="errors.playlistLoading"
        />
      </div>

      <div
        class="playlist-column no-selection recent-playlists"
        v-if="(playlists.length > 0 || isListLoading) && !isPlaylistOpen"
      >
        <error-text
          class="playlist-not-found"
          :text="$t('playlists.playlist_not_found')"
          v-if="errors.playlistNotFound && !isPhoneWidth"
        />
        <div class="flexcolumn xyz-in" xyz="fade stagger" v-if="!isListLoading">
          <router-link
            class="recent-playlist flexrow-item flexrow"
            :key="'recent-playlist-' + playlist.id"
            :to="getPlaylistPath(playlist.id)"
            v-for="playlist in playlists"
          >
            <div class="has-text-centered">
              <light-entity-thumbnail
                class="playlist-thumbnail"
                :preview-file-id="playlist.first_preview_file_id"
                type="previews"
                width="auto"
                height="auto"
                empty-height="252px"
              />
            </div>
            <div class="playlist-infos flexrow">
              <div>
                <h3>{{ playlist.name }}</h3>
                <span v-if="currentSort === 'created_at'">
                  {{ $t('playlists.created_at') }}
                  {{ formatDate(playlist.created_at) }}
                </span>
                <span v-else>
                  {{ $t('playlists.updated_at') }}
                  {{ formatDate(playlist.updated_at) }}
                </span>
              </div>
              <span class="filler"> </span>
              <div>
                <task-type-name
                  :task-type="taskTypeMap.get(playlist.task_type_id)"
                  v-if="playlist.task_type_id"
                />
              </div>
            </div>
          </router-link>
        </div>
        <div class="skeleton-fade" aria-hidden="true" v-else>
          <div
            class="recent-playlist skeleton-enter"
            :style="{ '--row-index': i - 1 }"
            :key="`recent-skeleton-${i}`"
            v-for="i in 3"
          >
            <span class="skeleton-block preview" />
            <div class="playlist-infos flexrow">
              <div>
                <span class="skeleton-block title" />
                <span class="skeleton-block date" />
              </div>
              <span class="filler"> </span>
              <span class="skeleton-block task-type" />
            </div>
          </div>
        </div>
      </div>

      <div
        class="playlist-column no-selection has-text-centered"
        v-else-if="playlists.length === 0 && !isPlaylistOpen"
      >
        <error-text
          class="playlist-not-found"
          :text="$t('playlists.playlist_not_found')"
          v-if="errors.playlistNotFound && !isPhoneWidth"
        />
        <empty-section
          class="empty-explanation"
          :icon="ListVideoIcon"
          :text="$t('playlists.no_playlist')"
          v-if="!errors.playlistLoading"
        >
          <button
            class="big button"
            data-tour="new-playlist"
            @click="showAddModal"
            key="new-playlist-button"
            v-if="
              currentProduction &&
              (isCurrentUserManager || isCurrentUserSupervisor)
            "
          >
            {{ $t('playlists.new_playlist') }}
          </button>
        </empty-section>
      </div>

      <div class="playlist-column column" v-else>
        <playlist-player
          ref="playlist-player"
          :playlist="currentPlaylist"
          :entities="currentEntitiesList"
          :is-loading="loading.playlist"
          :is-adding-entity="isAddingEntity"
          :is-adding-in-bulk="isAddingInBulk"
          :initial-share-links-count="currentShareLinksCount"
          :current-entity-type="currentEntityType"
          @edit-clicked="showEditModal"
          @show-add-entities="toggleAddEntities"
          @preview-changed="onPreviewChanged"
          @task-type-changed="onTaskTypeChanged"
          @update-to-latest-version="onUpdateToLatestVersion"
          @playlist-deleted="goFirstPlaylist"
          @remove-entity="removeEntity"
          @order-change="onOrderChange"
          @annotation-changed="onAnnotationChanged"
          @annotations-refreshed="onAnnotationsRefreshed"
          @new-entity-dropped="onNewEntityDropped"
        >
          <template #header-start>
            <router-link
              class="back-to-list"
              :aria-label="$t('main.back')"
              :title="$t('main.back')"
              :to="{ ...playlistsPath, query: allEntityQuery }"
            >
              <chevron-left-icon :size="20" />
            </router-link>
          </template>
        </playlist-player>

        <div
          data-tour="playlist-addition"
          v-if="
            (isCurrentUserManager || isCurrentUserSupervisor) &&
            isAddingEntity &&
            (!loading.playlist || isAddingInBulk)
          "
        >
          <div class="addition-header">
            <div class="flexrow">
              <page-subtitle class="flexrow-item" :text="addEntitiesText" />
              <span class="filler"></span>
              <a
                class="close-button"
                :title="$t('main.close')"
                role="button"
                tabindex="0"
                @click="toggleAddEntities"
                @keydown.enter.prevent="toggleAddEntities"
                @keydown.space.prevent="toggleAddEntities"
              >
                <x-icon />
              </a>
            </div>
            <div class="flexrow">
              <search-field
                class="flexrow-item"
                ref="search-field"
                :can-save="false"
                @change="onSearchChange"
                :placeholder="
                  $t('main.search_example', {
                    example: isAssetPlaylist
                      ? 'chars mode=wfa'
                      : 'seq01 anim=wfa'
                  })
                "
              />
              <button-simple
                class="flexrow-item"
                :title="$t('entities.build_filter.title')"
                icon="funnel"
                @click="modals.isBuildFilterDisplayed = true"
              />
              <button
                class="button flexrow-item add-sequence add-selection"
                :disabled="isAdditionLoading"
                @click="addCurrentSelection"
                v-if="isAddSearchVisible"
              >
                {{ $t('playlists.add_selection') }}
              </button>
              <span class="filler"></span>
              <template v-if="!isEpisodePlaylist">
                <button
                  class="button add-sequence"
                  :class="{ 'is-loading': loading.addDaily }"
                  :disabled="isAdditionLoading"
                  @click="addDailyPending"
                >
                  {{ $t('playlists.build_daily') }}
                </button>
                <button
                  class="button add-sequence"
                  :class="{ 'is-loading': loading.addWeekly }"
                  :disabled="isAdditionLoading"
                  @click="addAllPending"
                >
                  {{ $t('playlists.build_weekly') }}
                </button>
              </template>
              <button
                class="button add-sequence"
                :class="{ 'is-loading': loading.addAllAssets }"
                :disabled="isAdditionLoading"
                @click="addAllAssets"
                v-if="isAssetPlaylist"
              >
                {{ $t('playlists.add_all_assets') }}
              </button>
              <template v-if="isEntireAdditionOffered">
                <button
                  class="button add-sequence"
                  :class="{ 'is-loading': loading.addEpisode }"
                  :disabled="isAdditionLoading"
                  @click="addEpisodePending"
                  v-if="
                    isTVShow &&
                    !isAssetPlaylist &&
                    !isSequencePlaylist &&
                    !isEditPlaylist &&
                    !isEpisodePlaylist
                  "
                >
                  {{ $t('playlists.add_episode') }}
                </button>
                <button
                  class="button add-sequence"
                  :class="{ 'is-loading': loading.addMovie }"
                  :disabled="isAdditionLoading"
                  @click="addMovie"
                  v-else-if="
                    !isAssetPlaylist && !isEditPlaylist && !isEpisodePlaylist
                  "
                >
                  {{ $t('playlists.add_movie') }}
                </button>
              </template>
            </div>
          </div>
        </div>

        <div
          class="addition-section"
          v-if="
            (isCurrentUserManager || isCurrentUserSupervisor) &&
            isAddingEntity &&
            (!loading.playlist || isAddingInBulk)
          "
          @scroll.passive="onBodyScroll"
        >
          <cards-loading-skeleton
            class="mt2"
            key="entity-loader"
            :groups="2"
            :card-width="150"
            :lines="1"
            :preview-height="100"
            v-if="
              isShotsLoading ||
              isAssetsLoading ||
              isEditsLoading ||
              isEpisodesLoading
            "
          />
          <div ref="entity-list-content" v-else>
            <div v-if="isAssetPlaylist">
              <div
                :key="'asset-type-' + i"
                v-for="(typeAssets, i) in displayedAssetsByType"
              >
                <h2 class="entity-group-title" v-if="typeAssets.length > 0">
                  {{ typeAssets[0].asset_type_name }}
                  <button
                    class="button"
                    :disabled="isAdditionLoading"
                    @click="addAssetType(typeAssets)"
                  >
                    {{ $t('playlists.add_asset_type') }}
                  </button>
                </h2>
                <div class="addition-entities">
                  <div
                    :key="asset.id"
                    class="addition-shot"
                    :class="{
                      playlisted: currentEntitiesMap[asset.id] !== undefined
                    }"
                    draggable="true"
                    role="button"
                    tabindex="0"
                    @dragstart="onEntityDragStart($event, asset)"
                    @click.prevent="addEntityToPlaylist(asset)"
                    @keydown.enter.prevent="addEntityToPlaylist(asset)"
                    @keydown.space.prevent="addEntityToPlaylist(asset)"
                    v-for="asset in typeAssets.filter(a => !a.canceled)"
                  >
                    <div
                      class="entity-loading-spinner"
                      v-if="entityLoading[asset.id]"
                    >
                      <spinner />
                    </div>
                    <light-entity-thumbnail
                      :preview-file-id="asset.preview_file_id"
                      width="150px"
                      height="100px"
                    />
                    <span class="playlisted-shot-name">{{ asset.name }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div v-else-if="flatAdditionEntities">
              <div class="addition-entities">
                <div
                  :key="entity.id"
                  class="addition-shot"
                  :class="{
                    playlisted: currentEntitiesMap[entity.id] !== undefined
                  }"
                  draggable="true"
                  role="button"
                  tabindex="0"
                  @dragstart="onEntityDragStart($event, entity)"
                  @click.prevent="addEntityToPlaylist(entity)"
                  @keydown.enter.prevent="addEntityToPlaylist(entity)"
                  @keydown.space.prevent="addEntityToPlaylist(entity)"
                  v-for="entity in flatAdditionEntities"
                >
                  <div
                    class="entity-loading-spinner"
                    v-if="entityLoading[entity.id]"
                  >
                    <spinner />
                  </div>
                  <light-entity-thumbnail
                    :preview-file-id="entity.preview_file_id"
                    width="150px"
                    height="100px"
                  />
                  <div>
                    <span
                      :title="getTaskStatus(entity).name"
                      :style="{
                        color: getTaskStatus(entity).color
                      }"
                      v-if="currentPlaylist.task_type_id"
                    >
                      &bullet;
                    </span>
                    <span class="playlisted-shot-name">{{ entity.name }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div v-else>
              <div
                :key="'sequence-' + i"
                v-for="(sequenceShots, i) in displayedShotsBySequence"
              >
                <h2 class="entity-group-title" v-if="sequenceShots.length > 0">
                  {{ getSequenceName(sequenceShots[0]) }}
                  <button
                    class="button"
                    :disabled="isAdditionLoading"
                    @click="addSequence(sequenceShots)"
                    :key="'add-sequence-button-' + sequenceShots[0].sequence_id"
                  >
                    {{ $t('playlists.add_sequence') }}
                  </button>
                </h2>
                <div class="addition-entities">
                  <div
                    :key="shot.id"
                    v-for="shot in sequenceShots.filter(s => !s.canceled)"
                  >
                    <div
                      class="addition-shot"
                      :class="{
                        playlisted: currentEntitiesMap[shot.id] !== undefined
                      }"
                      draggable="true"
                      role="button"
                      tabindex="0"
                      @dragstart="onEntityDragStart($event, shot)"
                      @click.prevent="addEntityToPlaylist(shot)"
                      @keydown.enter.prevent="addEntityToPlaylist(shot)"
                      @keydown.space.prevent="addEntityToPlaylist(shot)"
                    >
                      <div
                        class="entity-loading-spinner"
                        v-if="entityLoading[shot.id]"
                      >
                        <spinner />
                      </div>
                      <light-entity-thumbnail
                        :preview-file-id="shot.preview_file_id"
                        width="150px"
                        height="100px"
                      />
                      <div>
                        <span
                          :title="getTaskStatus(shot).name"
                          :style="{
                            color: getTaskStatus(shot).color
                          }"
                          v-if="currentPlaylist.task_type_id"
                        >
                          &bullet;
                        </span>
                        <span class="playlisted-shot-name">{{
                          shot.name
                        }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- The browser shows a player in full screen alone: the form of its
         Edit button goes into it. -->
    <teleport :to="fullScreenPlayer" :disabled="!fullScreenPlayer">
      <edit-playlist-modal
        data-tour="playlist-form"
        :active="modals.isEditDisplayed"
        :is-loading="loading.editPlaylist"
        :is-error="errors.editPlaylist"
        :playlist-to-edit="playlistToEdit"
        :task-type-id="taskTypeId"
        @cancel="hideEditModal"
        @confirm="confirmEditPlaylist"
      />
    </teleport>

    <build-filter-modal
      :active="modals.isBuildFilterDisplayed"
      :entity-type="currentEntityType"
      @confirm="confirmBuildFilter"
      @cancel="modals.isBuildFilterDisplayed = false"
    />
  </div>
</template>
<script setup>
import { ChevronLeftIcon, ListVideoIcon, PlusIcon, XIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import { firstBy } from 'thenby'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { isListOfPageLoaded } from '@/composables/entity'
import { useFullScreenTarget } from '@/composables/fullScreen'
import { useHelpPage } from '@/composables/helpPage'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { usePlaylistsTour } from '@/composables/tours/playlists'
import crisp from '@/lib/crisp'
import { logRequestFailure } from '@/lib/errors'
import { removeModelFromList, updateModelFromList } from '@/lib/models'
import { getPlaylistPath as buildPlaylistPath } from '@/lib/path'
import { DEFAULT_NB_FRAMES_PICTURE, isPlaylistInScope } from '@/lib/playlist'
import { sortAssets, sortShots } from '@/lib/sorting'
import { formatDate as formatDateBase } from '@/lib/time'
import assetStore from '@/store/modules/assets'
import editStore from '@/store/modules/edits'
import episodeStore from '@/store/modules/episodes'
import sequenceStore from '@/store/modules/sequences'
import shotStore from '@/store/modules/shots'

import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import EditPlaylistModal from '@/components/modals/EditPlaylistModal.vue'
import PlaylistPlayer from '@/components/players/players/PlaylistPlayer.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import CardsLoadingSkeleton from '@/components/widgets/CardsLoadingSkeleton.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import LightEntityThumbnail from '@/components/widgets/LightEntityThumbnail.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import PageSubtitle from '@/components/widgets/PageSubtitle.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import Spinner from '@/components/widgets/Spinner.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const { isPhoneWidth, isTabletWidth } = usePhoneLayout()
const socket = getCurrentInstance().appContext.config.globalProperties.$socket

const ADDITION_STEP_DELAY = 60
const MAX_ADDITION_STEPS = 25

const sortOptions = ['updated_at', 'created_at', 'name'].map(name => ({
  label: name,
  value: name
}))

const newPlaylistForm = () => ({
  name: moment().format('YYYY-MM-DD HH:mm:ss'),
  for_client: false
})

// State
// --------------------------------------------------------------------------

const entityListContentRef = useTemplateRef('entity-list-content')
const playlistListRef = useTemplateRef('playlist-list')
const playlistPlayerRef = useTemplateRef('playlist-player')
const fullScreenPlayer = useFullScreenTarget(() => playlistPlayerRef.value?.$el)
const searchFieldRef = useTemplateRef('search-field')

const currentEntitiesList = ref([])
const currentEntitiesMap = ref({})
const currentPlaylist = ref({ name: '' })
const currentShareLinksCount = ref(0)
const currentSort = ref(localStorage.getItem('playlist-sort') || 'updated_at')
const isAddingEntity = ref(false)
const bulkAdditionPlaylistId = ref(null)
const isListToggled = ref(false)
const isMorePlaylists = ref(true)
const playlistToEdit = ref(newPlaylistForm())
const taskTypeId = ref('')
// Refs although never rendered: the entries read back must be reactive
// proxies, for the annotations written on them to reach the player.
const previewFileEntityMap = ref(new Map())
const previewFileMap = ref(new Map())

const entityLoading = reactive({})
const errors = reactive({
  editPlaylist: false,
  playlistLoading: false,
  playlistNotFound: false
})
const loading = reactive({
  addAllAssets: false,
  addDaily: false,
  addEpisode: false,
  addMovie: false,
  addWeekly: false,
  editPlaylist: false,
  morePlaylists: false,
  playlist: false,
  playlists: false,
  playlistsInit: true
})
const modals = reactive({
  isBuildFilterDisplayed: false,
  isEditDisplayed: false
})

let closedPanelPlaylistId = null
let entitiesAddedWhilePanelOpen = false
let heldUpdatePlaylistId = null
let isReloadPending = false
let isServedScopeStale = false
let isSilent = false
let isSilentMore = false
let isUnmounted = false
let page = 1
let playlistLoadCount = 0
let servedScope = null
let silentOperationCount = 0

// Computed
// --------------------------------------------------------------------------

const assetSearchText = computed(() => store.getters.assetSearchText)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const dateFormat = computed(() => store.getters.dateFormat)
const displayedAssets = computed(() => store.getters.displayedAssets)
const displayedAssetsByType = computed(
  () => store.getters.displayedAssetsByType
)
const displayedEdits = computed(() => store.getters.displayedEdits)
const displayedEpisodes = computed(() => store.getters.displayedEpisodes)
const displayedSequences = computed(() => store.getters.displayedSequences)
const displayedShots = computed(() => store.getters.displayedShots)
const displayedShotsBySequence = computed(
  () => store.getters.displayedShotsBySequence
)
const editSearchText = computed(() => store.getters.editSearchText)
const editsLoadingKey = computed(() => store.getters.editsLoadingKey)
const episodeSearchText = computed(() => store.getters.episodeSearchText)
const isAssetsLoading = computed(() => store.getters.isAssetsLoading)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserProductionSupervisor
)
const isEditsLoading = computed(() => store.getters.isEditsLoading)
const isEpisodeListLoadedWithTasks = computed(
  () => store.getters.isEpisodeListLoadedWithTasks
)
const isEpisodesLoading = computed(() => store.getters.isEpisodesLoading)
const isShotsLoading = computed(() => store.getters.isShotsLoading)
const isTVShow = computed(() => store.getters.isTVShow)
const playlistMap = computed(() => store.getters.playlistMap)
const playlists = computed(() => store.getters.playlists)
const playlistsPath = computed(() => store.getters.playlistsPath)
const productionTaskTypes = computed(() => store.getters.productionTaskTypes)
const sequenceSearchText = computed(() => store.getters.sequenceSearchText)
const shotSearchText = computed(() => store.getters.shotSearchText)
const shotsLoadingKey = computed(() => store.getters.shotsLoadingKey)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const use12HourClock = computed(() => store.getters.use12HourClock)

// The addition panel stays on screen while a bulk addition saves and reloads
// the playlist.
const isAddingInBulk = computed(
  () =>
    Boolean(bulkAdditionPlaylistId.value) &&
    bulkAdditionPlaylistId.value === currentPlaylist.value.id
)

const isAdditionLoading = computed(
  () =>
    loading.playlist ||
    loading.addAllAssets ||
    loading.addWeekly ||
    loading.addDaily ||
    loading.addEpisode ||
    loading.addMovie
)

// The all pseudo-episode is split by entity type: "All assets" (default),
// "All shots" and "All episodes" (?for_entity=...). Undefined outside of it.
const allForEntity = computed(() => {
  if (!isTVShow.value || currentEpisode.value?.id !== 'all') return undefined
  return ['shot', 'episode'].includes(route.query.for_entity)
    ? route.query.for_entity
    : 'asset'
})

const allEntityQuery = computed(() =>
  ['shot', 'episode'].includes(allForEntity.value)
    ? { for_entity: allForEntity.value }
    : {}
)

const isListLoading = computed(() => loading.playlists || loading.playlistsInit)

// a phone then shows the playlist in place of the list
const isPlaylistOpen = computed(
  () => Boolean(currentPlaylist.value.id) || loading.playlist
)

// The entire episode and movie additions add every loaded shot: those of
// the whole production under All shots, those another page left loaded
// under the main pack, which loads none.
const isEntireAdditionOffered = computed(
  () => !isTVShow.value || !['all', 'main'].includes(currentEpisode.value?.id)
)

// The production, episode, and All shots, All episodes, or All assets list
// the page shows.
const listScope = computed(() => ({
  productionId: currentProduction.value.id,
  episodeId: isTVShow.value ? currentEpisode.value?.id : undefined,
  forEntity: allForEntity.value
}))

// The store keeps the last loaded list across pages: on mount it can
// belong to another production, episode or all-mode entity type.
const isPlaylistListStale = computed(() => {
  const [first] = playlists.value
  if (!first) return false
  return !isPlaylistInScope(first, listScope.value)
})

const currentEntityType = computed(() => currentPlaylist.value.for_entity)
const isAssetPlaylist = computed(() => currentEntityType.value === 'asset')
const isEditPlaylist = computed(() => currentEntityType.value === 'edit')
const isEpisodePlaylist = computed(() => currentEntityType.value === 'episode')
const isSequencePlaylist = computed(
  () => currentEntityType.value === 'sequence'
)

// Sequences, edits and episodes are listed flat, the others by group.
const flatAdditionEntities = computed(() => {
  let entities
  if (isSequencePlaylist.value) entities = displayedSequences.value
  else if (isEditPlaylist.value) entities = displayedEdits.value
  else if (isEpisodePlaylist.value) entities = displayedEpisodes.value
  return entities?.filter(entity => !entity.canceled)
})

const additionSearchText = computed(() => {
  if (isAssetPlaylist.value) return assetSearchText.value
  if (isSequencePlaylist.value) return sequenceSearchText.value
  if (isEditPlaylist.value) return editSearchText.value
  if (isEpisodePlaylist.value) return episodeSearchText.value
  return shotSearchText.value
})

const isAddSearchVisible = computed(() => Boolean(additionSearchText.value))

const addEntitiesText = computed(() => {
  if (isAssetPlaylist.value) return t('playlists.add_assets')
  if (isSequencePlaylist.value) return t('playlists.add_sequences')
  if (isEditPlaylist.value) return t('playlists.add_edits')
  if (isEpisodePlaylist.value) return t('playlists.add_episodes')
  return t('playlists.add_shots')
})

const episodeName = computed(() => {
  if (!currentEpisode.value) return ''
  if (currentEpisode.value.id === 'all') {
    if (allForEntity.value === 'episode') return t('main.all_episodes')
    return t(
      allForEntity.value === 'shot' ? 'main.all_shots' : 'main.all_assets'
    )
  }
  if (currentEpisode.value.id === 'main') return t('main.main_pack')
  return currentEpisode.value.name
})

const pageTitle = computed(() => {
  const productionName = currentProduction.value
    ? currentProduction.value.name
    : ''
  const context = isTVShow.value
    ? `${productionName} - ${episodeName.value}`
    : productionName
  return `${context} | ${t('playlists.title')} - Kitsu`
})

const taskTypeList = computed(() => [
  { id: '', color: '#999', name: t('news.all') },
  ...productionTaskTypes.value
])

// Functions
// --------------------------------------------------------------------------

// The playlist:update events are ignored while an operation of this page is
// saving, and for two seconds after: they echo its own changes.
const setSilent = () => {
  silentOperationCount++
  isSilent = true
}

const clearSilent = () => {
  setTimeout(() => {
    silentOperationCount--
    if (silentOperationCount <= 0) {
      isSilent = false
      silentOperationCount = 0
    }
  }, 2000)
}

const withSilent = async work => {
  setSilent()
  try {
    return await work()
  } finally {
    clearSilent()
  }
}

// A failed save is logged and still releases the lock.
const saveSilently = (action, payload) =>
  withSilent(async () => {
    try {
      await store.dispatch(action, payload)
    } catch (err) {
      console.error(err)
    }
  })

// Helpers

const formatDate = dateString =>
  formatDateBase(dateString, dateFormat.value, use12HourClock.value)

const getSortDate = ({ created_at: createdAt, updated_at: updatedAt }) =>
  currentSort.value === 'created_at' ? createdAt : updatedAt

const isCurrentProjectEvent = eventData =>
  currentProduction.value?.id != null &&
  eventData?.project_id != null &&
  eventData.project_id === currentProduction.value.id

// A getPlaylistPath frozen on the production, episode, and All shots, All
// episodes, or All assets list shown at the call.
const freezePlaylistPath = () => {
  const productionId = currentProduction.value.id
  const episodeId = currentEpisode.value ? currentEpisode.value.id : null
  const query = allEntityQuery.value
  return playlistId => ({
    ...buildPlaylistPath(productionId, episodeId, playlistId),
    query
  })
}

const getPlaylistPath = playlistId => freezePlaylistPath()(playlistId)

const getTaskStatus = entity => {
  if (!getCachedEntity(entity.id)) return {}
  const taskId = entity.validations?.get(currentPlaylist.value.task_type_id)
  const task = taskMap.value.get(taskId)
  return task ? taskStatusMap.value.get(task.task_status_id) : {}
}

const getCachedEntity = entityId => {
  if (isAssetPlaylist.value) return assetStore.cache.assetMap.get(entityId)
  if (isSequencePlaylist.value) {
    return sequenceStore.cache.sequenceMap.get(entityId)
  }
  if (isEditPlaylist.value) return editStore.cache.editMap.get(entityId)
  if (isEpisodePlaylist.value) {
    return episodeStore.cache.episodeMap.get(entityId)
  }
  return shotStore.cache.shotMap.get(entityId)
}

// Sequence names repeat across episodes: All shots says which one.
const getSequenceName = entity =>
  allForEntity.value === 'shot' && entity.episode_name && entity.sequence_name
    ? `${entity.episode_name} / ${entity.sequence_name}`
    : entity.sequence_name

// Data loading

const loadShotsData = async () => {
  // Only the scope the store recorded tells an episode dataset from the
  // production-wide one, and a load in flight has emptied the map: await
  // it, or the playlist is rebuilt without its shots.
  const scope = isTVShow.value ? (currentEpisode.value?.id ?? '') : ''
  if (
    isShotsLoading.value ||
    shotsLoadingKey.value !== `${currentProduction.value.id}/${scope}`
  ) {
    // Only All shots needs the production-wide shot dataset. Let an
    // in-flight load refill the map it emptied.
    const isWithoutShots =
      (isTVShow.value && currentEpisode.value?.id === 'main') ||
      ['asset', 'episode'].includes(allForEntity.value)
    if (isWithoutShots) {
      if (isShotsLoading.value) await shotStore.cache.shotsLoadingPromise
    } else {
      if (isTVShow.value && !currentEpisode.value) {
        await store.dispatch('loadEpisodes')
      }
      await store.dispatch('loadShots')
    }
  }
}

const loadAssetsData = async () => {
  // A list loaded by another page can hold the shared assets of every
  // production.
  if (isTVShow.value || !isListOfPageLoaded(store.getters, 'asset')) {
    return store.dispatch('loadAssets')
  }
}

const loadEditsData = async () => {
  // Same rule as loadShotsData.
  const scope = isTVShow.value ? (currentEpisode.value?.id ?? '') : ''
  if (
    isEditsLoading.value ||
    editsLoadingKey.value !== `${currentProduction.value.id}/${scope}`
  ) {
    if (isTVShow.value && !currentEpisode.value) {
      await store.dispatch('loadEpisodes')
    }
    await store.dispatch('loadEdits')
  }
}

const loadEpisodesData = async () => {
  // Episode playlists resolve the task of each entry through taskMap and
  // the status dots through validations: the plain selector list carries
  // neither, so an episode list lacking its tasks is upgraded.
  if (
    isTVShow.value &&
    (displayedEpisodes.value.length === 0 ||
      displayedEpisodes.value[0].project_id !== currentProduction.value.id ||
      !isEpisodeListLoadedWithTasks.value)
  ) {
    await store.dispatch('loadEpisodesWithTasks')
  }
}

const loadShareLinksCount = async playlistId => {
  if (!isCurrentUserManager.value || !playlistId) return
  let count
  try {
    const links = await store.dispatch('loadPlaylistShareLinks', playlistId)
    count = links.length
  } catch {
    count = 0
  }
  // Another playlist may show by then, with a count of its own.
  if (currentPlaylist.value.id === playlistId) {
    currentShareLinksCount.value = count
  }
}

const listQuery = () => ({
  sortBy: currentSort.value,
  page,
  taskTypeId: taskTypeId.value,
  forEntity: allForEntity.value
})

const loadPlaylistsData = async (force = false) => {
  if (playlists.value.length === 0 || force) {
    await store.dispatch('loadPlaylists', listQuery())
  }
}

const onPlaylistListScroll = event => {
  if (isSilentMore) return
  const listEl = playlistListRef.value
  if (!listEl) return
  const maxHeight = listEl.scrollHeight - listEl.offsetHeight
  if (maxHeight < event.target.scrollTop + 20) {
    onLoadMoreClicked()
  }
}

const onLoadMoreClicked = async () => {
  isSilentMore = true
  page++
  loading.morePlaylists = true
  errors.playlistLoading = false
  try {
    const morePlaylists = await store.dispatch('loadMorePlaylists', listQuery())
    setTimeout(() => {
      loading.morePlaylists = false
      isSilentMore = false
    }, 1000)
    if (morePlaylists.length < 20) {
      isMorePlaylists.value = false
    }
  } catch (err) {
    console.error(err)
    // The page asked for was not served: the next try asks for it again.
    page--
    loading.morePlaylists = false
    isSilentMore = false
    errors.playlistLoading = true
  }
}

// Playlist build

// Zou serves an entry whose preview is unset or deleted without any. Pin it
// to a preview of its entity that no other entry holds: the entry then
// plays, and its edits find the stored row. A playlist of a task type takes
// the latest preview of that type, as for an added entity; another one, the
// main preview first.
const pinEntriesWithoutPreview = entries => {
  const playlistTaskTypeId = currentPlaylist.value?.task_type_id
  const isHeld = (entityId, previewFileId) =>
    entries.some(
      e =>
        (e.entity_id || e.id) === entityId &&
        e.preview_file_id === previewFileId
    )
  entries
    .filter(entry => !entry.preview_file_id)
    .forEach(entry => {
      const entityId = entry.entity_id || entry.id
      const previewFiles = entry.preview_files || {}
      const files = playlistTaskTypeId
        ? previewFiles[playlistTaskTypeId] || []
        : Object.values(previewFiles).flat()
      const mainId = playlistTaskTypeId
        ? null
        : getCachedEntity(entityId)?.preview_file_id
      const previewFile = [files.find(f => f.id === mainId), ...files].find(
        f => f && !isHeld(entityId, f.id)
      )
      if (previewFile) {
        store.commit('PIN_PLAYLIST_ENTRY', { entry, previewFile })
      }
    })
}

const rebuildCurrentEntities = () => {
  currentEntitiesMap.value = {}
  currentEntitiesList.value = []
  previewFileMap.value = new Map()
  previewFileEntityMap.value = new Map()
  pinEntriesWithoutPreview(currentPlaylist.value?.shots || [])
  const entities = (currentPlaylist.value?.shots || [])
    .map(entity => convertEntityToPlaylistFormat(entity))
    .filter(Boolean)
  entities.forEach(registerPlaylistEntity)
  nextTick(() => {
    currentEntitiesList.value = entities
  })
}

const registerPlaylistEntity = playlistEntity => {
  currentEntitiesMap.value[playlistEntity.id] = playlistEntity
  Object.values(playlistEntity.preview_files)
    .flat()
    .forEach(previewFile => {
      previewFileMap.value.set(previewFile.id, previewFile)
    })
}

// Shows the entries a bulk addition put at the end of the playlist one after
// the other, by groups past MAX_ADDITION_STEPS. Any other change of the
// playlist rebuilds the strip.
const appendNewEntities = async () => {
  const playlist = currentPlaylist.value
  pinEntriesWithoutPreview(playlist.shots)
  const rows = playlist.shots.filter(({ id }) => getCachedEntity(id))
  const isSameStart = currentEntitiesList.value.every(
    ({ id, preview_file_id: previewFileId }, index) =>
      rows[index]?.id === id && rows[index].preview_file_id === previewFileId
  )
  if (!isSameStart) {
    rebuildCurrentEntities()
    return
  }
  const newRows = rows.slice(currentEntitiesList.value.length)
  const size = Math.ceil(newRows.length / MAX_ADDITION_STEPS)
  for (let start = 0; start < newRows.length; start += size) {
    if (start > 0) {
      await new Promise(resolve => setTimeout(resolve, ADDITION_STEP_DELAY))
      if (isUnmounted || currentPlaylist.value !== playlist) return
    }
    const entities = newRows
      .slice(start, start + size)
      .map(convertEntityToPlaylistFormat)
    entities.forEach(registerPlaylistEntity)
    currentEntitiesList.value.push(...entities)
    scrollPlayerToRight()
  }
}

const onAnnotationsRefreshed = preview => {
  const entity = previewFileEntityMap.value.get(preview.id)
  const localPreview = previewFileMap.value.get(preview.id)
  if (entity) {
    entity.preview_file_annotations = preview.annotations
  }
  if (localPreview) {
    localPreview.annotations = preview.annotations
  }
}

const convertEntityToPlaylistFormat = entityInfo => {
  if (!entityInfo) return null
  const entity = getCachedEntity(entityInfo.id)
  if (!entity) return null
  const parentEpisodeName =
    isSequencePlaylist.value && currentEpisode.value
      ? currentEpisode.value.name
      : entity.episode_name
  const playlistEntity = {
    id: entityInfo.id,
    name: entity.name,
    parent_name:
      getSequenceName(entity) || parentEpisodeName || entity.asset_type_name,
    // Per-entity fps: an entity can override the production fps via
    // data.fps. Carried here so the player uses the right rate for
    // whichever entity is playing (a playlist can mix fps).
    fps:
      parseFloat(entity.data?.fps) ||
      parseFloat(currentProduction.value?.fps) ||
      25,
    preview_files: entityInfo.preview_files,
    // The pin of the stored row, even unset: the edits of the entry find
    // the row by it.
    preview_file_id: entityInfo.preview_file_id,
    preview_file_extension:
      entityInfo.preview_file_extension || entity.preview_file_extension,
    preview_file_revision:
      entityInfo.preview_file_revision || entity.preview_file_revision,
    preview_file_width:
      entityInfo.preview_file_width || entity.preview_file_width,
    preview_file_height:
      entityInfo.preview_file_height || entity.preview_file_height,
    preview_file_duration:
      entityInfo.preview_file_duration || entity.preview_file_duration,
    preview_file_task_id:
      entityInfo.task_id ||
      entityInfo.preview_file_task_id ||
      entity.preview_file_task_id,
    preview_file_annotations:
      entityInfo.preview_file_annotations || entity.preview_file_annotations,
    preview_file_previews:
      entityInfo.preview_file_previews || entity.preview_file_previews,
    preview_nb_frames:
      entityInfo.nb_frames || entity.nb_frames || DEFAULT_NB_FRAMES_PICTURE
  }
  previewFileEntityMap.value.set(playlistEntity.preview_file_id, playlistEntity)
  const previews = playlistEntity.preview_file_previews || []
  previews.forEach(preview => {
    previewFileMap.value.set(preview.id, preview)
  })
  return playlistEntity
}

const showNoPlaylist = () => {
  loading.playlist = false
  currentPlaylist.value = { name: '' }
}

// Loads the playlist shown and shows the answer with its share links count,
// unless another playlist opened or a later load of this one started
// meanwhile. A load can answer after a later one, with an older state. An
// answer isShown refuses shows no playlist. So does a null answer, a
// playlist not found or refused, with a notice that says it.
const showLoadedPlaylist = async (playlist, isShown = () => true) => {
  loading.playlist = true
  errors.playlistNotFound = false
  const load = ++playlistLoadCount
  const loadedPlaylist = await store.dispatch('loadPlaylist', playlist)
  if (load !== playlistLoadCount || route.params.playlist_id !== playlist.id) {
    return null
  }
  if (!loadedPlaylist) {
    errors.playlistNotFound = true
    showNoPlaylist()
    return null
  }
  if (!isShown(loadedPlaylist)) {
    showNoPlaylist()
    return null
  }
  const isSamePlaylist = currentPlaylist.value.id === loadedPlaylist.id
  currentPlaylist.value = loadedPlaylist
  if (isSamePlaylist && isAddingInBulk.value) {
    const shownPlaylist = currentPlaylist.value
    await appendNewEntities()
    if (load !== playlistLoadCount || currentPlaylist.value !== shownPlaylist) {
      return null
    }
  } else {
    rebuildCurrentEntities()
  }
  loading.playlist = false
  loadShareLinksCount(loadedPlaylist.id)
  return loadedPlaylist
}

const setCurrentPlaylist = async () => {
  const playlistId = route.params.playlist_id
  const playlist = playlistMap.value.get(playlistId)
  if (playlist) {
    await showLoadedPlaylist(playlist)
  } else if (playlistId) {
    // The list holds the pages loaded so far, in the order picked: the
    // playlist of a link, or of "View created playlist", can come after
    // them. It loads alone, and opens if it belongs to the list shown.
    await showLoadedPlaylist({ id: playlistId }, loadedPlaylist =>
      isPlaylistInScope(loadedPlaylist, listScope.value)
    )
  } else {
    errors.playlistNotFound = false
    showNoPlaylist()
  }
}

const scrollPlayerToRight = () => {
  nextTick(() => {
    playlistPlayerRef.value?.scrollToRight()
  })
}

const addEntity = async (entity, playlist) => {
  entityLoading[entity.id] = true
  try {
    const previewFiles = await store.dispatch('loadEntityPreviewFiles', entity)
    const playlistEntity = await store.dispatch('pushEntityToPlaylist', {
      playlist,
      previewFiles,
      entity: { ...entity },
      entityMap: currentEntitiesMap.value
    })
    addToPlayerPlaylist(playlistEntity, playlist)
    return playlistEntity
  } catch (err) {
    console.error(err)
    return null
  } finally {
    entityLoading[entity.id] = false
  }
}

const addToPlayerPlaylist = (entity, playlist) => {
  if (!entity) return
  if (playlist !== currentPlaylist.value) {
    // The playlist shown was replaced during the addition. A reload of this
    // one may have read it before the addition was saved: load it again.
    if (route.params.playlist_id === playlist.id) setCurrentPlaylist()
    return
  }
  const playlistEntity = convertEntityToPlaylistFormat(entity)
  if (!playlistEntity) return
  currentEntitiesList.value.push(playlistEntity)
  currentEntitiesMap.value[playlistEntity.id] = playlistEntity
  scrollPlayerToRight()
}

const addEntityToPlaylist = async entity => {
  // The playlist shown lacks the entries of a running bulk addition: its save
  // would erase them.
  if (loading.playlist) return
  setSilent()
  entitiesAddedWhilePanelOpen = true
  await addEntity(entity, currentPlaylist.value)
  clearSilent()
  playlistPlayerRef.value?.scrollToRight()
}

const onNewEntityDropped = info =>
  withSilent(async () => {
    const playlist = currentPlaylist.value
    const entity = getCachedEntity(info.after.entity_id)
    if (entity && !currentEntitiesMap.value[entity.id]) {
      const addedEntity = await addEntity(entity, playlist)
      // A failed addition leaves nothing to move: the player would not find
      // the entry and drop it again.
      if (!addedEntity) return
      // The playlist shown was replaced meanwhile, by another one or by a
      // reload: the strip is no longer the one the entity was dropped on.
      if (currentPlaylist.value !== playlist) return
      // The preview file id is only resolved when the entity is added, so
      // the dragged payload can't carry it. Patch it in before replaying
      // the drop so findEntity can locate the newly added entity and move
      // it to the drop position instead of leaving it at the end.
      info.after.preview_file_id = addedEntity.preview_file_id
      playlistPlayerRef.value?.onEntityDropped(info)
    }
  })

const removeEntity = ({ entity, previewFileId }) => {
  currentEntitiesList.value = currentEntitiesList.value.filter(
    e => e.id !== entity.id || e.preview_file_id !== previewFileId
  )
  if (!currentEntitiesList.value.some(e => e.id === entity.id)) {
    currentEntitiesMap.value[entity.id] = undefined
  }
  return saveSilently('removeEntityPreviewFromPlaylist', {
    playlist: currentPlaylist.value,
    entity,
    previewFileId
  })
}

const resetPlaylist = () => {
  currentPlaylist.value = {}
  setCurrentPlaylist()
}

// Addition helpers

const addEntities = async entities => {
  // Captured once: keep adding to the playlist the user started from,
  // even if they switch playlists mid-sequence.
  const playlist = currentPlaylist.value
  if (!entities?.length) return
  entitiesAddedWhilePanelOpen = true
  bulkAdditionPlaylistId.value = playlist.id
  // The playlist shown lacks the entries until it loads again: a change
  // saved meanwhile would erase them.
  loading.playlist = true
  const load = playlistLoadCount
  try {
    await store.dispatch('addEntitiesToPlaylist', {
      playlist,
      entityIds: entities.map(entity => entity.id)
    })
    // Zou added the entries: load the playlist again while it is open, even
    // when a reload replaced it meanwhile, which may have read it before.
    if (route.params.playlist_id === playlist.id) {
      if (await showLoadedPlaylist(playlist)) scrollPlayerToRight()
    }
  } catch (err) {
    console.error(err)
    // A load started meanwhile ends the loading state once it answers.
    if (load === playlistLoadCount) loading.playlist = false
  } finally {
    if (bulkAdditionPlaylistId.value === playlist.id) {
      bulkAdditionPlaylistId.value = null
    }
  }
}

const addWithLoading = (loadingKey, getEntities) =>
  withSilent(async () => {
    loading[loadingKey] = true
    try {
      await addEntities(await getEntities())
    } finally {
      loading[loadingKey] = false
    }
  })

const getPendingEntities = async isDaily => {
  const [action, sortEntities] = isAssetPlaylist.value
    ? ['getPendingAssets', sortAssets]
    : ['getPendingShots', sortShots]
  return sortEntities(await store.dispatch(action, isDaily))
}

const addCurrentSelection = () => {
  let entities = displayedShots.value
  if (isAssetPlaylist.value) entities = displayedAssets.value
  else if (isSequencePlaylist.value) entities = displayedSequences.value
  else if (isEditPlaylist.value) entities = displayedEdits.value
  else if (isEpisodePlaylist.value) entities = displayedEpisodes.value
  return withSilent(() =>
    addEntities(entities.filter(entity => !entity.canceled))
  )
}

const addSequence = sequenceShots => {
  if (sequenceShots.length === 0) return
  const sequenceId = sequenceShots[0].sequence_id
  const shots = Array.from(shotStore.cache.shotMap.values())
    .filter(shot => shot.sequence_id === sequenceId)
    .sort(firstBy('name'))
  return withSilent(() => addEntities(shots))
}

// The asset map is not reactive: it is read on each click.
const getLoadedAssets = () =>
  sortAssets(
    Array.from(assetStore.cache.assetMap.values()).filter(
      asset => !asset.canceled
    )
  )

const addAssetType = ([{ asset_type_id: assetTypeId }]) =>
  withSilent(() =>
    addEntities(
      getLoadedAssets().filter(asset => asset.asset_type_id === assetTypeId)
    )
  )

const addAllAssets = () => addWithLoading('addAllAssets', getLoadedAssets)

const addAllPending = () =>
  addWithLoading('addWeekly', () => getPendingEntities(false))

const addDailyPending = () =>
  addWithLoading('addDaily', () => getPendingEntities(true))

// The shot map is not reactive: it is read on each click.
const getLoadedShots = () =>
  sortShots(Array.from(shotStore.cache.shotMap.values()))

const addEpisodePending = () => addWithLoading('addEpisode', getLoadedShots)

const addMovie = () => addWithLoading('addMovie', getLoadedShots)

// Save data

const onPreviewChanged = ({ entity, previewFileId, previousPreviewFileId }) =>
  saveSilently('changePlaylistPreview', {
    playlist: currentPlaylist.value,
    entity,
    previewFileId,
    previousPreviewFileId,
    // Zou saves a playlist for its managers only: a client allowed to change
    // a version changes it for their session.
    remote: !isCurrentUserClient.value
  })

// Puts the `after` entry right after the `before` one, as the store does
// with the saved order.
const moveEntry = (entries, { before, after }) => {
  const indexOf = ({ entity_id, preview_file_id }) =>
    entries.findIndex(
      entry =>
        entry.id === entity_id && entry.preview_file_id === preview_file_id
    )
  const from = indexOf(after)
  let to = indexOf(before)
  if (from < 0 || to < 0) return
  const [entry] = entries.splice(from, 1)
  if (from > to) to++
  entries.splice(to, 0, entry)
}

// The strip has moved already. The list handed to the player moves too: an
// addition or a removal hands it back, and the strip would show the order of
// the load again. It moves in place: a new list resets the player, paused at
// the start of the entry played, in the whole review room.
const onOrderChange = info => {
  moveEntry(currentEntitiesList.value, info)
  return withSilent(() =>
    store.dispatch('changePlaylistOrder', {
      playlist: currentPlaylist.value,
      info
    })
  )
}

const onAnnotationChanged = async ({
  preview,
  additions,
  deletions,
  updates
}) => {
  const playlistPlayer = playlistPlayerRef.value
  try {
    await store.dispatch('updatePreviewAnnotation', {
      taskId: preview.task_id,
      preview,
      additions,
      deletions,
      updates
    })
    playlistPlayer?.confirmAnnotationsSaved()
  } catch (err) {
    console.error('Failed to save annotations', err)
    playlistPlayer?.restoreFailedAnnotations()
  }
}

// Search

const confirmBuildFilter = query => {
  modals.isBuildFilterDisplayed = false
  searchFieldRef.value.setValue(query)
  onSearchChange(query)
}

const onSearchChange = (searchQuery, isNewSearch = true) => {
  const query = searchQuery.length > 1 ? searchQuery : ''
  if (isAssetPlaylist.value) {
    store.dispatch('setAssetSearch', query)
    if (query && isNewSearch) store.dispatch('displayMoreAssets')
  } else if (isSequencePlaylist.value) {
    store.dispatch('setSequenceSearch', query)
    if (query) store.dispatch('resetSequences')
  } else if (isEditPlaylist.value) {
    store.dispatch('setEditSearch', query)
  } else if (isEpisodePlaylist.value) {
    store.dispatch('setEpisodeSearch', query)
  } else {
    store.dispatch('setShotSearch', query)
    if (query && isNewSearch) store.dispatch('displayMoreShots')
  }
}

// Playlist list

const runAddPlaylist = async form => {
  // Cancel and any form opened next replace this object, while leaving the
  // page replaces nothing: an answer that arrives after any of them leaves
  // the modal and the route alone.
  const shownForm = playlistToEdit.value
  const isFormShown = () => !isUnmounted && playlistToEdit.value === shownForm
  // The form stays open when the topbar or Back moves the page to another
  // production or list: the answer opens the playlist where it was created.
  const getCreatedPlaylistPath = freezePlaylistPath()
  loading.editPlaylist = true
  errors.editPlaylist = false
  try {
    const playlist = await store.dispatch('newPlaylist', {
      name: form.name,
      production_id: currentProduction.value.id,
      for_client: form.for_client,
      for_entity: form.for_entity,
      is_for_all: form.is_for_all,
      task_type_id: form.task_type_id,
      ...(isTVShow.value && currentEpisode.value
        ? { episode_id: currentEpisode.value.id }
        : {}),
      listForEntity: allForEntity.value
    })
    // Otherwise the new playlist at most joins the list.
    if (isFormShown()) {
      router.push(getCreatedPlaylistPath(playlist.id))
      modals.isEditDisplayed = false
    }
  } catch (err) {
    console.error(err)
    if (isFormShown()) errors.editPlaylist = true
  } finally {
    loading.editPlaylist = false
  }
}

const runEditPlaylist = async form => {
  loading.editPlaylist = true
  errors.editPlaylist = false
  try {
    const playlist = await store.dispatch('editPlaylist', {
      data: {
        id: form.id,
        for_client: form.for_client,
        for_entity: form.for_entity,
        name: form.name,
        task_type_id: form.task_type_id
      }
    })
    // The form may have closed, and another one opened, during the save.
    const isFormShown = playlistToEdit.value.id === form.id
    // The action answers null when the save fails, a taken name for one.
    if (!playlist) {
      if (isFormShown) errors.editPlaylist = true
      return
    }
    if (isFormShown) modals.isEditDisplayed = false
    // Another playlist may have opened during the save.
    if (currentPlaylist.value.id === form.id) {
      Object.assign(currentPlaylist.value, playlist)
    }
  } catch {
    errors.editPlaylist = true
  } finally {
    loading.editPlaylist = false
  }
}

const confirmEditPlaylist = form => {
  if (playlistToEdit.value.id) {
    withSilent(() => runEditPlaylist({ ...form, id: currentPlaylist.value.id }))
  } else {
    runAddPlaylist(form)
  }
}

const goFirstPlaylist = () => {
  if (playlists.value.length > 0) {
    router.push(getPlaylistPath(playlists.value[0].id))
  } else {
    router.push({ ...playlistsPath.value, query: allEntityQuery.value })
  }
}

const onEntityDragStart = (event, entity) => {
  event.dataTransfer.setData('entityId', entity.id)
}

// Changes

const toggleAddEntities = () => {
  const playlistId = currentPlaylist.value.id
  if (isAddingEntity.value) {
    // Only rebuild the playlist when entities were actually added, or when a
    // change of it waited for the panel to close: closing an untouched panel
    // otherwise reloads the whole player.
    if (entitiesAddedWhilePanelOpen || heldUpdatePlaylistId === playlistId) {
      resetPlaylist()
    }
    entitiesAddedWhilePanelOpen = false
  }
  heldUpdatePlaylistId = null
  bulkAdditionPlaylistId.value = null
  isAddingEntity.value = !isAddingEntity.value
  closedPanelPlaylistId = isAddingEntity.value ? null : playlistId
}

const rebuildAfter = (action, payload) =>
  withSilent(async () => {
    try {
      await store.dispatch(action, payload)
      rebuildCurrentEntities()
    } catch (err) {
      console.error(err)
    }
  })

const onTaskTypeChanged = newTaskTypeId =>
  rebuildAfter('changePlaylistType', {
    playlist: currentPlaylist.value,
    taskTypeId: newTaskTypeId
  })

const onUpdateToLatestVersion = () =>
  rebuildAfter('updatePlaylistToLatestVersion', {
    playlist: currentPlaylist.value
  })

const onBodyScroll = event => {
  const content = entityListContentRef.value
  // The skeleton replaces the list while its entities load.
  if (!content) return
  const maxHeight = content.scrollHeight - content.offsetHeight
  if (maxHeight < event.target.scrollTop) {
    store.dispatch(
      isAssetPlaylist.value ? 'displayMoreAssets' : 'displayMoreShots'
    )
  }
}

// Modals

const showAddModal = () => {
  playlistToEdit.value = {
    ...newPlaylistForm(),
    for_entity: allForEntity.value
  }
  errors.editPlaylist = false
  modals.isEditDisplayed = true
}

const showEditModal = () => {
  playlistToEdit.value = currentPlaylist.value
  errors.editPlaylist = false
  modals.isEditDisplayed = true
}

const hideEditModal = () => {
  playlistToEdit.value = newPlaylistForm()
  modals.isEditDisplayed = false
}

// Loading

// What a run serves: the scope of the loads plus the list filters.
const reloadScope = () =>
  [
    currentProduction.value?.id,
    currentEpisode.value?.id ?? '',
    allForEntity.value ?? '',
    currentSort.value,
    taskTypeId.value
  ].join('/')

// Every reload goes through this gate. The watchers can ask again while
// a run is in flight: remember it and, once the run settles, run a full
// forced reload if the run did not serve the scope asked for since.
// `work` publishes the scope it serves through servedScope, or throws: no
// caller waits on a run, so a failed request ends here.
const runReload = async work => {
  // With no open production, a link to a production mounts the page before
  // the topbar loads it: the currentProduction watcher reloads once it does,
  // and a production that fails to load leaves the page.
  if (!currentProduction.value) return
  if (loading.playlists) {
    isReloadPending = true
    // The scope may come back before the run settles while the loads
    // made in between served the other one: remember the move itself.
    if (servedScope && servedScope !== reloadScope()) {
      isServedScopeStale = true
    }
    return
  }
  loading.playlists = true
  errors.playlistLoading = false
  let isServed = false
  try {
    await work()
    isServed = true
  } catch (err) {
    errors.playlistLoading = true
    // The columns wait for the end of the first run.
    loading.playlistsInit = false
    logRequestFailure(err)
  } finally {
    loading.playlists = false
    const isStale =
      !isServed || isServedScopeStale || servedScope !== reloadScope()
    servedScope = null
    isServedScopeStale = false
    if (isReloadPending) {
      isReloadPending = false
      if (!isUnmounted && isStale) await reloadAll(true)
    }
  }
}

const reloadAll = (force = false) =>
  runReload(async () => {
    // Resolve the episode first: the fallback fires the currentEpisode
    // watcher, whose request this very run serves.
    if (isTVShow.value && !currentEpisode.value) {
      await store.dispatch('loadEpisodes')
    }
    servedScope = reloadScope()
    // Leaving the page stops the run: a further load would blank the
    // page displayed instead.
    await loadShotsData()
    if (isUnmounted) return
    await loadAssetsData()
    if (isUnmounted) return
    await loadEditsData()
    if (isUnmounted) return
    await loadEpisodesData()
    if (isUnmounted) return
    page = 1
    await loadPlaylistsData(force || isPlaylistListStale.value)
    if (isUnmounted) return
    resetPlaylist()
    setTimeout(() => {
      loading.playlistsInit = false
    }, 300)
  })

// The sort and the task type filter only need the list again, from its
// first page: the page reached before holds nothing once fewer
// playlists match.
const reloadPlaylistList = () =>
  runReload(async () => {
    servedScope = reloadScope()
    page = 1
    await loadPlaylistsData(true)
    setCurrentPlaylist()
  })

const resetPlaylistsAndReload = () => {
  store.commit('LOAD_PLAYLISTS_END', [])
  reloadAll()
}

// Socket events

const onBuildJobEvent = update => eventData => {
  if (
    isCurrentProjectEvent(eventData) &&
    eventData.playlist_id === currentPlaylist.value.id
  ) {
    update(eventData)
  }
}

// A playlist missing from the list joins it if it matches the scope the list
// was loaded for: the one of isPlaylistListStale, plus the task type filter.
const refreshUnlistedPlaylist = eventData =>
  store.dispatch('refreshPlaylist', {
    id: eventData.playlist_id,
    forClient: eventData.for_client,
    scope: { ...listScope.value, taskTypeId: taskTypeId.value }
  })

const SOCKET_EVENTS = {
  'playlist:new': eventData => {
    if (
      isCurrentProjectEvent(eventData) &&
      !playlistMap.value.get(eventData.playlist_id)
    ) {
      refreshUnlistedPlaylist(eventData)
    }
  },

  'playlist:update': async eventData => {
    const isShown = eventData.playlist_id === currentPlaylist.value.id
    // A client lists only the playlists shared with clients: one missing from
    // the list joins it at its next change, as a new playlist does, whether
    // shared since the list loaded or past the pages loaded. The store skips
    // one the event names internal without a fetch, and drops the answer of
    // an earlier fetch of it.
    if (
      isCurrentProjectEvent(eventData) &&
      !playlistMap.value.get(eventData.playlist_id) &&
      !isShown &&
      typeof eventData.for_client === 'boolean' &&
      isCurrentUserClient.value
    ) {
      const playlist = await refreshUnlistedPlaylist(eventData)
      // A link can name it, refused while it was internal: the page then
      // shows none, and a click on its new list entry repeats the address.
      // It opens with the latest refresh that lists it, unless the address
      // opened it since.
      if (
        playlist &&
        eventData.playlist_id === route.params.playlist_id &&
        eventData.playlist_id !== currentPlaylist.value.id &&
        playlistMap.value.get(eventData.playlist_id)
      ) {
        setCurrentPlaylist()
      }
      return
    }
    if (
      isCurrentProjectEvent(eventData) &&
      // The playlist shown can be past the pages of the list loaded.
      (playlistMap.value.get(eventData.playlist_id) || isShown) &&
      !isSilent
    ) {
      const refresh = () =>
        store.dispatch('refreshPlaylist', {
          id: eventData.playlist_id,
          forClient: eventData.for_client
        })
      // The addition panel keeps the playlist shown as its user edits it,
      // and reloads it once it closes: only its entry in the list, if listed,
      // follows at once. Only the users who can add entities see the panel,
      // while an empty playlist opens it for everyone.
      if (
        isShown &&
        isAddingEntity.value &&
        (isCurrentUserManager.value || isCurrentUserSupervisor.value)
      ) {
        heldUpdatePlaylistId = eventData.playlist_id
        if (playlistMap.value.get(eventData.playlist_id)) {
          refresh()
        }
        return
      }
      const playlist = await refresh()
      const isStillShown = eventData.playlist_id === currentPlaylist.value.id
      if (!playlist) {
        // Left once unreadable (made internal for a client, or deleted), as on
        // playlist:delete: once shown or while it loads, if the address still
        // names it. A click changes the address at once, and the playlist
        // shown only once the clicked one loads. A failed refresh, or one a
        // later refresh overtook, keeps it on screen.
        if (
          playlist === false &&
          eventData.playlist_id === route.params.playlist_id &&
          (isStillShown || loading.playlist)
        ) {
          goFirstPlaylist()
        }
        return
      }
      // A playlist clicked shows as its load answers.
      if (!isStillShown) return
      currentPlaylist.value = playlist
      nextTick(() => {
        rebuildCurrentEntities()
      })
    }
  },

  'playlist:delete': eventData => {
    if (
      isCurrentProjectEvent(eventData) &&
      playlistMap.value.get(eventData.playlist_id)
    ) {
      store.commit('DELETE_PLAYLIST_END', { id: eventData.playlist_id })
    }
    // Left, listed or not, as on an unreadable update, once shown or while it
    // loads: the address can also name a playlist of another list, which the
    // page keeps closed. A click changes the address at once, and the
    // playlist shown only once the clicked one loads.
    if (
      eventData.playlist_id === route.params.playlist_id &&
      (eventData.playlist_id === currentPlaylist.value.id || loading.playlist)
    ) {
      goFirstPlaylist()
    }
  },

  'build-job:new': onBuildJobEvent(eventData => {
    currentPlaylist.value.build_jobs = [
      {
        id: eventData.build_job_id,
        created_at: eventData.created_at,
        status: 'running',
        playlist_id: currentPlaylist.value.id
      },
      ...(currentPlaylist.value.build_jobs || [])
    ]
  }),

  'build-job:update': onBuildJobEvent(eventData => {
    updateModelFromList(currentPlaylist.value.build_jobs, {
      id: eventData.build_job_id,
      status: eventData.status
    })
  }),

  'build-job:delete': onBuildJobEvent(eventData => {
    currentPlaylist.value.build_jobs = removeModelFromList(
      currentPlaylist.value.build_jobs,
      { id: eventData.build_job_id }
    )
  })
}

// Watchers
// --------------------------------------------------------------------------

// On a phone the support chat bubble covers the comment field of the player
// and the last button of its bar.
let isChatHidden = false
const setChatHidden = hidden => {
  if (hidden !== isChatHidden) {
    isChatHidden = hidden
    crisp.setChatVisibility(hidden ? false : store.getters.isSupportChat)
  }
}

watch(() => isPlaylistOpen.value && isPhoneWidth.value, setChatHidden, {
  immediate: true
})

// On a tablet an open playlist takes the room of the list, folded to its
// strip: beside the whole list the bars of the player ran out of the page.
watch(
  isPlaylistOpen,
  isOpen => {
    if (isTabletWidth.value && !isPhoneWidth.value) isListToggled.value = isOpen
  },
  { immediate: true }
)

// a phone hides the button that unfolds the list
watch(isPhoneWidth, phone => {
  if (phone) isListToggled.value = false
})

watch(
  () => route.fullPath,
  () => setCurrentPlaylist()
)

// Another playlist closes the form editing the playlist shown, which would
// save its values on the other one. A creation form does not depend on it.
// The addition panel closed on the playlist left opens again on the next
// visit of an empty one.
watch(
  () => route.params.playlist_id,
  () => {
    if (modals.isEditDisplayed && playlistToEdit.value.id) hideEditModal()
    closedPanelPlaylistId = null
    bulkAdditionPlaylistId.value = null
  }
)

// The search field goes with the addition panel, while the store keeps its
// text, and a load of a list can drop its filter: a new field shows the
// search and applies it again, without a further page of entities. The build
// filter fills the field: it closes once the field is gone.
watch(searchFieldRef, field => {
  if (!field) {
    modals.isBuildFilterDisplayed = false
    return
  }
  field.setValue(additionSearchText.value)
  if (additionSearchText.value) onSearchChange(additionSearchText.value, false)
})

// An empty playlist opens the addition panel, unless its user closed it on
// that playlist since its address opened: its live changes and the reloads
// that answer keep the panel closed. A playlist not loaded yet, or whose
// load failed, opens it. The reload of a bulk addition keeps it open.
watch(currentPlaylist, () => {
  if (currentPlaylist.value.shots) {
    isSilentMore = false
    const isClosedHere = currentPlaylist.value.id === closedPanelPlaylistId
    isAddingEntity.value =
      isAddingInBulk.value ||
      (Object.keys(currentPlaylist.value.shots).length === 0 && !isClosedHere)
  } else {
    isAddingEntity.value = true
  }
})

watch(currentProduction, resetPlaylistsAndReload)

watch(currentEpisode, () => {
  store.commit('LOAD_PLAYLISTS_END', [])
  if (currentEpisode.value) reloadAll()
})

watch(allForEntity, (forEntity, previous) => {
  // All assets, All shots and All episodes share the same episode id.
  if (forEntity && previous) resetPlaylistsAndReload()
})

watch(currentSort, () => {
  localStorage.setItem('playlist-sort', currentSort.value)
  reloadPlaylistList()
})

watch(isListToggled, () => {
  playlistPlayerRef.value?.onWindowResize()
})

watch(taskTypeId, () => reloadPlaylistList())

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  Object.entries(SOCKET_EVENTS).forEach(([eventName, handler]) => {
    socket.on(eventName, handler)
  })
  // Next tick needed to ensure that current production is properly set.
  nextTick(() => reloadAll())
})

onBeforeUnmount(() => {
  isUnmounted = true
  setChatHidden(false)
  Object.entries(SOCKET_EVENTS).forEach(([eventName, handler]) => {
    socket.off(eventName, handler)
  })
})

// Head
// --------------------------------------------------------------------------

useHead({ title: pageTitle })
useHelpPage('guides/review-publishing/playlist/')
usePlaylistsTour({
  isReady: computed(() => !loading.playlistsInit),
  canCreate: computed(
    () =>
      Boolean(currentProduction.value) &&
      (isCurrentUserManager.value || isCurrentUserSupervisor.value)
  ),
  isFormOpen: computed(() => modals.isEditDisplayed)
})
</script>

<style lang="scss" scoped>
// The page is always dark, whatever the theme: see the root class. The list
// is a panel on the page background, with the margins of the panel layout;
// the player fills the rest of the page, edge to edge.
.page {
  background: var(--background-page);
  display: flex;
  padding-left: 0;
  padding-right: 0;
  padding-bottom: 0;
}

.page .columns {
  margin-top: 0;
  margin-bottom: 0;
  overflow-y: auto;
  flex: 1;
}

.playlist-list-column {
  max-width: 300px;
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  margin: 10px var(--space-2);
  overflow-y: auto;
  padding: 14px;
  z-index: 201;
}

// The mark of an entity already in the playlist, and of the addition of the
// search: a tint of the accent under a thin line of it.
@mixin selected {
  background: rgba(var(--selectable-accent-rgb), 0.2);
  border-color: var(--selectable-accent);
}

// A row of the list lies flat on the panel, like the entry of a menu.
.playlist-item {
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  color: var(--text);
  display: block;
  margin-bottom: var(--space-1);
  padding: var(--space-2);
  transition: background-color var(--duration-fast) ease;

  &.for-client {
    background: rgba($purple-grey, 0.35);
  }

  &:hover {
    background: rgba(var(--selectable-accent-rgb), 0.3);
  }

  &.selected,
  &.selected:hover {
    background: rgba(var(--selectable-accent-rgb), 0.55);
    border-color: var(--selectable-accent);
    color: var(--text-strong);
  }
}

.playlist-infos-text {
  flex: 1;
  margin-left: var(--space-2);
  min-width: 0;
}

.playlist-name,
.playlist-task-type {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.playlist-name {
  font-weight: 500;
}

.client-tag {
  background: rgba(255, 255, 255, 0.15);
  color: $white;
  flex-shrink: 0;
  margin-left: auto;
}

.playlist-details {
  align-items: center;
  color: var(--text-alt);
  display: flex;
  font-size: var(--font-size-2xs);

  .separator {
    margin: 0 var(--space-1);
  }
}

.playlist-list-column .button {
  width: 100%;
}

.new-playlist-button {
  margin-bottom: var(--space-3);
}

.addition-entities {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  flex-direction: row;
  max-width: 100%;
  padding-left: var(--space-2);
}

// An entity to add lies flat on the panel, like the entities of the
// playlist: dimmed until it is in, on the selection color once it is.
.addition-shot {
  border-radius: var(--radius-md);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  // (a margin: Safari 14.0 has no flex gap)
  margin: 0 var(--space-1) var(--space-1) 0;
  opacity: 0.6;
  padding: var(--space-2);
  position: relative;
  text-align: center;
  transition:
    background-color var(--duration-fast) ease,
    opacity var(--duration-fast) ease;
  border: 1px solid transparent;
  // the 150px thumbnail, the padding and the border
  width: 168px;

  &:hover {
    background: var(--background-hover);
    opacity: 1;
  }

  &.playlisted {
    @include selected;
    opacity: 1;
  }
}

span.thumbnail-picture {
  margin-bottom: 2px;
}

.add-sequence {
  margin: 0 0 var(--space-1) var(--space-2);
}

// The buttons of the addition panel lie flat on it, like the entities they
// add.
.addition-header .button,
.entity-group-title .button {
  background: $dark-grey-2;
  border: 1px solid $dark-grey-light;
  border-radius: var(--radius-md);
  font-weight: 500;
  transition:
    background-color var(--duration-fast) ease,
    border-color var(--duration-fast) ease;

  &:hover:not([disabled]) {
    background: var(--background-hover);
  }
}

// the addition the search asks for is the action of the moment
.addition-header .button.add-selection {
  @include selected;
  color: var(--text-strong);
  margin-left: 0;

  &:hover:not([disabled]) {
    background: rgba(var(--selectable-accent-rgb), 0.35);
    border-color: var(--selectable-accent);
  }
}

// The player lies on the grey of the panels, which is its own.
.playlist-column {
  background: var(--background-panel);
  flex: 1;
  overflow: hidden;
}

// The .page prefix outweighs the global button colors.
.page .playlist-column {
  button,
  h2.entity-group-title {
    color: white;
  }
}

.playlisted-shot-name {
  color: var(--text);
  font-size: var(--font-size-sm);
  font-weight: 500;
}

.playlist-date {
  white-space: nowrap;
}

.entity-group-title {
  align-items: center;
  border-bottom: 1px solid $dark-grey-light;
  display: flex;
  font-size: var(--font-size-md);
  justify-content: space-between;
  margin: var(--space-4);
  padding-bottom: var(--space-2);

  .button {
    margin-left: var(--space-2);
  }
}

.addition-header {
  background: var(--background-panel);
  border-top: 1px solid $dark-grey-light;
  height: 110px;
  padding: 0 var(--space-4);

  .subtitle {
    margin-top: var(--space-4);
  }
}

.addition-section {
  background: var(--background-panel);
  overflow-y: auto;
  height: calc(100% - 420px);
}

h2 {
  font-weight: 600;
  color: var(--text-alt);
}

.toggled {
  padding: var(--space-4) 0.1em;
  max-width: 50px;

  .flexrow {
    align-items: center;
    justify-content: center;
    margin-bottom: var(--space-4);
  }

  // the frame of the row left around the thumbnail tells the selection
  .playlist-item {
    padding: 3px;
  }
  .playlist-item-content {
    height: 30px;
  }
}

.playlist-not-found {
  max-width: 800px;
  margin: 0 auto var(--space-4);
  text-align: center;
}

.playlist-column.no-selection {
  padding: var(--space-7);
  overflow: auto;

  .recent-playlist {
    position: relative;
    height: 320px;
    max-width: 800px;
    margin: auto;
    margin-bottom: var(--space-4);
    overflow: hidden;
    background: $dark-grey-lightmore;
    border: 2px solid $dark-grey;
    box-shadow: var(--shadow-md);
    border-radius: var(--radius-lg);
    padding: 0;
    width: 100%;
    transition: transform 0.6s ease;

    img {
      border-top-left-radius: var(--radius-md);
      border-top-right-radius: var(--radius-md);
    }

    &:hover {
      transform: scale(1.03);
    }

    .playlist-infos {
      background-color: rgb(0, 0, 0, 0.2);
      position: absolute;
      bottom: 0;
      right: 0;
      left: 0;
      padding: var(--space-1) var(--space-4);
      height: 65px;
    }

    h3 {
      color: white;
      font-size: var(--font-size-xl);
      font-weight: 600;
    }
    span {
      display: block;
    }

    // The loading cards: the picture, then the name, the date and the task
    // type of the band.
    &.skeleton-enter {
      pointer-events: none;

      .preview {
        background: rgba(var(--skeleton-rgb), 0.15);
        border-radius: 0;
        height: calc(100% - 65px);
      }

      .title {
        height: 18px;
        margin-bottom: 10px;
        width: 220px;
      }

      .date {
        height: 10px;
        width: 140px;
      }

      .task-type {
        border-radius: 0;
        height: 24px;
        width: 90px;
      }
    }
  }

  .empty-explanation {
    color: $white;
  }

  .big {
    font-size: var(--font-size-lg);
    margin-top: var(--space-4);
    padding: var(--space-2) var(--space-4);
    height: auto;
  }
}

.top-section {
  align-items: flex-start;
}

.thumbnail-picture,
.playlist-thumbnail {
  border-radius: var(--radius-sm);
}

.task-type-dot {
  border-radius: 50%;
  flex-shrink: 0;
  height: 8px;
  margin-right: var(--space-1);
  width: 8px;
}

.playlist-item-content .thumbnail-picture {
  flex-shrink: 0;
  margin-bottom: 0;
  object-fit: cover;
}

// the way back to the list, for the phones that show one column at a time
.back-to-list {
  display: none;
}

// A phone shows one column at a time: the list, read-only, then the playlist
// it opens.
@media screen and (max-width: 768px) {
  .page .columns {
    display: flex;
    flex-direction: column;
    margin: 0;
  }

  .playlist-list-column {
    border-radius: 0;
    flex: 1 1 auto;
    margin: 0;
    max-width: none;
    padding: var(--space-2);

    &.playlist-open {
      display: none;
    }

    .list-toggle,
    .new-playlist-button {
      display: none;
    }
  }

  // the recent playlists repeat the list
  .playlist-column.recent-playlists {
    display: none;
  }

  .playlist-column.no-selection {
    padding: var(--space-4) var(--space-2);

    .big {
      display: none;
    }
  }

  .back-to-list {
    align-items: center;
    align-self: stretch;
    color: $white-grey;
    display: flex;
    padding: 0 var(--space-2);
  }
}

// over the thumbnail, inside the padding of the card and above its name
.entity-loading-spinner {
  align-items: center;
  background: rgba(0, 0, 0, 0.5);
  border-radius: var(--radius-sm);
  bottom: 30px;
  display: flex;
  justify-content: center;
  left: var(--space-2);
  right: var(--space-2);
  position: absolute;
  top: var(--space-2);
}
</style>
