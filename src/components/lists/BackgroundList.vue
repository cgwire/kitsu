<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards datatable--tablet-name">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('backgrounds.fields.name') }}
            </th>
            <th scope="col" class="is-default">
              {{ $t('backgrounds.fields.is_default') }}
            </th>
            <th scope="col" class="has-text-centered">
              {{ $t('productions.title') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading">
          <tr class="datatable-row" v-for="entry in entries" :key="entry.id">
            <td class="name card-head">
              <span class="flexrow">
                <a
                  :href="entry.url"
                  target="_blank"
                  class="thumbnail-wrapper thumbnail-picture entity-thumbnail flexrow-item"
                >
                  <img
                    :src="entry.thumbnail"
                    :alt="entry.name"
                    width="100"
                    height="67"
                  />
                </a>
                {{ entry.name }}
              </span>
            </td>
            <boolean-cell
              class="is-default"
              :data-label="$t('backgrounds.fields.is_default')"
              :value="entry.is_default"
            />
            <linked-productions-cell
              :entry-id="entry.id"
              :links="links"
              :title="$t('productions.usage.title', { name: entry.name })"
              @productions-clicked="$emit('productions-clicked', entry)"
            />
            <row-actions-cell
              class="datatable-row-footer"
              :hide-delete="entry.is_default === true"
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
      />
    </div>

    <p class="has-text-centered" v-if="!isLoading && entries.length > 0">
      {{ entries.length }}
      {{ $t('backgrounds.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import BooleanCell from '@/components/cells/BooleanCell.vue'
import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

defineProps({
  entries: {
    type: Array,
    default: () => []
  },
  isError: {
    type: Boolean,
    default: false
  },
  isLoading: {
    type: Boolean,
    default: false
  },
  // The productions and templates of each row, see useLinkedProductions
  links: { type: Map, default: null }
})

defineEmits(['delete-clicked', 'edit-clicked', 'productions-clicked'])
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  width: 300px;
  min-width: 300px;
  font-weight: 600;
  word-break: break-word;

  .entity-thumbnail {
    display: flex;
    border-radius: var(--radius-sm);
    max-width: none;

    img {
      background-color: black;
      border-radius: inherit;
      min-width: 100px;
    }
  }
}

.is-default {
  text-align: center;
  width: 140px;
  min-width: 140px;
}
</style>
