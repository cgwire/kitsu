<template>
  <router-link class="button" :title="title" :to="path">
    <plus-icon class="icon is-small" v-if="icon === 'plus'" />
    <span
      :class="{
        'visuallyhidden-touch': isResponsive
      }"
      v-if="text"
    >
      {{ text }}
    </span>
  </router-link>
</template>

<script setup>
import { PlusIcon } from 'lucide-vue-next'

defineProps({
  text: {
    type: String
  },
  title: {
    type: String
  },
  path: {
    required: true,
    type: [String, Object]
  },
  icon: {
    type: String
  },
  isResponsive: {
    default: false,
    type: Boolean
  }
})
</script>
