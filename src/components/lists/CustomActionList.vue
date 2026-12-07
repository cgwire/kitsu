<template>
  <div class="data-list">
    <div class="datatable-wrapper">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('custom_actions.fields.name') }}
            </th>
            <th scope="col" class="url">
              {{ $t('custom_actions.fields.url') }}
            </th>
            <th scope="col" class="entity-type">
              {{ $t('custom_actions.fields.entity_type') }}
            </th>
            <th scope="col" class="is-ajax">
              {{ $t('custom_actions.fields.is_ajax') }}
            </th>
            <th scope="col" class="actions">&nbsp;</th>
          </tr>
        </thead>
        <tbody class="datatable-body">
          <tr
            class="datatable-row"
            :key="customAction.id"
            v-for="customAction in entries"
          >
            <td class="name datatable-row-header card-head">
              {{ customAction.name }}
            </td>
            <td class="url" :data-label="$t('custom_actions.fields.url')">
              {{ customAction.url }}
            </td>
            <td
              class="entity-type"
              :data-label="$t('custom_actions.fields.entity_type')"
            >
              {{
                $t(`custom_actions.entity_types.${customAction.entity_type}`)
              }}
            </td>
            <td
              class="is-ajax"
              :data-label="$t('custom_actions.fields.is_ajax')"
            >
              {{ formatBoolean(customAction.is_ajax) }}
            </td>
            <row-actions-cell
              @edit-clicked="$emit('edit-clicked', customAction)"
              @delete-clicked="$emit('delete-clicked', customAction)"
            />
          </tr>
        </tbody>
      </table>
    </div>

    <table-info
      :is-loading="isLoading"
      :is-error="isError"
      :cells="3"
      :with-thumbnail="false"
    />

    <p class="has-text-centered nb-custom-actions">
      {{ entries.length }}
      {{ $t('custom_actions.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { t } = useI18n()

// Props / Emits

defineProps({
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

defineEmits(['delete-clicked', 'edit-clicked'])

// Functions

const formatBoolean = value => (value ? t('main.yes') : t('main.no'))
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.entity-type {
  min-width: 200px;
  width: 200px;
}

.is-ajax {
  min-width: 150px;
  width: 150px;
}

.name {
  min-width: 200px;
  width: 200px;
}

.nb-custom-actions {
  color: var(--text);
}

.url {
  min-width: 400px;
  width: 400px;
  word-break: break-all;
}

@media screen and (max-width: 768px) {
  .datatable-wrapper {
    background: transparent;
    border: 0;
    overflow-x: visible;
  }
}
</style>
