<template>
  <button
    :class="{
      'level-item': true,
      button: true,
      'is-toggle': true,
      'is-on': buttonIsOn
    }"
    :title="$t(buttonIsOn ? 'tasks.hide_infos' : 'tasks.show_infos')"
    @click="toggleInfos"
  >
    <info-icon class="icon is-small" :stroke-width="1.5" />
  </button>
</template>

<script setup>
import { InfoIcon } from '@lucide/vue'
import { computed, onMounted, watch } from 'vue'
import { useStore } from 'vuex'

import preferences from '@/lib/preferences'

const store = useStore()

const isShowInfosBreakdown = computed(() => store.getters.isShowInfosBreakdown)

const buttonIsOn = computed(() => isShowInfosBreakdown.value)

const hideInfosBreakdown = () => {
  return store.dispatch('hideInfosBreakdown')
}

const showInfosBreakdown = () => {
  return store.dispatch('showInfosBreakdown')
}

const toggleInfos = () => {
  if (isShowInfosBreakdown.value) {
    hideInfosBreakdown()
  } else {
    showInfosBreakdown()
  }
}

onMounted(() => {
  if (preferences.getBoolPreference('show-infos-breakdown', true)) {
    showInfosBreakdown()
  } else {
    hideInfosBreakdown()
  }
})

watch(isShowInfosBreakdown, () => {
  preferences.setBoolPreference(
    'show-infos-breakdown',
    isShowInfosBreakdown.value
  )
})
</script>

<style lang="scss" scoped>
.level-item {
  align-items: center;
  display: flex;
  flex-basis: auto;
  flex-grow: 0;
  flex-shrink: 0;
  justify-content: center;

  @media screen and (max-width: 768px) {
    &:not(:last-child) {
      margin-bottom: var(--space-3);
    }
  }
}

.button {
  border-radius: var(--radius-md);
  padding: 0 10px;
}

.button .icon {
  height: 18px;
  width: 18px;
}
</style>
