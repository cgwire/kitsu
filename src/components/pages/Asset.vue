<template>
  <panel-layout
    class="asset entity-page xyz-in"
    xyz="fade"
    :side="hasSidePanel"
    side-drawer
    :side-focused="isDrawerOpen"
    v-if="currentProduction"
  >
    <template #filters>
      <div class="page-header flexrow">
        <router-link
          class="flexrow-item has-text-centered back-link ml1"
          :title="$t('main.back')"
          :to="assetsPath"
        >
          <corner-left-up-icon />
        </router-link>
        <span class="flexrow-item ml2">
          <entity-thumbnail
            class="entity-thumbnail"
            :entity="currentAsset"
            :empty-width="100"
            :empty-height="60"
            :width="100"
            v-if="currentAsset"
          />
        </span>
        <div class="entity-title flexrow-item">
          {{ title }}
        </div>
        <div class="filler"></div>
        <div
          class="ready-for flexrow block mr0 flexrow-item mt1 mb0"
          v-if="
            currentAsset &&
            currentAsset.ready_for &&
            currentAsset.ready_for !== 'None'
          "
        >
          <span class="flexrow-item">
            {{ $t('assets.fields.ready_for') }}
          </span>
          <task-type-name
            class="flexrow-item"
            :task-type="taskTypeMap.get(currentAsset.ready_for)"
          />
        </div>
        <router-link
          class="flexrow-item has-text-centered back-link ml1"
          :title="$t('main.previous_entity')"
          :to="previousEntityPath"
          v-if="previousEntityPath && entityList.length > 1"
        >
          <chevron-left-icon />
        </router-link>
        <router-link
          class="flexrow-item has-text-centered back-link"
          :title="$t('main.next_entity')"
          :to="nextEntityPath"
          v-if="nextEntityPath && entityList.length > 1"
        >
          <chevron-right-icon />
        </router-link>
      </div>
    </template>

    <template #list>
      <div class="entity-data" v-if="!loadError">
        <route-section-tabs
          class="section-tabs"
          :active-tab="currentSection"
          :route="$route"
          :tabs="assetTabs"
        />

        <div class="flexrow mt1">
          <span
            class="tag tag-standby"
            v-if="
              currentSection === 'casting' && currentAsset?.is_casting_standby
            "
          >
            {{ $t('breakdown.fields.standby') }}
          </span>
          <div class="filler"></div>
          <template v-if="currentSection === 'schedule'">
            <span class="flexrow-item mt05">
              {{ $t('schedule.zoom_level') }}:
            </span>
            <combobox-number
              class="zoom-level flexrow-item"
              is-simple
              :options="zoomOptions"
              v-model="zoomLevel"
            />
            <button-simple
              class="flexrow-item today-button"
              icon="clock"
              :text="$t('schedule.today')"
              @click="scrollScheduleToToday"
              v-if="scheduleItems[0].children.length > 0"
            />
          </template>
        </div>

        <div class="flexcolumn infos" v-show="currentSection === 'infos'">
          <entity-task-list
            class="task-list"
            :entries="localTasks"
            :is-loading="!currentAsset"
            :selected-task-id="currentTask?.id"
            :is-error="false"
            @task-selected="onTaskSelected"
          />
        </div>

        <div
          class="flexcolumn information"
          v-show="currentSection === 'information'"
        >
          <button-simple
            class="edit-button"
            icon="edit"
            :title="$t('assets.edit_title')"
            @click="showEditModal"
            v-if="isCurrentUserManager && currentAsset"
          />
          <div class="table-body metadata-infos">
            <table class="datatable no-header" v-if="currentAsset">
              <tbody class="table-body">
                <tr class="datatable-row">
                  <td class="field-label">
                    {{ $t('assets.fields.description') }}
                  </td>
                  <description-cell :entry="currentAsset" :full="true" />
                </tr>
                <tr
                  :key="descriptor.id"
                  class="datatable-row"
                  v-for="descriptor in assetMetadataDescriptors"
                >
                  <td class="field-label">{{ descriptor.name }}</td>
                  <td>
                    <metadata-value
                      :descriptor="descriptor"
                      :entity="currentAsset"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <entity-chat
          :entity="currentAsset"
          :name="currentAsset?.full_name"
          v-if="currentSection === 'chat'"
        />

        <div class="entity-casting" v-show="currentSection === 'casting'">
          <template v-if="currentAsset">
            <div v-if="currentAsset.castInShotsBySequence?.[0]?.length > 0">
              <div class="casting-title flexrow">
                <page-subtitle
                  class="flexrow-item"
                  :text="
                    $t('assets.casted_in_shots', { count: nbShotsCastedIn })
                  "
                />
                <div class="filler"></div>
                <button-simple
                  class="flexrow-item"
                  icon="grid"
                  :active="castingView === 'cards'"
                  :title="$t('breakdown.view_as_cards')"
                  @click="castingView = 'cards'"
                />
                <button-simple
                  class="flexrow-item"
                  icon="list"
                  :active="castingView === 'list'"
                  :title="$t('breakdown.view_as_list')"
                  @click="castingView = 'list'"
                />
                <button-simple
                  class="flexrow-item"
                  icon="film"
                  :title="$t('playlists.view_as_playlist')"
                  @click="viewPlaylist(castInShots, 'shot')"
                />
                <button-simple
                  class="flexrow-item is-hidden-mobile"
                  icon="export"
                  :title="$t('main.csv.export_file')"
                  @click="exportCastIn"
                />
              </div>
              <template
                v-if="
                  currentAsset.castInShotsBySequence?.[0]?.[0]?.sequence_name
                "
              >
                <div
                  class="casting-group"
                  :key="sequenceShots[0]?.sequence_name"
                  v-for="sequenceShots in currentAsset.castInShotsBySequence ||
                  []"
                >
                  <div class="casting-group-header flexrow">
                    <span class="flexrow-item group-name">
                      {{ sequenceShots[0]?.sequence_name }}
                    </span>
                    <span class="flexrow-item tag">
                      {{ sequenceShots.length }}
                    </span>
                    <div class="filler"></div>
                    <button-simple
                      class="flexrow-item"
                      icon="film"
                      :title="$t('playlists.view_as_playlist')"
                      @click="viewPlaylist(sequenceShots, 'shot')"
                    />
                  </div>
                  <div class="casting-grid" v-if="castingView === 'cards'">
                    <router-link
                      class="casting-card"
                      :key="shot.shot_id"
                      :to="shotPath(shot)"
                      v-for="shot in sequenceShots"
                    >
                      <div class="card-preview">
                        <entity-preview
                          cover
                          is-rounded-top-border
                          :entity="shot"
                          :empty-width="200"
                          :empty-height="112"
                          :show-movie="false"
                        />
                        <button-simple
                          class="remove-button"
                          icon="remove"
                          :title="$t('breakdown.remove_from_casting')"
                          @click.prevent.stop="
                            uncastAsset(shot.shot_id, currentAsset.id)
                          "
                          v-if="isCurrentUserManager"
                        />
                        <span
                          class="nb-occurences"
                          v-if="shot.nb_occurences > 1"
                        >
                          {{ shot.nb_occurences }}
                        </span>
                      </div>
                      <div class="card-description">
                        <div class="card-name flexrow">
                          <span class="flexrow-item filler break-word">
                            {{ shot.shot_name }}
                          </span>
                          <span
                            class="asset-label flexrow-item"
                            :label="shot.label"
                          >
                            {{ shot.label || $t('breakdown.options.animate') }}
                          </span>
                        </div>
                      </div>
                    </router-link>
                  </div>
                  <casting-list
                    entity-type="shot"
                    :entries="sequenceShots"
                    :entity-path="shotPath"
                    :can-remove="isCurrentUserManager"
                    @remove="shot => uncastAsset(shot.shot_id, currentAsset.id)"
                    v-else
                  />
                </div>
              </template>
            </div>
            <empty-section
              :icon="ClapperboardIcon"
              :text="$t('assets.no_cast_in')"
              v-else-if="currentAsset.castingAssetsByType?.[0]?.length === 0"
            />
          </template>
          <table-info
            :is-loading="castIn.isLoading"
            :is-error="castIn.isError"
            variant="cards"
            v-else
          />

          <div
            v-if="
              currentAsset && currentAsset.castingAssetsByType?.[0]?.length > 0
            "
          >
            <div class="casting-title flexrow">
              <page-subtitle class="flexrow-item" :text="$t('assets.linked')" />
              <div class="filler"></div>
              <button-simple
                class="flexrow-item"
                icon="grid"
                :active="castingView === 'cards'"
                :title="$t('breakdown.view_as_cards')"
                @click="castingView = 'cards'"
              />
              <button-simple
                class="flexrow-item"
                icon="list"
                :active="castingView === 'list'"
                :title="$t('breakdown.view_as_list')"
                @click="castingView = 'list'"
              />
              <button-simple
                class="flexrow-item"
                icon="film"
                :title="$t('playlists.view_as_playlist')"
                @click="viewPlaylist(linkedAssets, 'asset')"
              />
              <button-simple
                class="flexrow-item is-hidden-mobile"
                icon="export"
                :title="$t('main.csv.export_file')"
                @click="exportCasting"
              />
            </div>
            <div
              class="casting-group"
              :key="typeAssets[0]?.asset_type_name"
              v-for="typeAssets in currentAsset.castingAssetsByType"
            >
              <div class="casting-group-header flexrow">
                <span class="flexrow-item group-name">
                  {{ typeAssets[0]?.asset_type_name }}
                </span>
                <span class="flexrow-item tag">{{ typeAssets.length }}</span>
                <div class="filler"></div>
                <button-simple
                  class="flexrow-item"
                  icon="film"
                  :title="$t('playlists.view_as_playlist')"
                  @click="viewPlaylist(typeAssets, 'asset')"
                />
              </div>
              <div class="casting-grid" v-if="castingView === 'cards'">
                <router-link
                  class="casting-card"
                  :key="asset.asset_id"
                  :to="assetPath(asset)"
                  v-for="asset in typeAssets"
                >
                  <div class="card-preview">
                    <entity-preview
                      cover
                      is-rounded-top-border
                      :entity="asset"
                      :empty-width="200"
                      :empty-height="112"
                      :show-movie="false"
                    />
                    <button-simple
                      class="remove-button"
                      icon="remove"
                      :title="$t('breakdown.remove_from_casting')"
                      @click.prevent.stop="
                        uncastAsset(currentAsset.id, asset.asset_id)
                      "
                      v-if="isCurrentUserManager"
                    />
                    <span class="nb-occurences" v-if="asset.nb_occurences > 1">
                      {{ asset.nb_occurences }}
                    </span>
                  </div>
                  <div class="card-description">
                    <div class="card-name flexrow">
                      <span class="flexrow-item filler break-word">
                        {{ asset.asset_name }}
                      </span>
                      <span
                        class="asset-label flexrow-item"
                        :label="asset.label"
                      >
                        {{ asset.label || $t('breakdown.options.animate') }}
                      </span>
                    </div>
                  </div>
                </router-link>
              </div>
              <casting-list
                entity-type="asset"
                :entries="typeAssets"
                :entity-path="assetPath"
                :can-remove="isCurrentUserManager"
                @remove="asset => uncastAsset(currentAsset.id, asset.asset_id)"
                v-else
              />
            </div>
          </div>
        </div>

        <div
          class="concepts"
          v-show="currentSection === 'concepts'"
          v-if="currentAsset"
        >
          <combobox-status
            :label="$t('main.status')"
            :task-status-list="taskStatusList"
            v-model="currentConceptStatus"
            v-if="linkedConcepts.length"
          />
          <div class="concept-list mt1" v-if="filteredLinkedConcepts.length">
            <concept-card
              :key="'concept-' + concept.id"
              :concept="concept"
              :selected="currentConcept?.id === concept.id"
              @click="selectConcept(concept)"
              v-for="concept in filteredLinkedConcepts"
            />
          </div>
          <empty-section
            :icon="ImageIcon"
            :text="$t('assets.no_concept')"
            v-else
          />
        </div>

        <div
          class="schedule mt1"
          v-if="scheduleItems[0].children.length > 0"
          v-show="currentSection === 'schedule'"
        >
          <error-text
            class="has-text-centered"
            :text="scheduleSaveErrorText"
            v-if="scheduleSaveErrorText"
          />
          <div class="wrapper">
            <schedule
              ref="scheduleWidget"
              :start-date="tasksStartDate"
              :end-date="tasksEndDate"
              :hierarchy="scheduleItems"
              :zoom-level="zoomLevel"
              :is-loading="false"
              :is-estimation-linked="true"
              :hide-root="true"
              :with-milestones="false"
              @item-changed="saveTaskScheduleItem"
              @estimation-changed="event => saveTaskScheduleItem(event.item)"
            />
          </div>
        </div>
        <empty-section
          :icon="CalendarIcon"
          :text="$t('main.empty_schedule')"
          v-else-if="currentSection === 'schedule'"
        />

        <entity-preview-files
          :entity="currentAsset"
          v-if="currentSection === 'preview-files'"
        />

        <entity-time-logs
          :entity="currentAsset"
          v-if="currentSection === 'time-logs'"
        />

        <entity-working-files
          :entity="currentAsset"
          v-if="currentSection === 'working-files'"
        />

        <entity-output-files
          :entity="currentAsset"
          v-if="currentSection === 'output-files'"
        />
      </div>
      <entity-load-error
        class="entity-data"
        :error="loadError"
        @reload="init()"
        v-else
      />
    </template>

    <template #side>
      <side-panel-close @click="closeDrawer" />
      <task-info
        :task="currentTask"
        entity-type="Asset"
        with-actions
        v-if="currentSection === 'infos'"
      >
        <entity-news class="news-column" :entity="currentAsset" />
      </task-info>
      <task-info entity-type="Concept" :task="currentConceptTask" v-else />
    </template>

    <div
      class="drawer-backdrop"
      :class="{ 'is-open': isDrawerOpen }"
      @click="closeDrawer"
      v-if="hasSidePanel"
    ></div>

    <view-playlist-modal
      active
      :entity-ids="playlist.entityIds"
      :entity-type="playlist.entityType"
      @cancel="playlist = null"
      v-if="playlist"
    />

    <edit-asset-modal
      :active="modals.edit"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :is-deleted="errors.editDeleted"
      :asset-to-edit="currentAsset"
      @cancel="modals.edit = false"
      @confirm="confirmEditAsset"
    />
  </panel-layout>
