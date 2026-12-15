<template>
  <div ref="root" class="news-entry">
    <div v-if="previewMode === 'comments'">
      <div
        :class="{
          'news-line': true,
          'timeline-entry': true,
          flexrow: true,
          selected: isSelected,
          'is-new': isNew
        }"
        role="button"
        tabindex="0"
        @click.prevent="$emit('select', news)"
        @keydown.enter.prevent="$emit('select', news)"
      >
        <span
          :class="{
            dot: true,
            red: hasRetakeValue,
            green: hasDoneValue
          }"
        ></span>
        <span class="date flexrow-item">
          {{ formatTime(news.created_at) }}
        </span>

        <div class="flexrow-item production-name-wrapper" v-if="isStudio">
          <production-name
            :production="productionMap.get(news.project_id)"
            only-avatar
          />
        </div>

        <people-avatar
          class="flexrow-item"
          :person="personMap.get(news.author_id)"
          :size="30"
          :is-link="false"
          v-if="personMap.get(news.author_id)"
        />

        <div class="flexrow-item task-type-wrapper">
          <task-type-name
            class="task-type-name"
            :task-type="taskType"
            :production-id="news.project_id"
          />
        </div>

        <div class="flexrow-item validation-wrapper">
          <validation-tag
            class="validation-tag"
            :task="task"
            :is-static="true"
            :thin="!news.change"
          />
        </div>

        <div class="flexrow-item comment-content">
          <div class="news-info flexrow">
            <span class="flexrow-item flexrow">
              <entity-thumbnail
                class="ml1 entity-thumbnail mr1 flexrow-item"
                :entity="{
                  id: news.task_entity_id,
                  preview_file_id: news.entity_preview_file_id
                }"
                :with-link="false"
              />
              <span class="strong ml05">
                {{ news.full_entity_name }}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>

    <div
      class="preview"
      v-if="news.preview_file_id && previewMode === 'previews'"
    >
      <div
        :class="{
          'news-line': true,
          'timeline-entry': true,
          flexrow: true,
          selected: isSelected,
          'is-new': isNew
        }"
        role="button"
        tabindex="0"
        @click.prevent="$emit('select', news)"
        @keydown.enter.prevent="$emit('select', news)"
      >
        <span
          :class="{
            dot: true,
            red: hasRetakeValue,
            green: hasDoneValue
          }"
        ></span>
        <span class="date flexrow-item">
          {{ formatTime(news.created_at) }}
        </span>

        <people-avatar
          class="flexrow-item"
          :person="personMap.get(news.author_id)"
          :size="30"
          v-if="personMap.get(news.author_id)"
        />

        <div class="flexrow-item task-type-wrapper">
          <task-type-name
            class="task-type-name"
            :task-type="taskType"
            :production-id="news.project_id"
          />
        </div>

        <div class="flexrow-item comment-content">
          <div class="news-info flexrow">
            <span class="flexrow-item flexrow">
              <entity-thumbnail
                class="ml1"
                :entity="{
                  id: news.task_entity_id,
                  preview_file_id: news.entity_preview_file_id
                }"
                :with-link="false"
                v-if="news.entity_preview_file_id"
              />
              <span class="strong ml05 flexrow-item">
                {{ news.full_entity_name }}
              </span>
            </span>
          </div>
        </div>
      </div>

      <div
        ref="playerWrapper"
        class="has-text-centered"
        :style="isPlayerShown ? null : { height: `${playerHeight || 300}px` }"
      >
        <preview-player
          :canvas-id="canvasId"
          :previews="previews"
          :task="previewPlayerTask"
          :read-only="true"
          :light="true"
          :big="true"
          v-if="isPlayerShown"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useStore } from 'vuex'

import { useTime } from '@/composables/time'
import { latestPreviewFileStatus } from '@/lib/preview'

import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'
import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import ProductionName from '@/components/widgets/ProductionName.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

const store = useStore()
const { formatTime } = useTime()

const props = defineProps({
  canvasId: { type: String, required: true },
  isNew: { type: Boolean, default: false },
  isSelected: { type: Boolean, default: false },
  isStudio: { type: Boolean, default: false },
  news: { type: Object, required: true },
  previewMode: { type: String, default: 'comments' }
})

defineEmits(['select'])

// Template refs

const playerWrapper = ref(null)
const root = ref(null)
defineExpose({ root })

// State

// Only the rows on screen hold a player: a long feed of videos loading at
// once starves the requests of the page, and of the next page left to.
const isPlayerShown = ref(false)
// The row keeps its height without its player, or the feed jumps.
const playerHeight = ref(null)
let observer = null

// Computed

