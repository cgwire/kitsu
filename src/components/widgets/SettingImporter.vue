<template>
  <div>
    <div
      class="project-import flexcolumn"
      v-if="availableProductions.length > 0"
    >
      <combobox-production
        :label="$t('settings.import_from_production')"
        :production-list="availableProductions"
        :with-margin="false"
        v-model="importProductionId"
      />
      <button-simple
        class="flexrow-item mt05"
        :disabled="!importProductionId"
        :is-loading="loadingImport"
        :text="$t('main.import')"
        @click="$emit('import-from-production', importProductionId)"
      />
    </div>
    <div>
      <p
        :class="{
          label: true,
          mt2: availableProductions.length > 0
        }"
      >
        {{ $t('settings.available_items') }}
      </p>
      <div class="import-list" v-if="items.length > 0">
        <transfer-list-item
          :key="`unlisted-item-${item.id}`"
          class="item-to-add"
          @add="$emit('import-item', item)"
          v-for="item in items"
        >
          <slot name="item-line" :item="item" />
        </transfer-list-item>
      </div>
      <p class="infos mt05" v-else>
        {{ $t('settings.no_more_available_items') }}
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import TransferListItem from '@/components/widgets/TransferListItem.vue'

const store = useStore()

defineProps({
  items: {
    type: Array,
    default: () => []
  },
  loadingImport: {
    type: Boolean,
    default: true
  }
})

defineEmits(['import-from-production', 'import-item'])

const importProductionId = ref(null)

const currentProduction = computed(() => store.getters.currentProduction)
const openProductions = computed(() => store.getters.openProductions)

const availableProductions = computed(() => {
  if (!currentProduction.value?.id) {
    return openProductions.value
  }
  return openProductions.value.filter(
    production => production.id !== currentProduction.value.id
  )
})

// The selected production stays as long as it is on offer: the top bar may
// switch the production under the mounted tab.
watch(
  availableProductions,
  productions => {
    if (!productions.some(({ id }) => id === importProductionId.value)) {
      importProductionId.value = productions[0]?.id ?? null
    }
  },
  { immediate: true }
)
</script>

<style lang="scss" scoped>
// the combo as wide as the Import button under it, its list too
.project-import {
  :deep(.production-combo) {
    width: 100%;
  }

  // from the outer edge of the combo, not from its padded content
  :deep(.select-input) {
    left: -1px;
    margin-left: 0;
    width: calc(100% + 2px);
  }
}

.import-list {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  flex: 1;
  margin-top: var(--space-2);
  padding: var(--space-1);
  overflow-y: auto;
  color: var(--text);
}

.label {
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  letter-spacing: 1px;
  text-transform: uppercase;
  margin-bottom: 0;

  .dark & {
    color: var(--text);
  }
}

.infos {
  font-style: italic;
  color: var(--text-alt);

  .dark & {
    color: var(--text);
  }
}
</style>