</template>

<script setup>
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClapperboardIcon,
  CornerLeftUpIcon,
  ImageIcon
} from '@lucide/vue'
import { useHead } from '@unhead/vue'
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onMounted,
  reactive,
  ref,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { useCastingView } from '@/composables/castingView'
import { isListOfPageLoaded, useEntity } from '@/composables/entity'
import { useHelpPage } from '@/composables/helpPage'
import { useIntroTour } from '@/composables/tours/intro'
import csv from '@/lib/csv'
import { isNotFound } from '@/lib/errors'
import { sortByName } from '@/lib/sorting'
import assetStore from '@/store/modules/assets'

import DescriptionCell from '@/components/cells/DescriptionCell.vue'
import PanelLayout from '@/components/layouts/PanelLayout.vue'
import CastingList from '@/components/lists/CastingList.vue'
import EntityTaskList from '@/components/lists/EntityTaskList.vue'
import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import EntityChat from '@/components/pages/entities/EntityChat.vue'
import EntityLoadError from '@/components/pages/entities/EntityLoadError.vue'
import EntityNews from '@/components/pages/entities/EntityNews.vue'
import EntityOutputFiles from '@/components/pages/entities/EntityOutputFiles.vue'
import EntityPreviewFiles from '@/components/pages/entities/EntityPreviewFiles.vue'
import EntityTimeLogs from '@/components/pages/entities/EntityTimeLogs.vue'
import EntityWorkingFiles from '@/components/pages/entities/EntityWorkingFiles.vue'
import Schedule from '@/components/schedule/Schedule.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxNumber from '@/components/widgets/ComboboxNumber.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ConceptCard from '@/components/widgets/ConceptCard.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import EntityPreview from '@/components/widgets/EntityPreview.vue'
import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import MetadataValue from '@/components/widgets/MetadataValue.vue'
import PageSubtitle from '@/components/widgets/PageSubtitle.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const ViewPlaylistModal = defineAsyncComponent(
  () => import('@/components/modals/ViewPlaylistModal.vue')
)

