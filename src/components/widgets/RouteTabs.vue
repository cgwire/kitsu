<template>
  <div class="tabs" ref="barRef" @focusin="showWholeTab($event.target)">
    <ul>
      <li
        :key="`route-tab-${tab.name}`"
        :class="{ 'is-active': tab.name === activeTab }"
        v-for="tab in tabs"
      >
        <router-link
          :to="{
            query: { ...$route.query, [routeKey]: tab.name }
          }"
        >
          {{ tab.label }}
        </router-link>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'

import { showWholeTab } from '@/lib/tabs'

// Props
// --------------------------------------------------------------------------
const props = defineProps({
  activeTab: {
    type: String,
    default: ''
  },
  tabs: {
    type: Array,
    default: () => []
  },
  routeKey: {
    type: String,
    default: 'tab'
  }
})

// State
// --------------------------------------------------------------------------
const barRef = ref(null)

// Watchers
// --------------------------------------------------------------------------
// A count that loads with its tab lengthens the label.
watch(
  () => props.tabs.map(tab => tab.label).join(),
  () => {
    const tab = barRef.value.querySelector('a:focus')
    if (tab) {
      showWholeTab(tab)
    }
  },
  { flush: 'post' }
)
</script>

<style lang="scss" scoped>
.tabs ul {
  margin-left: 0;
  margin-right: 0;
}
.tabs li + li {
  margin: 0;
}
</style>
