<template>
  <td
    class="linked-productions"
    :data-label="links ? $t('productions.title') : null"
    :title="links && !usage ? $t('productions.usage.not_linked') : null"
  >
    <button
      class="count"
      :class="{ 'is-muted': !usage.open.length }"
      :title="usage.open.length ? title : mutedTitle"
      type="button"
      @click="$emit('productions-clicked')"
      v-if="usage"
    >
      {{ usage.open.length }}
    </button>
    <span class="none" v-else-if="links">
      {{ $t('productions.usage.none') }}
    </span>
  </td>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

// Composables
// --------------------------------------------------------------------------
const { t } = useI18n()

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
const usage = computed(() => props.links?.get(props.entryId))

// No open production uses the item: the title says what does.
const mutedTitle = computed(() => {
  if (!usage.value.templates.length) return t('productions.usage.closed_only')
  return usage.value.closed.length
    ? t('productions.usage.closed_and_templates_only')
    : t('productions.usage.templates_only')
})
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
