<template>
  <div class="flexrow wrapper">
    <div
      :class="{
        'playlisted-entity': true,
        playing: isPlaying
      }"
      @click.prevent="onPlayClick"
    >
      <div class="thumbnail-wrapper">
        <span
          class="remove-button flexrow-item"
          :title="$t('playlists.remove')"
          @click.stop.prevent="onRemoveClick"
          v-if="!readOnly && (isCurrentUserManager || isCurrentUserSupervisor)"
        >
          <x-icon />
        </span>
        <light-entity-thumbnail
          width="150px"
          height="103px"
          :extension="entity.preview_file_extension"
          :preview-file-id="previewFileId"
          :url-prefix="urlPrefix"
          with-extension
        />
      </div>

      <div
        class="entity-title"
        :class="{ 'with-status': taskStatus }"
        :style="{ '--status-color': taskStatus?.color }"
        :title="taskStatus ? taskStatus.name : ''"
      >
        {{ entity.parent_name }} / {{ entity.name }}
      </div>

      <template v-if="!readOnly">
        <div
          class="preview-choice"
          @click.stop
          v-if="taskTypeOptions.length > 0"
        >
          <combobox
            :disabled="!canChangeVersion"
            :thin="true"
            :width="150"
            :with-margin="false"
            :options="taskTypeOptions"
            v-model="taskTypeId"
          />
          <combobox
            class="version-combo"
            :disabled="!canChangeVersion"
            :thin="true"
            :width="150"
            :with-margin="false"
            :options="previewFileOptions"
            v-model="previewFileId"
          />
        </div>
        <div v-else>
          {{ $t('playlists.no_preview') }}
        </div>
      </template>
      <div class="preview-meta" v-else-if="readOnlyTaskType">
        <task-type-name
          :task-type="readOnlyTaskType"
          :is-link="false"
          :thin="true"
        />
        <span class="revision" v-if="entity.preview_file_revision">
          v{{ entity.preview_file_revision }}
        </span>
      </div>
    </div>

    <div
      :id="'drop-area-' + entity.id"
      class="drop-area"
      :class="{ 'is-over': isDropTarget }"
      @dragover="onDragover"
      @dragleave="onDragleave"
      @drop="onDropped"
      v-if="!readOnly"
    ></div>
  </div>
</template>

<script setup>
/*
 * Widget to describe an entity listed in a playlist. It allows to select a
 * given prevision for a given task type for current entity.
 * It fires events about drag'n'drop reordering too.
 */
import { XIcon } from '@lucide/vue'
import { firstBy } from 'thenby'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStore } from 'vuex'

import { formatRevision } from '@/lib/preview'

import Combobox from '@/components/widgets/Combobox.vue'
import LightEntityThumbnail from '@/components/widgets/LightEntityThumbnail.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const DRAG_ELSEWHERE_EVENTS = ['dragover', 'dragend', 'drop']

// The strings a drag carries for an entry without preview.
const UNSET_PREVIEW_FILE_IDS = new Map([
  ['null', null],
  ['undefined', undefined]
])

const store = useStore()

const props = defineProps({
  entity: {
    type: Object,
    default: () => ({})
  },
  index: {
    type: Number,
    default: 0
  },
  isPlaying: {
    type: Boolean,
    default: false
  },
  readOnly: {
    type: Boolean,
    default: false
  },
  urlPrefix: {
    type: String,
    default: ''
  }
})

const emit = defineEmits([
  'entity-dropped',
  'play-click',
  'preview-changed',
  'remove-entity'
])

const isDropTarget = ref(false)
const previewFileId = ref(props.entity.preview_file_id)
const taskTypeId = ref(null)

let dropArea = null

const canChangeVersion = computed(
  () => store.getters.clientAccess.isPlaylistVersionChangeAllowed
)
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserSupervisor
)
const playlistEntryMap = computed(() => store.getters.playlistEntryMap)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const currentProduction = computed(() => store.getters.currentProduction)

