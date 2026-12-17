<template>
  <node-view-wrapper
    as="span"
    class="mention-chip"
    :class="{
      'task-type': node.attrs.isTaskType,
      'with-avatar': node.attrs.person
    }"
    data-mention
    :style="{ '--chip-color': node.attrs.color }"
  >
    <people-avatar
      :is-lazy="false"
      :is-link="false"
      :person="node.attrs.person"
      :size="18"
      v-if="node.attrs.person"
    />
    <span
      class="dot"
      v-else-if="node.attrs.color && !node.attrs.isTaskType"
    ></span>
    {{ node.attrs.label }}
  </node-view-wrapper>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------

import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

// Props
// --------------------------------------------------------------------------

defineProps(nodeViewProps)
</script>

<style lang="scss" scoped>
.mention-chip {
  align-items: center;
  background: var(--background-tag);
  border-radius: var(--radius-pill);
  display: inline-flex;
  gap: var(--space-1);
  margin: 0 2px;
  padding: 1px var(--space-2);
  vertical-align: middle;
  white-space: nowrap;

  &.with-avatar {
    padding-left: 2px;
  }

  // the look of the task type tags (TaskTypeName)
  &.task-type {
    border-left: 4px solid var(--chip-color);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }
}

// PeopleAvatar keeps its initials at 10px or more: too big in an 18px chip
.mention-chip :deep(.initials) {
  font-size: 8px;
}

// the color of a department
.dot {
  background: var(--chip-color);
  border-radius: 50%;
  height: 8px;
  width: 8px;
}
</style>
