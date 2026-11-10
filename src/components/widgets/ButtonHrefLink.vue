<template>
  <a class="button" :title="title" :href="path" :target="target" download>
    <kitsu-icon
      class="icon is-small"
      :name="icon"
      v-if="['export', 'export-lines'].includes(icon)"
    />
    <span class="visuallyhidden-touch" v-if="text">
      {{ text }}
    </span>
  </a>
</template>

<script setup>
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
  border-radius: 10px;
}

.button .icon {
  min-height: 18px;
  min-width: 18px;
  max-height: 18px;
  min-width: 18px;
}
</style>
