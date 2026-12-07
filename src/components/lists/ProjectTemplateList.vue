<template>
  <div class="data-list">
    <div class="datatable-wrapper">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('project_templates.fields.name') }}
            </th>
            <th scope="col" class="type">
              {{ $t('productions.fields.type') }}
            </th>
            <th scope="col" class="style">
              {{ $t('productions.fields.style') }}
            </th>
            <th scope="col" class="description">
              {{ $t('project_templates.fields.description') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="entries.length > 0">
          <tr class="datatable-row" v-for="entry in entries" :key="entry.id">
            <td class="name card-head">
              <router-link
                :to="{
                  name: 'project-template-settings',
                  params: { template_id: entry.id }
                }"
              >
                {{ entry.name }}
              </router-link>
            </td>
            <td class="type" :data-label="$t('productions.fields.type')">
              {{ entry.production_type || '-' }}
            </td>
            <td class="style" :data-label="$t('productions.fields.style')">
              {{ entry.production_style || '-' }}
            </td>
            <td
              class="description"
              :data-label="
                entry.description
                  ? $t('project_templates.fields.description')
                  : null
              "
            >
              {{ truncate(entry.description, 60) }}
            </td>
            <row-actions-cell
              @edit-clicked="$emit('edit-clicked', entry)"
              @delete-clicked="$emit('delete-clicked', entry)"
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
    <p class="has-text-centered nb-templates">
      {{ entries.length }}
      {{ $t('project_templates.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

defineProps({
  entries: { type: Array, default: () => [] },
  isLoading: { type: Boolean, default: false },
  isError: { type: Boolean, default: false }
})

defineEmits(['delete-clicked', 'edit-clicked'])

const truncate = (text, max) => {
  if (!text) return ''
  return text.length > max ? text.substring(0, max) + '...' : text
}
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  min-width: 200px;
  max-width: 300px;
  width: 300px;
  padding: 1em;

  a {
    color: var(--text);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}

.description {
  min-width: 200px;
  padding: 1em;
  color: var(--text-alt);
}

.type,
.style {
  width: 120px;
  padding: 1em;
}

// a tablet has no room for the first column of the desktop
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .name {
    min-width: 200px;
    width: 200px;
  }
}

@media screen and (max-width: 768px) {
  .datatable-wrapper {
    background: transparent;
    border: 0;
    overflow-x: visible;
  }
}
</style>