defineOptions({ name: 'asset' })

const { t } = useI18n()
const route = useRoute()
const store = useStore()
const clientAccess = computed(() => store.getters.clientAccess)

// State
// --------------------------------------------------------------------------
const castingView = useCastingView()
const currentAsset = ref(null)
const currentConcept = ref(null)
const currentConceptStatus = ref(null)
const currentConceptTask = ref(null)
const playlist = ref(null)
const scheduleWidget = ref(null)
const castIn = reactive({ isLoading: false, isError: false })
const errors = reactive({ edit: false, editDeleted: false })
const loading = reactive({ edit: false })
const modals = reactive({ edit: false })

// Computed
// --------------------------------------------------------------------------
const assetMetadataDescriptors = computed(
  () => store.getters.assetMetadataDescriptors
)
const assetSearchText = computed(() => store.getters.assetSearchText)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const linkedConcepts = computed(() => store.getters.linkedConcepts)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

// The list of the page, once loaded: a load replaces the cached array out of
// sight of Vue, and its scope and loading flag have it read again.
const entityList = computed(() =>
  isListOfPageLoaded(store.getters, 'asset') ? assetStore.cache.assets : []
)

const title = computed(() => {
  if (!currentAsset.value) return loadTitle.value
  return `${currentAsset.value.asset_type_name} / ${currentAsset.value.name}`
})