const personMap = computed(() => store.getters.personMap)
const previewFileStatusMap = computed(() => store.getters.previewFileStatusMap)
const productionMap = computed(() => store.getters.productionMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

// Zou builds a picture in a job: the registry follows its status, which a
// news read while it was processing must not undo.
const previews = computed(() =>
  props.news.preview_files?.map(previewFile => ({
    ...previewFile,
    status: latestPreviewFileStatus(
      previewFile.status,
      previewFileStatusMap.value?.get(previewFile.id)
    )
  }))
)

const task = computed(() => ({
  id: props.news.task_id,
  task_status_id: props.news.task_status_id,
  task_type_id: props.news.task_type_id,
  episode_id: props.news.episode_id
}))

const taskType = computed(() => {
  const entry = taskTypeMap.value.get(props.news.task_type_id)
  return entry ? { ...entry, episode_id: props.news.episode_id } : null
})

const previewPlayerTask = computed(() => ({
  id: props.news.task_id,
  project_id: props.news.project_id,
  task_type_id: props.news.task_type_id,
  assignees: []
}))

const hasRetakeValue = computed(() => {
  const status = taskStatusMap.value.get(props.news.task_status_id)
  return status ? props.news.change && status.is_retake : false
})

const hasDoneValue = computed(() => {
  const status = taskStatusMap.value.get(props.news.task_status_id)
  return status ? props.news.change && status.is_done : false
})

// Lifecycle

onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && playerWrapper.value) {
      playerHeight.value = playerWrapper.value.offsetHeight
    }
    isPlayerShown.value = entry.isIntersecting
  })
  observer.observe(root.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>

<style lang="scss" scoped>
.timeline-entry {
  position: relative;
}

.timeline-entry .dot {
  position: absolute;
  display: block;
  left: -34px;
  background: $blue-light;
  width: 9px;
  height: 9px;
  border-radius: var(--radius-sm);

  &.red {
    background: $red;
  }

  &.green {
    background: $light-green;
  }
}

.task-type-wrapper {
  min-width: 100px;
}

.validation-wrapper {
  min-width: 80px;
}

.date {
  min-width: 30px;
  font-size: var(--font-size-2xs);
  color: var(--text-alt);
}

.news-info {
  vertical-align: middle;

  span,
  a {
    vertical-align: middle;
    display: inline-flex;
    align-items: center;
  }
}

.news-line {
  padding-left: var(--space-4);
  align-items: middle;
  border: 3px solid transparent;
  cursor: pointer;
  margin-bottom: 1px;
  padding-top: var(--space-1);
  padding-bottom: var(--space-1);
  border-radius: var(--radius-md);
  transition: border var(--duration-fast) linear;

  &:hover,
  &:active {
    border: 3px solid var(--selectable-accent);
  }

  &.selected {
    border: 3px solid var(--background-selected);
  }

  // Real-time arrival highlight: slide in + pulse fade.
  &.is-new {
    animation:
      news-arrival-slide 0.35s ease-out forwards,
      news-arrival-pulse 2.4s ease-out 0.35s forwards;
  }
}

@keyframes news-arrival-slide {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes news-arrival-pulse {
  0% {
    background: rgba($light-green, 0.18);
  }
  100% {
    background: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .news-line.is-new {
    animation: none;
  }
}

.preview {
  margin: 0 auto var(--space-7) auto;
  max-width: 800px;
}

.preview .news-line .dot {
  left: -54px;
}

.dark {
  .dot,
  .big-dot {
    background: $blue;
  }

  .selected .date {
    color: $light-grey;
  }
}

// Mobile: hide the timeline dot — the rail is also gone in
// ProductionNewsFeed under 768px, so the orphan dot adds nothing.
// Reset the min-widths on task-type / validation / date so short tags
// (e.g. "WIP", "DONE") hug their content instead of floating in 100px /
// 80px reserved space. The .comment-content (entity thumbnail + name)
// wraps to a second line via `flex-basis: 100%`.
@media screen and (max-width: 768px) {
  .timeline-entry .dot {
    display: none;
  }

  .news-line {
    flex-wrap: wrap;
    padding-left: var(--space-2);
    row-gap: var(--space-1);
  }

  .task-type-wrapper,
  .validation-wrapper,
  .date {
    min-width: 0;
  }

  .comment-content {
    flex-basis: 100%;
    margin-top: 0.1em;
    // Align the entity thumbnail with the avatar on the first line
    // (production-avatar in studio mode, people-avatar in project mode).
    // Approx = `.date` width (~30px) + `.flexrow-item` margin-right (1rem).
    padding-left: calc(30px + var(--space-4));
  }
}
</style>
