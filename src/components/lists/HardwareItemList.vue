<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('hardware_items.fields.name') }}
            </th>
            <th scope="col" class="short-name">
              {{ $t('hardware_items.fields.short_name') }}
            </th>
            <th scope="col" class="monthly-cost number-cell">
              {{ $t('hardware_items.fields.monthly_cost') }}
            </th>
            <th scope="col" class="inventory-amount number-cell">
              {{ $t('hardware_items.fields.inventory_amount') }}
            </th>
            <th scope="col" class="remaining-amount number-cell">
              {{ $t('hardware_items.fields.remaining_amount') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading && entries.length > 0">
          <tr class="datatable-row" v-for="entry in entries" :key="entry.id">
            <td class="name card-head">
              {{ entry.name }}
            </td>
            <td
              class="short-name"
              :data-label="
                entry.short_name ? $t('hardware_items.fields.short_name') : null
              "
            >
              {{ entry.short_name }}
            </td>
            <td
              class="monthly-cost number-cell"
              :data-label="$t('hardware_items.fields.monthly_cost')"
            >
              {{ entry.monthly_cost }}
            </td>
            <td
              class="inventory-amount number-cell"
              :data-label="$t('hardware_items.fields.inventory_amount')"
            >
              {{ entry.inventory_amount }}
            </td>
            <td
              :class="{ negative: remainingHardwareItems[entry.id] < 0 }"
              class="remaining-amount number-cell"
              :data-label="$t('hardware_items.fields.remaining_amount')"
            >
              {{ remainingHardwareItems[entry.id] }}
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
        :cells="4"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-hardware-items"
      v-if="!isLoading && entries.length > 0"
    >
      {{ entries.length }}
      {{ $t('hardware_items.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

defineProps({
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  remainingHardwareItems: { type: Object, default: () => ({}) }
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

.remaining-amount.negative {
  color: $red;
  font-weight: 600;
}
</style>