// The tasks of the asset shown, in the workflow of its type.
const localTasks = computed(() => {
  const asset = currentAsset.value
  if (!asset) return []
  return asset.tasks
    .map(taskId => taskMap.value.get(taskId))
    .filter(
      task =>
        task &&
        store.getters.isInAssetTypeWorkflow(
          asset.asset_type_id,
          task.task_type_id
        )
    )
})

const castInShots = computed(() =>
  (currentAsset.value?.castInShotsBySequence || []).flat()
)
const nbShotsCastedIn = computed(() => castInShots.value.length)

const linkedAssets = computed(() =>
  (currentAsset.value?.castingAssetsByType || []).flat()
)

const assetsPath = computed(() => {
  const path = {
    name: 'assets',
    params: { production_id: currentProduction.value.id },
    query: { search: assetSearchText.value || '' }
  }
  if (currentEpisode.value) {
    path.name = 'episode-assets'
    path.params.episode_id = currentEpisode.value.id
  }
  return path
})

const assetTabs = computed(() => [
  // the section of the tasks keeps its name: links and the default use it
  { label: t('main.tasks'), name: 'infos' },
  { label: t('main.label.metadata'), name: 'information' },
  { label: t('main.label.chat'), name: 'chat' },
  { label: t('main.label.concepts'), name: 'concepts' },
  { label: t('main.label.casting'), name: 'casting' },
  { label: t('main.label.schedule'), name: 'schedule' },
  { label: t('main.label.timelog'), name: 'time-logs' },
  { label: t('main.label.preview_files'), name: 'preview-files' },
  { label: t('main.label.working_files'), name: 'working-files' },
  { label: t('main.label.output_files'), name: 'output-files' }
])

