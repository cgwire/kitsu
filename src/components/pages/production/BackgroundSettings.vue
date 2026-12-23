<template>
  <div class="background-settings">
    <div class="flexrow mt1 mb1" v-if="remainingBackgrounds.length">
      <combobox
        class="flexrow-item mb0"
        :options="remainingBackgroundsOptions"
        v-model="backgroundToAdd"
      />
      <button class="button flexrow-item" @click="onAdd">
        {{ $t('main.add') }}
      </button>
    </div>
    <empty-section
      :text="
        allBackgrounds.length
          ? $t('settings.production.empty_backgrounds')
          : $t('backgrounds.no_background')
      "
      v-if="linkedBackgrounds.length === 0"
    >
      <router-link
        class="button"
        :to="{ name: 'backgrounds' }"
        v-if="!allBackgrounds.length && isCurrentUserAdmin"
      >
        {{ $t('backgrounds.title') }}
      </router-link>
    </empty-section>
    <div class="datatable-wrapper" v-else>
      <table class="datatable">
        <thead class="datatable-head">
          <tr>
            <th class="name">{{ $t('backgrounds.fields.name') }}</th>
            <th class="is-default">
              {{ $t('backgrounds.fields.is_default') }}
            </th>
            <th class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body">
          <tr
            class="datatable-row"
            v-for="background in linkedBackgrounds"
            :key="background.id"
          >
            <td class="name">
              <span class="flexrow">
                <a
                  class="thumbnail-wrapper thumbnail-picture entity-thumbnail flexrow-item"
                  :href="background.url"
                  target="_blank"
                  v-if="background.url"
                >
                  <img
                    :src="background.thumbnail"
                    :alt="background.name"
                    width="100"
                    height="67"
                  />
                </a>
                {{ background.name }}
              </span>
            </td>
            <td class="is-default">
              <boolean-field
                class="ml05 mb0"
                :disabled="isGlobalDefault(background)"
                :label="$t('backgrounds.fields.is_default')"
                :model-value="String(isCurrentDefault(background))"
                @click="value => onSetDefault(background, value === 'true')"
              />
            </td>
            <td>
              <button class="button" @click="$emit('remove', background.id)">
                {{ $t('main.remove') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="has-text-centered nb-backgrounds" v-if="linkedBackgrounds.length">
      {{ linkedBackgrounds.length }}
      {{ $t('backgrounds.number', { count: linkedBackgrounds.length }) }}
    </p>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'

import BooleanField from '@/components/widgets/BooleanField.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'

// Composables
// --------------------------------------------------------------------------
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  backgrounds: { type: Array, default: () => [] },
  allBackgrounds: { type: Array, default: () => [] },
  defaultBackgroundId: { type: String, default: null }
})

const emit = defineEmits(['add', 'remove', 'set-default'])

// State
// --------------------------------------------------------------------------
const backgroundToAdd = ref(null)

// Computed
// --------------------------------------------------------------------------
const backgroundMap = computed(
  () => new Map(props.allBackgrounds.map(bg => [bg.id, bg]))
)

// only an admin reaches the page of the studio backgrounds
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)

const linkedBackgrounds = computed(() =>
  props.backgrounds.map(bg => ({ ...backgroundMap.value.get(bg.id), ...bg }))
)

const linkedIds = computed(() => new Set(props.backgrounds.map(bg => bg.id)))

const remainingBackgrounds = computed(() =>
  props.allBackgrounds.filter(bg => !linkedIds.value.has(bg.id))
)

const remainingBackgroundsOptions = computed(() =>
  remainingBackgrounds.value.map(bg => ({
    label: bg.name,
    value: bg.id
  }))
)

// Functions
// --------------------------------------------------------------------------
const isCurrentDefault = background =>
  props.defaultBackgroundId
    ? background.id === props.defaultBackgroundId
    : Boolean(background.is_default)

const isGlobalDefault = background =>
  background.is_default && isCurrentDefault(background)

const onAdd = () => {
  if (backgroundToAdd.value) emit('add', backgroundToAdd.value)
}

const onSetDefault = (background, isDefault) => {
  emit('set-default', isDefault ? background.id : null)
}

// Watchers
// --------------------------------------------------------------------------
watch(
  remainingBackgrounds,
  list => {
    backgroundToAdd.value = list[0]?.id || null
  },
  { immediate: true }
)
</script>

<style lang="scss" scoped>
// The count below keeps its own margin.
.datatable-wrapper {
  margin-bottom: 0;
}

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
  width: 200px;
  white-space: nowrap;
}

.nb-backgrounds {
  margin-top: var(--space-4);
  color: var(--text);
}
</style>
