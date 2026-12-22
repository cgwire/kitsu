<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="color" data-skeleton="color">
              {{ $t('studios.fields.color') }}
            </th>
            <th scope="col" class="name">
              {{ $t('studios.fields.name') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading && entries.length > 0">
          <tr class="datatable-row" v-for="entry in entries" :key="entry.id">
            <td class="color" :data-label="$t('studios.fields.color')">
              <div>
                <span :style="{ background: entry.color }"> </span>
              </div>
            </td>
            <td class="name card-head">
              {{ entry.name }}
            </td>
            <row-actions-cell
              @edit-clicked="$emit('edit-clicked', entry)"
              @delete-clicked="$emit('delete-clicked', entry)"
            />
          </tr>
        </tbody>
      </table>

      <table-info
        :is-empty="!entries.length"
        :is-loading="isLoading"
        :is-error="isError"
        :cells="1"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-studios"
      v-if="!isLoading && entries.length > 0"
    >
      {{ entries.length }}
      {{ $t('studios.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

defineProps({
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

defineEmits(['delete-clicked', 'edit-clicked'])
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  min-width: 200px;
  padding: var(--space-4);
}

.color {
  max-width: 80px;
  min-width: 80px;
  text-align: center;
  width: 80px;

  span {
    display: inline-block;
    width: 20px;
    height: 20px;
    border-radius: var(--radius-xs);
  }
}
</style>