const taskStatusList = computed(() => {
  const allStatusItem = {
    id: null,
    color: '#999',
    name: t('main.all'),
    short_name: t('main.all')
  }
  const conceptTaskStatusList = sortByName(
    Array.from(taskStatusMap.value.values()).filter(
      status => status.for_concept
    )
  )
  return [allStatusItem, ...conceptTaskStatusList]
})

// the task of the asset on its infos, the task of a concept on the concepts
const hasSidePanel = computed(
  () =>
    clientAccess.value.isTaskPanelVisible &&
    ['infos', 'concepts'].includes(currentSection.value)
)
const isDrawerOpen = computed(() =>
  Boolean(
    currentSection.value === 'infos' ? currentTask.value : currentConcept.value
  )
)

const filteredLinkedConcepts = computed(() =>
  currentConceptStatus.value
    ? linkedConcepts.value.filter(
        concept =>
          concept.tasks[0]?.task_status_id === currentConceptStatus.value
      )
    : linkedConcepts.value
)

// Functions
// --------------------------------------------------------------------------
const getCurrentAsset = async () => {
  const assetId = route.params.asset_id
  if (!assetId) return null
  let asset = assetStore.cache.assetMap.get(assetId) || null
  if (!asset) {
    await store.dispatch('loadAsset', assetId)
    asset = assetStore.cache.assetMap.get(assetId) || null
  }
  return asset
}

