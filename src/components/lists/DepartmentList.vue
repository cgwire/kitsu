<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards datatable--tablet-name">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('departments.fields.name') }}
            </th>
            <th scope="col" class="color" data-skeleton="color">
              {{ $t('departments.fields.color') }}
            </th>
            <th scope="col">
              {{ $t('departments.hardware_used_by_artists') }}
            </th>
            <th scope="col">
              {{ $t('departments.software_used_by_artists') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading && entries.length > 0">
          <tr class="datatable-row" v-for="entry in entries" :key="entry.id">
            <td class="name card-head">
              {{ entry.name }}
            </td>
            <td class="color" :data-label="$t('departments.fields.color')">
              <div>
                <span :style="{ background: entry.color }"> </span>
              </div>
            </td>
            <td
              class="items"
              :data-label="
                linkedHardwareItems[entry.id]?.length
                  ? $t('departments.hardware_used_by_artists')
                  : null
              "
            >
              {{
                linkedHardwareItems[entry.id]?.map(item => item.name).join(', ')
              }}
            </td>
            <td
              class="items"
              :data-label="
                linkedSoftwareLicenses[entry.id]?.length
                  ? $t('departments.software_used_by_artists')
                  : null
              "
            >
              {{
                linkedSoftwareLicenses[entry.id]
                  ?.map(item => item.name)
                  .join(', ')
              }}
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
        :cells="2"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-departments"
      v-if="!isLoading && entries.length > 0"
    >
      {{ entries.length }}
      {{ $t('departments.number', { count: entries.length }) }}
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
  linkedHardwareItems: { type: Object, default: () => ({}) },
  linkedSoftwareLicenses: { type: Object, default: () => ({}) }
})

defineEmits(['delete-clicked', 'edit-clicked'])
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  min-width: 300px;
  padding: var(--space-4);
}

.color {
  width: 60px;
  text-align: center;

  span {
    display: inline-block;
    width: 20px;
    height: 20px;
    border-radius: var(--radius-md);
  }
}

.items {
  min-width: 200px;
  max-width: 200px;
  padding: var(--space-4);
}
</style>