const previewFileOptions = computed(() => {
  if (props.readOnly) return []
  const files = previewFiles.value[taskTypeId.value] || []
  return files.map(previewFile => ({
    label: formatRevision(previewFile.revision, currentProduction.value),
    value: previewFile.id
  }))
})

// A revision another entry of the entity holds is left out: the playlist
// would hold the same revision of the entity twice.
const isFreePreviewFile = previewFile =>
  !playlistEntryMap.value?.has(`${props.entity.id}-${previewFile.id}`) ||
  previewFile.id === props.entity.preview_file_id

const previewFiles = computed(() => {
  if (props.readOnly) return {}
  return Object.fromEntries(
    Object.entries(props.entity.preview_files).map(([taskTypeId, files]) => [
      taskTypeId,
      files.filter(isFreePreviewFile)
    ])
  )
})

const readOnlyTaskType = computed(() => {
  if (!props.readOnly) return null
  if (props.entity.preview_file_task_type) {
    return props.entity.preview_file_task_type
  }
  const taskId = props.entity.preview_file_task_id
  const task = taskMap.value?.get(taskId)
  return (task && taskTypeMap.value?.get(task.task_type_id)) || null
})

const taskStatus = computed(() => {
  if (props.readOnly) return null
  const taskId = props.entity.preview_file_task_id
  if (taskId) {
    const task = taskMap.value?.get(taskId)
    if (!task) return null
    return taskStatusMap.value?.get(task.task_status_id) || null
  }
  return null
})

const taskTypeOptions = computed(() => {
  if (props.readOnly) return []
  return previewFiles.value
    ? Object.keys(previewFiles.value)
        .filter(id => previewFiles.value[id].length > 0)
        .map(id => taskTypeMap.value?.get(id))
        .filter(Boolean)
        .sort(firstBy('priority', 1).thenBy('name'))
        .map(taskType => ({
          label: taskType.name,
          value: taskType.id
        }))
    : []
})

const getTaskTypeIdForPreviewFile = (taskTypeIds, previewFileId) => {
  return taskTypeIds.find(taskTypeId => {
    const files = props.entity.preview_files[taskTypeId]
    return files.some(previewFile => previewFile.id === previewFileId)
  })
}

const setCurrentParameters = () => {
  // Find task type matching current preview.
  const taskTypeIds = Object.keys(props.entity.preview_files)
  if (taskTypeIds.length > 0) {
    if (props.entity.preview_file_id) {
      taskTypeId.value = getTaskTypeIdForPreviewFile(
        taskTypeIds,
        props.entity.preview_file_id
      )
    }
    if (!taskTypeId.value) {
      taskTypeId.value = taskTypeIds[0]
    }
  }
}

const onPlayClick = () => {
  emit('play-click', props.index)
}

const onRemoveClick = event => {
  event.preventDefault()
  event.stopPropagation()
  emit('remove-entity', {
    entity: props.entity,
    previewFileId: previewFileId.value
  })
}

// A fast drag leaves an area without its dragleave, and its mark would stay:
// a dragover anywhere else in the page, or the end of the drag, removes it.
const onDragElsewhere = event => {
  if (event.type !== 'dragover' || event.target !== dropArea) onDragleave()
}

const onDragleave = () => {
  isDropTarget.value = false
  DRAG_ELSEWHERE_EVENTS.forEach(type =>
    document.removeEventListener(type, onDragElsewhere, true)
  )
}

const onDragover = event => {
  event.preventDefault()
  if (!isDropTarget.value) {
    dropArea = event.currentTarget
    isDropTarget.value = true
    DRAG_ELSEWHERE_EVENTS.forEach(type =>
      document.addEventListener(type, onDragElsewhere, true)
    )
  }
}

const onDropped = event => {
  // Cancel the drop so a foreign drag (OS file) can't trigger the
  // browser's default open-file action over the app.
  event.preventDefault()
  onDragleave()
  // An entry without preview drags its unset id as a string, while the
  // entities dragged from the addition panel carry none.
  const dragged = event.dataTransfer.getData('previewFileId')
  emit('entity-dropped', {
    before: {
      entity_id: props.entity.id,
      preview_file_id: previewFileId.value
    },
    after: {
      entity_id: event.dataTransfer.getData('entityId'),
      preview_file_id: UNSET_PREVIEW_FILE_IDS.has(dragged)
        ? UNSET_PREVIEW_FILE_IDS.get(dragged)
        : dragged
    }
  })
}

