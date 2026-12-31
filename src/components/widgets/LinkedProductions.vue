<template>
  <div class="linked-productions">
    <section :key="group.status" v-for="group in groups">
      <h3 class="group-title">
        {{ $t(`productions.status.${group.status}`) }}
      </h3>
      <ul>
        <li :key="production.id" v-for="production in group.productions">
          <router-link
            :to="{
              name: 'production-settings',
              params: { production_id: production.id },
              query: { tab, section: section || undefined }
            }"
          >
            <production-name :production="production" :size="24" />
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
  // the productions of one item, see useLinkedProductions
  links: { type: Object, required: true },
  // the section of this tab that lists the item, if it has some
  section: { type: String, default: '' },
  // the tab of the production settings that holds the item
  tab: { type: String, required: true }
})

// Computed
// --------------------------------------------------------------------------
const groups = computed(() =>
  ['open', 'closed']
    .map(status => ({ status, productions: props.links[status] }))
    .filter(({ productions }) => productions.length > 0)
)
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