const uncastAsset = async (entityId, assetId) => {
  await store.dispatch('uncastAsset', { entityId, assetId })
  await loadCastingData()
}

const loadCastingData = async () => {
  castIn.isLoading = true
  castIn.isError = false
  try {
    await store.dispatch('loadAssetCastIn', currentAsset.value)
    await store.dispatch('loadAssetCasting', currentAsset.value)
    castIn.isLoading = false
    await store.dispatch('loadLinkedConcepts', currentAsset.value)
  } catch (err) {
    castIn.isLoading = false
    castIn.isError = true
    console.error(err)
  }
}

const scrollScheduleToStart = () => {
  scheduleWidget.value?.scrollToDate(scheduleItems.value[0].startDate)
}

const scrollScheduleToToday = () => {
  scheduleWidget.value?.scrollToToday()
}

const assetPath = asset => ({
  name: 'asset',
  params: {
    production_id: currentProduction.value.id,
    asset_id: asset.asset_id
  },
  query: { section: 'casting' }
})

const shotPath = shot => ({
  name: shot.episode_id ? 'episode-shot' : 'shot',
  params: {
    production_id: currentProduction.value.id,
    shot_id: shot.shot_id,
    episode_id: shot.episode_id ? shot.episode_id : undefined
  },
  query: { section: 'casting' }
})

// Close leaves the error of the last save: opening drops it.
const showEditModal = () => {
  errors.edit = false
  modals.edit = true
}

const confirmEditAsset = async form => {
  const data = { ...form, id: currentAsset.value.id }
  loading.edit = true
  errors.edit = false
  try {
    await store.dispatch('editAsset', data)
    // The store writes the changes into its cached asset out of sight of Vue: a
    // copy shows them, unless the page moved on to another asset.
    const asset = assetStore.cache.assetMap.get(data.id)
    if (asset && currentAsset.value?.id === data.id) {
      // The casting loads onto the asset shown, not onto the cached one.
      const { castIn, castInShotsBySequence, casting, castingAssetsByType } =
        currentAsset.value
      currentAsset.value = {
        ...asset,
        castIn,
        castInShotsBySequence,
        casting,
        castingAssetsByType
      }
    }
    modals.edit = false
  } catch (err) {
    console.error(err)
    errors.edit = true
    errors.editDeleted = isNotFound(err)
  }
  loading.edit = false
}

