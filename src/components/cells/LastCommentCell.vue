<template>
  <td
    role="button"
    tabindex="0"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
  >
    <div class="flexrow">
      <people-avatar
        class="flexrow-item avatar-wrapper"
        :size="25"
        :font-size="14"
        :person="task.last_comment.person"
        :is-link="false"
        v-if="task.last_comment.person"
      >
      </people-avatar>

      <span
        class="flexrow-item last-comment last-comment-text pointer"
        v-if="commentHtml.length > 0"
        v-html="commentHtml"
      >
      </span>
      <span
        class="flexrow-item last-comment no-comment"
        v-else-if="task.last_comment.person"
      >
        {{ $t('main.empty_comment') }}
      </span>
    </div>
  </td>
</template>

<script setup>
import { computed } from 'vue'

import { renderMarkdown, truncateHtml } from '@/lib/render'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  task: { type: Object, required: true }
})

defineEmits(['click'])

// Computed
// --------------------------------------------------------------------------
// Cut once rendered: a cut in the Markdown would leave a link to half a URL.
const commentHtml = computed(() =>
  truncateHtml(renderMarkdown(props.task.last_comment.text), 140)
)
</script>

<style lang="scss" scoped>
.no-avatar {
  width: 30px;
}

.last-comment {
  margin-left: 0.6em;
}

// TodosList also puts last-comment on the cell, around the avatar image.
.last-comment-text :deep(img) {
  max-height: 3em;
}

.pointer {
  cursor: pointer;
}

.no-comment {
  font-style: italic;
}

.tooltip {
  width: 500px;
}
</style>
