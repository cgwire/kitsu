<template>
  <div>
    <list-loading-skeleton
      :rows="rows"
      :cells="cells"
      :with-thumbnail="withThumbnail"
      :with-actions="withActions"
      :big-cells="bigCells"
      :extra-shape="extraShape"
      v-if="isLoading && variant === 'list' && !isError"
    />
    <kanban-loading-skeleton
      v-if="isLoading && variant === 'kanban' && !isError"
    />
    <grid-loading-skeleton v-if="isLoading && variant === 'grid' && !isError" />
    <cards-loading-skeleton
      :groups="2"
      v-if="isLoading && variant === 'cards' && !isError"
    />
    <div class="has-text-centered table-info" v-if="isError">
      <span class="tag is-danger">
        {{ $t('main.loading_error') }}
      </span>
    </div>
    <empty-section
      :hint="isSearch ? $t('main.no_results_hint') : ''"
      :icon="isSearch ? SearchXIcon : InboxIcon"
      :text="isSearch ? $t('main.no_results') : $t('main.empty_list')"
      v-else-if="isEmpty && !isLoading"
    />
  </div>
</template>

<script setup>
import { InboxIcon, SearchXIcon } from '@lucide/vue'

import CardsLoadingSkeleton from '@/components/widgets/CardsLoadingSkeleton.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import GridLoadingSkeleton from '@/components/widgets/GridLoadingSkeleton.vue'
import KanbanLoadingSkeleton from '@/components/widgets/KanbanLoadingSkeleton.vue'
import ListLoadingSkeleton from '@/components/widgets/ListLoadingSkeleton.vue'

defineProps({
  isLoading: { type: Boolean, default: false },
  isEmpty: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  // the list has a search or filters, which the empty message points at
  isSearch: { type: Boolean, default: false },
  variant: {
    type: String,
    default: 'list',
    validator: v => ['list', 'kanban', 'grid', 'cards'].includes(v)
  },
  rows: { type: Number, default: 8 },
  cells: { type: Number, default: 6 },
  withThumbnail: { type: Boolean, default: true },
  withActions: { type: Boolean, default: true },
  bigCells: { type: Boolean, default: false },
  extraShape: { type: String, default: '' }
})
</script>