const closeTask = () => {
  if (currentTask.value) onTaskSelected(currentTask.value)
}

// the cast-in shots and the linked assets carry their id under their type
const viewPlaylist = (entities, entityType) => {
  playlist.value = {
    entityType,
    entityIds: entities.map(entity => entity[`${entityType}_id`])
  }
}

const exportCasting = () =>
  csv.generateCasting(
    t,
    currentProduction.value.name,
    title.value,
    linkedAssets.value
  )

// zou gives no label with the shots an asset is cast in.
const exportCastIn = () => {
  const name = csv.generateName([
    currentProduction.value.name,
    ...title.value.split(' / '),
    'cast_in'
  ])
  const headers = [
    t('shots.fields.sequence'),
    t('shots.fields.name'),
    t('breakdown.occurrences')
  ]
  const rows = castInShots.value.map(shot => [
    shot.sequence_name,
    shot.shot_name,
    shot.nb_occurences || 1
  ])
  csv.buildCsvFile(name, [headers, ...rows])
}

const closeDrawer = () =>
  currentSection.value === 'infos' ? closeTask() : closeConcept()

const closeConcept = () => {
  store.dispatch('clearSelectedConcepts')
  currentConcept.value = null
  currentConceptTask.value = null
}

const selectConcept = concept => {
  if (currentConcept.value?.id === concept.id) {
    closeConcept()
  } else {
    store.dispatch('clearSelectedConcepts')
    store.dispatch('addSelectedConcepts', new Map([[concept.id, concept]]))
    currentConcept.value = concept
    currentConceptTask.value = concept.tasks[0]
  }
}

const {
  init,
  loadError,
  loadTitle,
  currentSection,
  currentTask,
  zoomLevel,
  zoomOptions,
  scheduleItems,
  previousEntityPath,
  nextEntityPath,
  tasksStartDate,
  tasksEndDate,
  onTaskSelected,
  saveTaskScheduleItem,
  scheduleSaveErrorText
} = useEntity({
  type: 'asset',
  currentEntity: currentAsset,
  entityList,
  readEntity: getCurrentAsset,
  scheduleWidget,
  onEntityRead: (asset, isListRead) => {
    loadCastingData()
    if (!isListRead) setTimeout(scrollScheduleToStart, 100)
  },
  loadList: async () => {
    await store.dispatch('loadAssets')
    if (route.params.episode_id === 'main') {
      store.dispatch('setCurrentEpisode', 'main')
    }
    // Next tick is needed to wait for the episode change.
    await nextTick()
  }
})

// Watchers
// --------------------------------------------------------------------------
// Back or Forward can show another asset, or none, while the form is open: the
// form would switch to that asset and drop what was typed, or have nothing to
// save.
watch(currentAsset, (asset, previousAsset) => {
  if (asset?.id !== previousAsset?.id) modals.edit = false
})

watch(currentSection, () => {
  if (currentSection.value === 'schedule' && scheduleItems.value.length > 0) {
    scrollScheduleToStart()
  }
})

watch(zoomLevel, scrollScheduleToStart)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  store.dispatch('clearSelectedTasks')
  init()
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${title.value} - Kitsu`) })
useHelpPage('guides/production/manage-assets/')
useIntroTour('asset')
</script>

<style lang="scss" scoped>
@use '@/styles/entity-page.scss' as entity;

@include entity.page;
@include entity.casting;

.ready-for {
  margin-top: 0;
  margin-bottom: 0;
}

.field-label {
  width: 120px;
}

.concepts {
  flex: 1;
  overflow-y: auto;
}

.concept-list {
  color: var(--text);
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  // room for the selection ring and the hover lift of the cards
  padding: 4px 4px var(--space-4);
}

@media screen and (max-width: 768px) {
  .ready-for {
    display: none;
  }
}
</style>
