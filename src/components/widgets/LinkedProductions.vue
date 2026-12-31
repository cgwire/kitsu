<template>
  <div class="linked-productions">
    <section :key="group.id" v-for="group in groups">
      <h3 class="group-title">{{ $t(group.label) }}</h3>
      <ul>
        <li :key="entry.id" v-for="entry in group.entries">
          <router-link :to="group.getRoute(entry)">
            <production-name
              :production="entry"
              :size="24"
              :with-avatar="group.id !== 'templates'"
            />
          </router-link>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'

import ProductionName from '@/components/widgets/ProductionName.vue'

// Props
// --------------------------------------------------------------------------
const props = defineProps({
  // the productions and templates of one item, see useLinkedProductions
  links: { type: Object, required: true },
  // the section of this tab that lists the item, if it has some
  section: { type: String, default: '' },
  // the tab of the production settings that holds the item
  tab: { type: String, required: true }
})

// The tabs that the settings of a template name otherwise.
const TEMPLATE_TABS = { taskStatus: 'taskStatuses' }

// Computed
// --------------------------------------------------------------------------
const groups = computed(() =>
  [
    {
      id: 'open',
      label: 'productions.status.open',
      getRoute: getProductionRoute
    },
    {
      id: 'closed',
      label: 'productions.status.closed',
      getRoute: getProductionRoute
    },
    {
      id: 'templates',
      label: 'productions.usage.templates',
      getRoute: getTemplateRoute
    }
  ]
    .map(group => ({ ...group, entries: props.links[group.id] }))
    .filter(({ entries }) => entries.length > 0)
)

// Functions
// --------------------------------------------------------------------------
const getProductionRoute = production => ({
  name: 'production-settings',
  params: { production_id: production.id },
  query: { tab: props.tab, section: props.section || undefined }
})

const getTemplateRoute = template => ({
  name: 'project-template-settings',
  params: { template_id: template.id },
  query: {
    tab: TEMPLATE_TABS[props.tab] ?? props.tab,
    section: props.section || undefined
  }
})
</script>

<style lang="scss" scoped>
.linked-productions {
  margin-bottom: var(--space-4);
  max-height: 40vh;
  overflow-y: auto;
}

.group-title {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  font-weight: 500;
  margin: var(--space-3) 0 var(--space-1);
}

ul {
  list-style: none;
  margin-left: 0;
}

li a {
  border-radius: var(--radius-sm);
  display: block;
  padding: var(--space-1) var(--space-2);

  &:hover {
    background: var(--background-hover);
  }

  // The list scrolls, which cuts a ring drawn outside of the link.
  &:focus-visible {
    outline-offset: -2px;
  }
}
</style>
