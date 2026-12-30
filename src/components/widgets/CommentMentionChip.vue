<template>
  <node-view-wrapper
    as="span"
    class="mention-chip"
    :class="{
      bot: props.node.attrs.person?.is_bot,
      'task-type': props.node.attrs.isTaskType,
      'with-avatar': props.node.attrs.person
    }"
    data-mention
    :style="{ '--chip-color': props.node.attrs.color }"
  >
    <people-avatar
      :is-lazy="false"
      :is-link="false"
      :person="props.node.attrs.person"
      :size="18"
      v-if="props.node.attrs.person"
    />
    <span
      class="dot"
      v-else-if="props.node.attrs.color && !props.node.attrs.isTaskType"
    ></span>
    {{ props.node.attrs.label }}
  </node-view-wrapper>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------

import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

// Props
// --------------------------------------------------------------------------

// The compiler cannot list the props of an imported object, so the template
// reads them through this binding.
const props = defineProps(nodeViewProps)
</script>

<style lang="scss" scoped>
// The chip itself is in app.scss: the posted comments draw it too.
// PeopleAvatar keeps its initials at 10px or more: too big in an 18px chip
.mention-chip :deep(.initials) {
  font-size: 8px;
}
</style>