watch(taskTypeId, () => {
  // Set current preview was last preview selected. If there is no preview
  // matching this task type, it selects the first preview available for
  // this task type.
  const files = (props.entity.preview_files[taskTypeId.value] || []).filter(
    isFreePreviewFile
  )
  if (files.length > 0) {
    const isPreviewFile = files.some(previewFile => {
      return previewFile.id === props.entity.preview_file_id
    })
    if (isPreviewFile) {
      previewFileId.value = props.entity.preview_file_id
    } else {
      previewFileId.value = files[0].id
    }
  }
})

watch(previewFileId, (newValue, oldValue) => {
  let previewFile = null
  const files = props.entity.preview_files[taskTypeId.value]
  if (files && files.length > 0) {
    previewFile = files.find(file => file.id === newValue)
  }
  emit('preview-changed', {
    entity: props.entity,
    previewFile,
    previousPreviewFileId: oldValue
  })
})

watch(
  () => props.entity.preview_file_id,
  () => {
    if (previewFileId.value !== props.entity.preview_file_id) {
      previewFileId.value = props.entity.preview_file_id
    }
  }
)

onBeforeUnmount(onDragleave)

onMounted(() => {
  setCurrentParameters()
})
</script>

<style lang="scss" scoped>
.wrapper {
  align-items: stretch;
  position: relative;
}

.drop-area {
  width: 15px;
  height: 220px;
  position: relative;
  transition: width var(--duration-slow) ease;

  &.is-over {
    width: 60px;
  }

  // Where the dragged entity will land. Drawn inside the area, not with
  // margins around it: the pointer would leave the area as it opens.
  // (the four sides: Safari 14.0 has no inset)
  &.is-over::after {
    background: rgba(var(--selectable-accent-rgb), 0.15);
    border: 2px dashed var(--selectable-accent);
    border-radius: var(--radius-md);
    bottom: 0;
    content: '';
    left: var(--space-2);
    position: absolute;
    right: var(--space-2);
    top: 0;
  }
}

.playlisted-entity {
  border: 3px solid transparent;
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-sm);
  background: $dark-grey-lighter;
  display: flex;
  flex-direction: column;
  min-width: 150px;
  padding: 4px;

  &:hover {
    border: 3px solid var(--selectable-accent);
  }

  &.playing {
    border: 3px solid $green;
  }
}

.entity-title {
  color: $white;
  cursor: pointer;
  font-size: var(--font-size-sm);
  margin-bottom: var(--space-2);
  max-width: 150px;
  padding-bottom: 5px;
  word-wrap: anywhere;

  // the color of the task status, which a page may draw its own way
  &.with-status {
    border-bottom: 2px solid var(--status-color);
  }
}

.thumbnail-wrapper {
  position: relative;
  cursor: pointer;
  // the box is black in both themes: the dark shimmer band suits it
  --thumbnail-shimmer: rgba(255, 255, 255, 0.12);

  :deep(.thumbnail-picture) {
    background-color: #000;
  }

  :deep(.thumbnail-extension) {
    color: $white-grey;
  }
}

.version-combo {
  margin-top: 0.1em;
}

.preview-meta {
  align-items: center;
  color: $white-grey;
  display: flex;
  font-size: var(--font-size-xs);
  gap: var(--space-1);
  justify-content: space-between;
  max-width: 150px;

  .revision {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
  }
}

.remove-button {
  position: absolute;
  width: 20px;
  height: 20px;
  right: 0;
  margin: var(--space-1);
  border-radius: var(--radius-pill);
  text-align: center;
  background: rgba(0, 0, 0, 0.3);
  cursor: pointer;
  z-index: 10;

  &:hover {
    background: rgba(0, 0, 0, 0.2);
  }

  svg {
    width: 10px;
    height: 10px;
  }
}
</style>
