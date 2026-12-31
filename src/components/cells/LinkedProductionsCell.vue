<template>
  <td
    class="linked-productions"
    :data-label="links ? $t('productions.title') : null"
    :title="links && !productions ? $t('productions.usage.not_linked') : null"
  >
    <button
      class="count"
      :class="{ 'is-muted': !productions.open.length }"
      :title="
        productions.open.length ? title : $t('productions.usage.closed_only')
      "
      type="button"
      @click="$emit('productions-clicked')"
      v-if="productions"
    >
      {{ productions.open.length }}
    </button>
    <span class="none" v-else-if="links">
      {{ $t('productions.usage.none') }}
    </span>
  </td>
</template>

<script setup>
import { computed } from 'vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  entryId: { type: String, required: true },
  // see useLinkedProductions
  links: { type: Map, default: null },
  title: { type: String, default: '' }
})

defineEmits(['productions-clicked'])

// Computed
// --------------------------------------------------------------------------
const productions = computed(() => props.links?.get(props.entryId))
</script>

<style lang="scss" scoped>
.linked-productions {
  min-width: 110px;
  text-align: center;
  width: 110px;
}

// The actions of a hovered row stick to the right edge of the list: the
// count stays beside them, 160px being their width (td.actions in app.scss).
tr:hover > .linked-productions {
  background-color: var(--background-hover);
  position: sticky;
  right: 160px;
}

.count {
  background: var(--background-tag);
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  color: var(--text);
  cursor: pointer;
  font-size: var(--font-size-sm);
  min-width: var(--space-8);
  padding: 2px var(--space-2);
  transition: border-color var(--duration-fast) ease;

  &:hover {
    border-color: var(--text-alt);
  }

  &.is-muted {
    background: transparent;
    color: var(--text-alt);
  }
}

.none {
  color: var(--text-alt);
}
</style>
