<template>
  <td
    :class="{
      canceled,
      disabled,
      selected: selectable && isSelected,
      validation: selectable
    }"
    :style="cellStyle"
    :role="taskHref ? undefined : 'button'"
    :tabindex="taskHref ? undefined : 0"
    @click="onClick"
    @keydown.enter.self.prevent="onClick"
  >
    <component
      :is="taskHref ? 'a' : 'div'"
      :class="{ 'task-link': taskHref }"
      :href="taskHref"
      :aria-label="`${column?.name || ''} - ${entity?.name || ''}`"
      @click="onTaskLinkClick"
    >
      <div class="wrapper full-wrapper" :style="wrapperStyle" v-if="!minimized">
        <div class="filler" v-if="contactSheet"></div>
        <div
          class="wrapper status-wrapper"
          :style="statusWrapperStyle"
          v-if="!minimized"
        >
          <template v-if="task">
            <span
              class="tag status-tag"
              :title="taskStatus.name"
              :style="tagStyle"
            >
              {{ taskStatus.short_name }}
            </span>
            <span class="filler" v-if="contactSheet"></span>
            <span
              :class="{
                priority: true,
                high: task.priority === 1,
                veryhigh: task.priority === 2,
                emergency: task.priority === 3
              }"
              :title="formatPriority(task.priority)"
              v-if="!isCurrentUserClient && !disabled && task.priority > 0"
            >
              {{ priority }}
            </span>
            <span
              class="casting-status"
              :class="{ 'casting-status-not-ready': !isCastingReady }"
              :title="castingTitle"
              v-if="!isCurrentUserClient && castingTitle"
            >
              <img
                src="@/assets/icons/casting-ready.png"
                :alt="castingTitle"
                v-if="isCastingReady"
              />
              <img
                src="@/assets/icons/casting-not-ready.png"
                :alt="castingTitle"
                v-else
              />
            </span>
          </template>
          <template v-if="isAssignees && !isCurrentUserClient && !disabled">
            <span
              class="avatar has-text-centered"
              :title="person.full_name"
              :style="{ backgroundColor: person.color }"
              :key="`avatar-${person.id}`"
              v-for="person in assignees"
            >
              <img
                loading="lazy"
                :alt="person.full_name"
                :src="person.avatarPath"
                v-if="person.has_avatar"
              />
              <span class="initials" v-else>{{ person.initials }}</span>
            </span>
          </template>
          <span
            class="subscribed"
            :title="$t('tasks.subscribed_to_notifications')"
            v-if="task?.is_subscribed"
          >
            <eye-icon :size="12" />
          </span>
        </div>
      </div>
      <div class="wrapper" v-else>
        <span class="tag status-tag" :style="tagStyle"> &nbsp; </span>
      </div>
    </component>
  </td>
</template>

<script setup>
import { EyeIcon } from '@lucide/vue'
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useStore } from 'vuex'

import { useFormat } from '@/composables/format'
import colors from '@/lib/colors'
import { sortPeople } from '@/lib/sorting'

const store = useStore()
const { formatPriority, formatPrioritySymbol } = useFormat()

const props = defineProps({
  canceled: { type: Boolean, default: false },
  castingTitle: { type: String, default: '' },
  clickable: { type: Boolean, default: true },
  column: { type: Object, default: null },
  columnY: { type: Number, default: 0 },
  contactSheet: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  hideTask: { type: Boolean, default: false },
  entity: { type: Object, default: null },
  isAssignees: { type: Boolean, default: true },
  isBorder: { type: Boolean, default: true },
  isCastingReady: { type: Boolean, default: false },
  left: { type: String, default: '0px' },
  minimized: { type: Boolean, default: false },
  rowX: { type: Number, default: 0 },
  selectable: { type: Boolean, default: true },
  selected: { type: Boolean, default: false },
  sticked: { type: Boolean, default: false },
  taskHref: { type: String, default: '' },
  taskTest: { type: Object, default: null }
})

const emit = defineEmits(['select', 'unselect'])

// The entity lists provide it: their cells follow the selection grid
// without a render of the list.
const isCellSelected = inject('isCellSelected', null)

const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isDarkTheme = computed(() => store.getters.isDarkTheme)
const personMap = computed(() => store.getters.personMap)
const taskMap = computed(() => store.getters.taskMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)

const task = ref(null)

const resolveTask = () => {
  if (props.hideTask) {
    task.value = null
  } else if (props.taskTest) {
    task.value = props.taskTest
  } else if (props.column && props.entity?.validations) {
    task.value = taskMap.value.get(
      props.entity.validations.get(props.column.id)
    )
  }
}

const taskStatus = computed(
  () => taskStatusMap.value?.get(task.value?.task_status_id) || {}
)

const assignees = computed(() =>
  sortPeople(
    task.value?.assignees
      .map(personId => personMap.value.get(personId))
      .filter(Boolean) ?? []
  )
)

const isSelected = computed(() =>
  isCellSelected
    ? isCellSelected(props.rowX, props.columnY, props.sticked)
    : props.selected
)

const priority = computed(() => formatPrioritySymbol(task.value.priority))

