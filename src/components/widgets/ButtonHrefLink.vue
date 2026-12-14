<template>
  <a class="button" :title="title" :href="path" :target="target" download>
    <file-down-icon
      class="icon is-small"
      :stroke-width="1.5"
      v-if="icon === 'export'"
    />
    <kitsu-icon
      class="icon is-small"
      :name="icon"
      v-else-if="icon === 'export-lines'"
    />
    <span class="visuallyhidden-touch" v-if="text">
      {{ text }}
    </span>
  </a>
</template>

<script setup>
import { FileDownIcon } from '@lucide/vue'

import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

// Every caller links to a Zou export sent as an attachment: the download
// attribute of the link saves it without navigating the tab.
defineProps({
  text: {
    type: String
  },
  path: {
    required: true,
    type: String
  },
  icon: {
    default: '',
    type: String
  },
  title: {
    type: String
  },
  target: {
    default: '_self',
    type: String
  }
})
</script>

<style lang="scss" scoped>
.button {
  border-radius: var(--radius-md);
}
</style>
