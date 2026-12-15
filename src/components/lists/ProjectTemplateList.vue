<template>
  <div class="project-template-list">
    <cards-loading-skeleton
      :cards="3"
      :card-width="300"
      :lines="4"
      :preview-height="0"
      :with-title="false"
      fluid
      v-if="isLoading"
    />
    <p class="error has-text-centered" v-else-if="isError">
      {{ $t('main.loading_error') }}
    </p>
    <ul class="template-cards" v-else>
      <li class="template-card" :key="entry.id" v-for="entry in entries">
        <div class="card-header">
          <router-link class="template-name" :to="getSettingsRoute(entry)">
            {{ entry.name }}
          </router-link>
          <div class="template-actions">
            <button
              class="action action-delete"
              type="button"
              :aria-label="`${$t('row_actions.delete')}: ${entry.name}`"
              :title="$t('row_actions.delete')"
              data-test="button-delete"
              @click="$emit('delete-clicked', entry)"
            >
              <trash-icon :size="16" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          class="template-tags"
          v-if="entry.production_type || entry.production_style"
        >
          <span class="tag" v-if="entry.production_type">
            {{ $t(`productions.type.${entry.production_type}`) }}
          </span>
          <span class="tag" v-if="entry.production_style">
            {{ $t(`productions.style.${getStyleKey(entry.production_style)}`) }}
          </span>
        </div>

        <p class="template-description" v-if="entry.description">
          {{ entry.description }}
        </p>

        <dl
          class="facts"
          :class="`facts-${group.id}`"
          :key="group.id"
          v-for="group in getFactGroups(entry)"
        >
          <div class="fact" :key="fact.label" v-for="fact in group.facts">
            <dt>{{ $t(fact.label) }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        </dl>

        <div class="card-footer">
          <router-link
            class="button edit-template"
            :to="getSettingsRoute(entry)"
          >
            <settings-2-icon :size="16" aria-hidden="true" />
            {{ $t('project_templates.edit_template') }}
          </router-link>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { Settings2Icon, TrashIcon } from '@lucide/vue'

import { PRODUCTION_STYLE_OPTIONS } from '@/lib/productions'

import CardsLoadingSkeleton from '@/components/widgets/CardsLoadingSkeleton.vue'

// Props / Emits
// --------------------------------------------------------------------------

defineProps({
  entries: { type: Array, default: () => [] },
  isLoading: { type: Boolean, default: false },
  isError: { type: Boolean, default: false }
})

defineEmits(['delete-clicked'])

// Functions
// --------------------------------------------------------------------------

const getSettingsRoute = entry => ({
  name: 'project-template-settings',
  params: { template_id: entry.id }
})

// A style value is not its locale key: motion-design, motion_design.
const getStyleKey = value =>
  PRODUCTION_STYLE_OPTIONS.find(option => option.value === value)?.label ||
  value

// The format of the productions the template creates, then what it holds.
const getFactGroups = entry => [
  {
    id: 'format',
    facts: [
      { label: 'productions.fields.fps', value: entry.fps || '-' },
      { label: 'productions.fields.ratio', value: entry.ratio || '-' },
      {
        label: 'productions.fields.resolution',
        value: entry.resolution || '-'
      }
    ]
  },
  {
    id: 'content',
    facts: [
      ['task_types', entry.task_types],
      ['asset_types', entry.asset_types],
      ['task_statuses', entry.task_statuses],
      ['metadata_descriptors', entry.metadata_descriptors]
    ].map(([tab, items]) => ({
      label: `project_templates.tabs.${tab}`,
      value: items?.length || 0
    }))
  }
]
</script>

<style lang="scss" scoped>
.project-template-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
}

.template-cards {
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.template-card {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-4) var(--space-4);
  transition:
    border-color var(--duration-fast) ease,
    box-shadow var(--duration-fast) ease;

  .dark & {
    background: var(--background-alt);
  }

  &:hover,
  &:focus-within {
    border-color: var(--border-alt);
    box-shadow: var(--shadow-md);
  }
}

.card-header {
  align-items: flex-start;
  display: flex;
  gap: var(--space-2);
}

.template-name {
  color: var(--text-panel);
  flex: 1;
  font-size: var(--font-size-lg);
  font-weight: 600;
  line-height: 1.3;
  min-width: 0;
  overflow-wrap: anywhere;

  &:hover {
    text-decoration: underline;
  }
}

.template-actions {
  display: flex;
  flex-shrink: 0;
  margin: -4px -6px 0 0;
}

.action {
  background: none;
  border: none;
  border-radius: 50%;
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  padding: 6px;

  &:hover {
    background: var(--background-hover);
    color: $red;
  }
}

// A mouse finds the delete of a card under the pointer: the others stay
// quiet.
@media (hover: hover) and (pointer: fine) {
  .action {
    opacity: 0;
    transition: opacity var(--duration-fast) ease;
  }

  .template-card:hover .action,
  .action:focus-visible {
    opacity: 1;
  }
}

.template-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: calc(var(--space-1) * -1);
}

.tag {
  background: var(--background-alt);
  border-radius: var(--radius-pill);
  color: var(--text);
  font-size: var(--font-size-2xs);
  font-weight: 500;
  padding: 0.15em var(--space-2);

  .dark & {
    background: var(--background);
  }

  // the type first, in the accent of the app
  &:first-child {
    background: rgba($green, 0.14);
    color: var(--text-panel);
  }
}

.template-description {
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: var(--text-alt);
  display: -webkit-box;
  font-size: var(--font-size-sm);
  line-height: 1.45;
  margin: 0;
  overflow: hidden;
}

.facts {
  display: grid;
  margin: 0;
}

.fact {
  min-width: 0;

  dt {
    color: var(--text-alt);
    font-size: var(--font-size-3xs);
    letter-spacing: 0.04em;
    overflow: hidden;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  dd {
    color: var(--text-panel);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    margin: 0;
    overflow-wrap: anywhere;
  }
}

// The format of the productions, in an inset strip
.facts-format {
  background: var(--background-alt);
  border-radius: var(--radius-md);
  gap: var(--space-2);
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: var(--space-2) var(--space-3);

  .dark & {
    background: var(--background);
  }
}

// What the template holds: the figures first
.facts-content {
  gap: var(--space-2) var(--space-4);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: 0 var(--space-3);

  .fact {
    align-items: baseline;
    display: flex;
    flex-direction: row-reverse;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  dt {
    font-size: var(--font-size-2xs);
    letter-spacing: 0;
    text-transform: none;
  }

  dd {
    font-size: var(--font-size-lg);
    font-weight: 600;
  }
}

// at the bottom of the card, whatever the height of the others
.card-footer {
  margin-top: auto;
  padding-top: var(--space-1);
}

.edit-template {
  gap: var(--space-1);
  justify-content: center;
  width: 100%;
}

// A finger needs bigger targets than the icons
@media (pointer: coarse) {
  .action {
    padding: 10px;
  }
}

// A phone only reads.
@media screen and (max-width: 768px) {
  .template-cards {
    grid-template-columns: minmax(0, 1fr);
  }

  .template-actions,
  .card-footer {
    display: none;
  }
}
</style>
