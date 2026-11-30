<template>
  <component
    :is="icon"
    :size="size"
    :color="color"
    :stroke-width="strokeWidth"
  />
</template>

<script setup>
import * as icons from '@lucide/vue'
import { computed } from 'vue'

// Props
// --------------------------------------------------------------------------

const props = defineProps({
  name: {
    type: String,
    default: ''
  },
  size: Number,
  color: String,
  strokeWidth: Number
})

// Computed
// --------------------------------------------------------------------------

// Zou stores the icon of a plugin in a nullable column.
const icon = computed(() => icons[toPascalCase(props.name ?? '')])

// Functions
// --------------------------------------------------------------------------

// pen-tool, grid-3x3, home (an old name), lucide-leaf, and leaf-icon: the
// Pascal case form of each is an export of @lucide/vue.
const toPascalCase = name =>
  name.replace(/(^|-)([a-z0-9])/g, (_, __, letter) => letter.toUpperCase())
</script>
