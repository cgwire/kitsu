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
// The chip itself is in app.scss: the posted comments draw it too.
// PeopleAvatar keeps its initials at 10px or more: too big in an 18px chip
.mention-chip :deep(.initials) {
  font-size: 8px;
}
</style>
