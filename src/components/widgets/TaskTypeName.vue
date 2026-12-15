<template>
  <router-link
    :to="targetRoute"
    v-if="
      taskType?.for_entity &&
      isLink &&
      productionId &&
      !isCurrentUserClient &&
      taskType.for_entity !== 'Concept'
    "
  >
    <span
      class="tag task-type-name"
      :class="{
        rounded
      }"
      :style="{ '--task-type-color': color }"
      :title="title"
    >
      {{ taskType.name }}
    </span>
  </router-link>
  <div
    class="tag task-type-name no-link"
    :class="{
      deletable,
      canceled: disable,
      rounded,
      thin: thin
    }"
    :style="{ '--task-type-color': color }"
    v-else-if="taskType"
  >
    <span :title="title">
      {{ taskType.name }}
    </span>
    <span
      class="delete-times"
      role="button"
      tabindex="0"
      v-if="deletable"
      @click="$emit('delete')"
      @keydown.enter.prevent="$emit('delete')"
      @keydown.space.prevent="$emit('delete')"
    >
      ×
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { pluralizeEntityType } from '@/lib/path'

const route = useRoute()
const store = useStore()

const props = defineProps({
  isLink: {
    type: Boolean,
    default: true
  },
  deletable: {
    type: Boolean,
    default: false
  },
  disable: {
    type: Boolean,
    default: false
  },
  productionId: {
    type: String,
    default: null
  },
  rounded: {
    type: Boolean,
    default: false
  },
  taskId: {
    type: String,
    default: null
  },
  taskType: {
    type: Object,
    default: null
  },
  thin: {
    type: Boolean,
    default: false
  }
})

defineEmits(['delete'])

// The role on the production of the link: off a production, on My Tasks or
// Notifications, the role of the page is the studio role.
const isCurrentUserClient = computed(
  () =>
    store.getters.currentUserRoleForProduction(props.productionId) === 'client'
)

const color = computed(() => {
  return props.taskType?.color?.toUpperCase() === '#000000'
    ? '#666'
    : props.taskType?.color
})

const title = computed(() => {
  return `${props.taskType?.for_entity} / ${props.taskType?.name}`
})

const targetRoute = computed(() => {
  if (props.taskId) {
    if (route.params.episode_id) {
      return {
        name: 'episode-task',
        params: {
          production_id: props.productionId,
          task_id: props.taskId,
          episode_id: route.params.episode_id,
          type: pluralizeEntityType(props.taskType.for_entity)
        }
      }
    } else {
      return {
        name: 'task',
        params: {
          production_id: props.productionId,
          task_id: props.taskId,
          type: pluralizeEntityType(props.taskType.for_entity)
        }
      }
    }
  } else if (props.taskType.for_entity === 'Episode') {
    return {
      name: 'episodes-task-type',
      params: {
        production_id: props.productionId,
        task_type_id: props.taskType.id
      }
    }
  } else {
    const r = {
      name: 'task-type',
      params: {
        production_id: props.productionId,
        task_type_id: props.taskType.id,
        type: pluralizeEntityType(props.taskType.for_entity)
      }
    }

    if (props.taskType.episode_id || route.params.episode_id) {
      r.name = 'episode-task-type'
      r.params.episode_id = props.taskType.episode_id || route.params.episode_id
    }
    return r
  }
})
</script>

<style lang="scss" scoped>
.tag {
  // Not v-bind(color): Vue would scan the whole page for each tag at every
  // render, and a task panel lists one tag per selected task.
  border-left: 4px solid var(--task-type-color);
  border-radius: 0;
  color: var(--text);
  font-size: var(--font-size-sm);
  font-weight: 600;
  line-height: 0.8em;
  padding: 0 var(--space-2);
  margin: 0;

  &.deletable {
    padding-right: 0;
  }

  &.rounded {
    border-top-right-radius: var(--radius-sm);
    border-bottom-right-radius: var(--radius-sm);
  }

  &.thin {
    font-size: var(--font-size-3xs);
    line-height: 0.6em;
    padding: 0 var(--space-1);
  }

  .dark & {
    background: $dark-grey-lightest;
  }
}

.delete-times {
  cursor: pointer;
  font-size: var(--font-size-lg);
  font-weight: 600;
  padding-left: 7px;
  padding-bottom: 2px;
  padding-right: var(--space-2);

  &:hover {
    color: $black;
  }
}

.no-link {
  color: var(--text);
  cursor: default;
}
</style>
