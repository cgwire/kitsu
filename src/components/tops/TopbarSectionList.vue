<template>
  <div
    class="topbar-menuitem"
    :class="{
      'topbar-menuitem-open': showSectionList
    }"
  >
    <div class="section-menu">
      <div
        class="flexrow unselectable"
        :title="$t('main.select_section')"
        role="button"
        tabindex="0"
        @click="toggleSectionList"
        @keydown.enter.prevent="toggleSectionList"
        @keydown.space.prevent="toggleSectionList"
      >
        <div
          class="selected-section-line flexrow-item flexrow"
          v-if="currentSection"
        >
          <icon
            class="section-icon"
            :name="currentSection.icon"
            :size="20"
            :stroke-width="1.5"
            v-if="currentSection.type === 'plugin'"
          />
          <component
            :is="LUCIDE_SECTION_ICONS.get(currentSection.value)"
            class="section-icon"
            :size="20"
            :stroke-width="1.5"
            v-else-if="LUCIDE_SECTION_ICONS.has(currentSection.value)"
          />
          <kitsu-icon
            class="section-icon"
            :name="currentSection.value"
            v-else
          />
          <span class="section-label">{{ currentSection.label }}</span>
        </div>
        <chevron-down-icon class="down-icon flexrow-item" />
      </div>
      <div class="select-input" v-if="showSectionList">
        <div
          :key="`${section.value}-${index}`"
          class="section-line"
          @click="selectSection(section)"
          v-for="(section, index) in sectionList"
        >
          <router-link
            class="flexrow"
            :to="getSectionPath(section)"
            v-if="section.type === 'plugin'"
          >
            <icon
              class="section-icon"
              :name="section.icon"
              :size="20"
              :stroke-width="1.5"
            />
            <span class="flexrow-item">{{ section.label }}</span>
          </router-link>
          <router-link
            class="flexrow"
            :to="getSectionPath(section)"
            v-else-if="section.value !== 'separator'"
          >
            <component
              :is="LUCIDE_SECTION_ICONS.get(section.value)"
              class="section-icon"
              :size="20"
              :stroke-width="1.5"
              v-if="LUCIDE_SECTION_ICONS.has(section.value)"
            />
            <kitsu-icon class="section-icon" :name="section.value" v-else />
            <span class="flexrow-item">
              {{ section.label }}
            </span>
          </router-link>
          <hr v-else />
        </div>
      </div>
    </div>
    <combobox-mask :displayed="showSectionList" @click="toggleSectionList" />
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import {
  BoxesIcon,
  CalendarIcon,
  ChevronDownIcon,
  HandCoinsIcon,
  ImageIcon,
  InfoIcon,
  SettingsIcon,
  UsersIcon
} from '@lucide/vue'
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { getProductionPath } from '@/lib/path'

import ComboboxMask from '@/components/widgets/ComboboxMask.vue'
import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

const Icon = defineAsyncComponent(() => import('@/components/widgets/Icon.vue'))

const LUCIDE_SECTION_ICONS = new Map([
  ['assets', BoxesIcon],
  ['brief', InfoIcon],
  ['budget', HandCoinsIcon],
  ['concepts', ImageIcon],
  ['production-settings', SettingsIcon],
  ['schedule', CalendarIcon],
  ['team', UsersIcon]
])

const route = useRoute()
const store = useStore()

// Props
// --------------------------------------------------------------------------
const props = defineProps({
  sectionList: { type: Array, required: true },
  section: { type: String, default: 'assets' },
  episodeId: { type: String, default: '' }
})

// State
// --------------------------------------------------------------------------
const localSection = ref(null)
const showSectionList = ref(false)

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)

const currentSection = computed(() =>
  props.sectionList.find(section => section.value === localSection.value)
)

// Functions
// --------------------------------------------------------------------------
const selectSection = section => {
  if (section.value !== 'separator') {
    localSection.value = section.value
    showSectionList.value = false
  }
}

const toggleSectionList = () => {
  showSectionList.value = !showSectionList.value
}

const getSectionPath = section => {
  const result = getProductionPath(
    currentProduction.value,
    section.value,
    props.episodeId,
    section.plugin_id
  )
  // The all pseudo-episode is typed on the playlists page: coming from
  // a typed side, stay on it.
  const allForEntity =
    props.section === 'shots' ? 'shot' : route.query.for_entity
  if (
    section.value === 'playlists' &&
    props.episodeId === 'all' &&
    ['shot', 'episode'].includes(allForEntity)
  ) {
    result.query = { ...result.query, for_entity: allForEntity }
  }
  return result
}

// Watchers
// --------------------------------------------------------------------------
watch(
  () => props.section,
  section => {
    localSection.value = section
  }
)

watch(localSection, section => {
  store.dispatch('setCurrentSection', section)
  if (['assets', 'episodes', 'sequences', 'shots', 'edits'].includes(section)) {
    store.dispatch('setLastProductionScreen', section)
  }
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  localSection.value = props.section
})
</script>

<style lang="scss" scoped>
.dark {
  .select-input,
  .selected-section-line,
  .section-line {
    background: $black;
    border-color: $dark-grey;
  }

  .select-input,
  .topbar-menuitem {
    border: 1px solid $dark-grey-light;
  }

  .section-line {
    a {
      color: $white;
    }
  }
}

.selected-section-line {
  background: $white;
  cursor: pointer;
  flex: 1;
  min-width: 100px;
  padding: var(--space-1);
  text-align: left;
}

.section-menu {
  cursor: pointer;
}

.section-line {
  background: $white;
  cursor: pointer;
  margin: 0;
  border-radius: var(--radius-sm);

  a {
    color: $black;
    padding: var(--space-1) var(--space-1);
    padding-right: var(--space-3);
    width: 100%;
  }

  &:hover {
    background: var(--background-hover);
  }
}

.down-icon {
  width: 15px;
  min-width: 15px;
  margin-right: var(--space-1);
  color: $green;
  cursor: pointer;
}

.select-input {
  background: $white;
  border: 1px solid $light-grey-light;
  border-top-right-radius: var(--radius-sm);
  border-bottom-left-radius: var(--radius-sm);
  border-bottom-right-radius: var(--radius-sm);
  margin-left: -6px;
  max-height: min(80vh, 600px);
  min-width: 200px;
  overflow-y: auto;
  padding: 5px;
  padding-bottom: 10px;
  position: absolute;
  text-align: left;
  top: 49px;
  z-index: $z-dropdown;
}

hr {
  margin: 8px 8px 8px 6px;
  height: 1px;
  background: var(--border-alt);
}

.topbar-menuitem {
  align-items: center;
  display: flex;
  height: 40px;
  border: 1px solid $light-grey-light;
  padding-left: 5px;
  padding-right: 5px;
  border-radius: var(--radius-md);

  &.topbar-menuitem-open {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }
}

.section-icon {
  color: #515151;
  cursor: pointer;
  height: 20px;
  margin-right: var(--icon-gap);
  min-width: 20px;
  width: 20px;
}

.dark .section-icon {
  color: #ffffff;
}

@media screen and (max-width: 768px) {
  .selected-section-line {
    min-width: auto;

    .section-icon {
      margin-right: 0;
    }

    .section-label {
      display: none;
    }
  }
}
</style>