const cellStyle = computed(() => {
  // the column is null when its task type is no longer in the task type map
  const columnColor = props.column?.color
  const tint =
    props.isBorder && columnColor
      ? colors.hexToRGBa(columnColor, isDarkTheme.value ? 0.15 : 0.08)
      : undefined
  return {
    borderLeft:
      props.isBorder && columnColor ? `1px solid ${columnColor}` : 'none',
    // A stuck cell keeps the opaque background of its row, which covers the
    // columns scrolled under it: its tint goes over it, as an image.
    backgroundColor: props.sticked ? undefined : tint,
    backgroundImage:
      props.sticked && tint ? `linear-gradient(${tint}, ${tint})` : undefined,
    left: props.left
  }
})

const tagStyle = computed(() => {
  const isTodo = taskStatus.value.name === 'Todo'
  let backgroundColor
  if (isTodo) {
    backgroundColor = isDarkTheme.value ? '#5F626A' : '#ECECEC'
  } else if (taskStatus.value.color) {
    backgroundColor = isDarkTheme.value
      ? colors.darkenColor(taskStatus.value.color)
      : taskStatus.value.color
  } else {
    backgroundColor = 'transparent'
  }
  const color = !isTodo || isDarkTheme.value ? 'white' : '#333'
  return { backgroundColor, color }
})

const wrapperStyle = computed(() => {
  if (!task.value || !props.contactSheet) return {}
  const path =
    '/api/pictures/thumbnails/preview-files/' +
    task.value.last_preview_file_id +
    '.png'
  return {
    'background-image': 'url(' + path + ')',
    'background-color': taskStatus.value.color + '44',
    height: '100px',
    width: '150px',
    display: 'flex',
    'flex-direction': props.contactSheet ? 'column' : 'row'
  }
})

const statusWrapperStyle = computed(() => {
  if (!task.value || !props.contactSheet) return { padding: '6px' }
  return {
    width: '150px',
    padding: '6px',
    'text-align:': 'right'
  }
})

const select = event => {
  if (!props.selectable) return
  const payload = {
    entity: props.entity,
    column: props.column,
    task: task.value,
    x: props.rowX,
    y: props.columnY,
    isCtrlKey: event.ctrlKey || event.metaKey,
    isShiftKey: event.shiftKey,
    isUserClick: event.isUserClick !== false
  }
  if (isSelected.value) {
    emit('unselect', payload)
  } else {
    emit('select', payload)
  }
}

const onClick = event => {
  if (props.clickable) select(event)
}

// The href only serves middle click and the context menu, which never fire
// click: block navigation on every click so modified clicks (ctrl = additive
// select, shift = range select in entity_list.js) keep bubbling to onClick.
const onTaskLinkClick = event => {
  if (props.taskHref) event.preventDefault()
}

watch(() => [props.taskTest, props.hideTask], resolveTask)

onMounted(resolveTask)
</script>

<style lang="scss" scoped>
.validation {
  cursor: pointer;
  margin-bottom: 3px;
  padding: 0;

  &.selected {
    background-color: #bfc1ff !important;

    .dark & {
      background-color: #5e60ba !important;
    }
  }

  &:not(.selected):hover {
    background-color: #cfd1ff !important;

    .dark & {
      background-color: #6e70ca !important;
    }
  }
}

.task-link {
  color: inherit;
  display: block;
  // Not the margin-block/padding-block shorthands: Safari 14.1+, the
  // supported floor is Safari 14.
  margin-top: calc(var(--space-1) * -1);
  margin-bottom: calc(var(--space-1) * -1);
  padding-top: var(--space-1);
  padding-bottom: var(--space-1);
  text-decoration: none;
}

.wrapper {
  display: flex;
  flex-wrap: wrap;
  position: relative;
  width: 100%;
}

.full-wrapper {
  flex: 1;
}

.avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 2px;
  margin-top: 1px;
  width: 20px;
  height: 20px;
  font-size: var(--font-size-3xs);

  img {
    width: 20px;
    height: 20px;
  }
}

// The margins keep the line 23px high, with the tag and the avatars on the
// middle of the cell. The status, the priority and the avatars are one step
// apart.
.tag {
  margin-right: var(--space-1);
  margin-top: 1px;
  margin-bottom: 2px;
}

.disabled {
  .tag {
    opacity: 0;
  }

  &:not(.datatable-row-header) {
    background-color: rgba(0, 0, 0, 0.15) !important;
  }

  // A stuck cell keeps the opaque background of its row, which covers the
  // columns scrolled under it: the gray goes over it. Important against the
  // background shorthand of the hovered row.
  &.datatable-row-header {
    background-image: linear-gradient(
      rgba(0, 0, 0, 0.15),
      rgba(0, 0, 0, 0.15)
    ) !important;
  }
}

.casting-status {
  position: absolute;
  right: 4px;
  top: -2px;

  &.casting-status-not-ready {
    opacity: 0.5;
  }

  img {
    width: 12px;
  }
}

.subscribed {
  position: absolute;
  bottom: -4px;
  right: 4px;
  color: $grey;
}

.priority {
  border-radius: var(--radius-sm);
  color: white;
  display: inline-block;
  font-weight: 600;
  height: 21px;
  margin-right: var(--space-1);
  min-width: 23px;
  text-align: center;

  &.high {
    background-color: $yellow;
  }

  &.veryhigh {
    background-color: $orange;
  }

  &.emergency {
    background-color: $red;
  }
}
</style>
