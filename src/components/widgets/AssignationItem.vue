<template>
  <div class="flexrow">
    <people-avatar
      :is-link="false"
      :person="item"
      :size="30"
      class="flexrow-item"
      :class="{ inactive: isInactive }"
    />
    <span class="flexrow-item">
      <template v-for="(part, index) in labelParts" :key="index">
        <b v-if="part.match">{{ part.text }}</b>
        <template v-else>{{ part.text }}</template>
      </template>
    </span>
    <span
      class="flexrow-item inactive-flag"
      :aria-label="$t('schedule.inactive')"
      role="img"
      :title="$t('schedule.inactive')"
      v-if="isInactive"
    >
      <user-x-icon :size="14" />
    </span>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { UserXIcon } from '@lucide/vue'
import { computed } from 'vue'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  item: {
    type: Object,
    required: true
  },
  search: {
    type: String
  }
})

// Computed
// --------------------------------------------------------------------------
const isInactive = computed(() => props.item.active === false)

// Split the name into plain/matching segments so the template can bold
// matches through interpolation — never inject the name as HTML.
const labelParts = computed(() => {
  const text = props.item.name.trim()
  const search = props.search?.trim()
  if (!search) return [{ text, match: false }]
  const lowerSearch = search.toLowerCase()
  return text
    .split(RegExp(`(${regExpEscape(search)})`, 'gi'))
    .filter(part => part)
    .map(part => ({ text: part, match: part.toLowerCase() === lowerSearch }))
})

// Functions
// --------------------------------------------------------------------------
const regExpEscape = string => {
  return string.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')
}
</script>

<style lang="scss" scoped>
// Gray as in the team schedule
.inactive {
  filter: grayscale(1);
  opacity: 0.5;
}

.inactive-flag {
  color: var(--text);
  display: inline-flex;
}
</style>
