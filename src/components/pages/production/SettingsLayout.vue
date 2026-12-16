<template>
  <div class="settings-page">
    <div class="wrapper">
      <nav class="settings-menu">
        <slot name="menu-top" />
        <div class="menu-groups">
          <div
            class="menu-group"
            v-for="group in menuGroups"
            :key="group.label"
          >
            <p class="menu-label">{{ $t(group.label) }}</p>
            <ul>
              <li
                :class="{ 'is-active': item.id === activeTab }"
                :key="item.id"
                v-for="item in group.items"
              >
                <router-link
                  :aria-current="item.id === activeTab ? 'page' : undefined"
                  :to="{ query: { tab: item.id } }"
                >
                  {{ $t(item.label) }}
                </router-link>
              </li>
            </ul>
          </div>
        </div>
      </nav>

      <div class="settings-content">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
// Props
// --------------------------------------------------------------------------

defineProps({
  activeTab: { type: String, default: '' },
  // [{ label, items: [{ id, label }] }], labels are i18n keys
  menuGroups: { type: Array, default: () => [] }
})
</script>

<style lang="scss" scoped>
.menu-label {
  color: var(--text);
  font-size: var(--font-size-2xs);
  letter-spacing: 0.1em;
  text-transform: uppercase;

  &:not(:first-child) {
    margin-top: var(--space-3);
  }

  &:not(:last-child) {
    margin-bottom: var(--space-3);
  }
}

// The .tab blocks come from the slot and carry the scope of the page, hence
// the :deep() rules to style them from here.

.wrapper {
  background: var(--background-page);
  margin-top: 0;
  overflow-y: scroll;
  padding: var(--space-5) var(--space-4) var(--space-4);
  flex: 1;
  display: flex;
  gap: var(--space-5);
}

.settings-menu {
  align-self: flex-start;
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  flex: 0 0 220px;
  padding: var(--space-5) var(--space-4) var(--space-4);
  position: sticky;
  top: 0;

  .menu-group + .menu-group {
    margin-top: var(--space-5);
  }

  .menu-label {
    color: var(--text-alt);
    font-size: var(--font-size-2xs);
    letter-spacing: 0.1em;
    margin-bottom: var(--space-1);
    text-transform: uppercase;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li {
    margin-bottom: var(--space-1);
  }

  a {
    border-radius: var(--radius-md);
    color: var(--text-panel);
    cursor: pointer;
    display: block;
    padding: var(--space-1) var(--space-3);

    &:hover {
      background: var(--background-hover);
    }
  }

  .is-active a,
  .is-active a:hover {
    background: var(--background-selected);
    color: var(--text-strong);
    font-weight: 600;
  }
}

.settings-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

:deep(.tab) {
  flex: 1;
  display: flex;
  flex-direction: column;
  max-width: 800px;
  overflow-y: auto;
  padding-left: 2px;
  padding-right: var(--space-4);
}

// Workflow tabs hold lists and tables, they need more room than forms. A
// long name widens the tab up to the page rather than scrolling its rows and
// the importer beside them out of sight.
:deep(.tab.is-wide) {
  max-width: 100%;
  min-width: min(1200px, 100%);
  width: max-content;
}

// Their rows are too long for that cap: the board roles wrapped and the last
// automation columns scrolled out of sight on a screen with room to spare.
:deep(.tab.is-full) {
  max-width: none;
}

// The look of the setting blocks of every tab lives here.
// Same look as the .block panels of the entity pages (Shot.vue)
:deep(.tab .section) {
  background: var(--background-block);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  margin-bottom: var(--space-4);
  padding: var(--space-5);
}

// Wide content scrolls inside its block instead of stretching it: tables
// in their wrapper, a list and its importer in their row. The block itself
// must not scroll: it would cut the combobox lists that open past its
// bottom.
:deep(.tab .section .asset-type-settings .columns),
:deep(.tab .section .production-task-types .columns),
:deep(.tab .section .task-type-settings .columns) {
  overflow-x: auto;
}

// Lets the automation list scroll in its wrapper rather than widen its
// column.
:deep(.tab .section .status-automation-settings .column) {
  min-width: 0;
}

// Empty list messages: modals also render a .box here, hence the parents.
:deep(.tab .column > .box),
:deep(.tab .background-settings > .box),
:deep(.tab .board-settings > .box) {
  border-radius: var(--radius-lg);
}

// Direct children only: the Clients preview header lays out its own title.
// The shared list components (asset types, task types, automations,
// board) have fixed widths for the studio template page: here they fill
// their panel.
:deep(.tab .section .columns > .column:first-child) {
  flex: 1 1 auto;
  max-width: none;
}

:deep(.tab .section .datatable),
:deep(.tab .section .list),
:deep(.tab .section .columns > .column > .box),
:deep(.tab .section > .box) {
  max-width: none;
  min-width: 0;
  width: 100%;
}

:deep(.tab .section .datatable) {
  border-radius: var(--radius-md);
  overflow: hidden;
}

// A long studio list would otherwise stretch the page below the linked items
:deep(.tab .section .import-list) {
  flex: none;
  max-height: 400px;
}

:deep(.tab .section .datatable th) {
  background: transparent;
}

:deep(.tab .section > .subtitle) {
  border-bottom: 0;
  margin-bottom: var(--space-6);
  margin-top: 0;
}

:deep(.tab .explanation) {
  color: var(--text-alt);
}

// Same look as the TextField description, for the Checkbox that has no
// description prop.
:deep(.tab .field-help) {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  margin-top: var(--space-1);
}

// Short numeric settings: the input sits on the left of its label, the
// description on its own line below.
:deep(.tab .number-line) {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);

  .label {
    margin-bottom: 0;
  }

  .control {
    flex: 0 0 auto;
    order: -1;
  }

  .help {
    flex: 0 0 100%;
    margin-top: 0;
  }

  .input {
    padding: var(--space-1) var(--space-1);
    width: 45px;
    height: 35px;
  }
}

// Light theme only: on the grey page the panel grey would blend in.
:global(.theme:not(.dark) .settings-page .settings-menu),
:global(.theme:not(.dark) .settings-page .menu-groups) {
  background: var(--background);
}

// Dark theme keeps the background app.scss gives to .dark .box
:global(.dark .settings-page .tab .section) {
  background: $dark-grey-light;
}

// a tablet gives the menu less of its width
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .settings-menu {
    flex-basis: 180px;
  }
}

@media screen and (max-width: 768px) {
  // room is short on a phone: the margins of the panel layout there
  .wrapper {
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
  }

  // The tabs scroll sideways in a panel of their own: what a page puts
  // above them stays in view, out of that panel.
  .settings-menu {
    align-self: stretch;
    background: transparent;
    flex: 0 0 auto;
    padding: 0;
    position: static;

    .menu-groups {
      background: var(--background-panel);
      border-radius: var(--radius-lg);
      overflow-x: auto;
      padding: var(--space-2);
    }

    .menu-groups,
    ul {
      display: flex;
      gap: var(--space-2);
      white-space: nowrap;
    }

    .menu-group + .menu-group {
      margin-top: 0;
    }

    .menu-label {
      display: none;
    }
  }

  :global(.theme:not(.dark) .settings-page .settings-menu) {
    background: transparent;
  }

  // The wrapper scrolls the stacked page. Left to scroll, a tab kept 14px
  // on the right, 2px on the left, and cut the shadow of its blocks.
  :deep(.tab) {
    overflow: visible;
    padding: 0;
  }

  :deep(.tab .section) {
    padding: var(--space-5);
  }

  :deep(.tab .columns .column + .column) {
    display: none;
  }

  :deep(.tab .remove),
  :deep(.tab .grab),
  :deep(.tab .name-full) {
    display: none !important;
  }

  :deep(.background-settings .flexrow.mt1.mb1),
  :deep(.status-automation-settings .add-status-automation) {
    display: none;
  }

  :deep(.background-settings .datatable th:last-child),
  :deep(.background-settings .datatable td:last-child),
  :deep(.background-settings .is-default) {
    display: none !important;
  }

  :deep(.tab .datatable-row .button) {
    display: none !important;
  }

  :deep(.board-settings .roles .button) {
    display: none;
  }

  :deep(.board-settings .roles .bool-field) {
    pointer-events: none;
    opacity: 0.7;
  }

  :deep(.board-settings .datatable-row .roles .bool-field) {
    flex: 0 0 100% !important;
    width: 100% !important;
    margin-bottom: var(--space-1);
  }

  :deep(.tab .datatable),
  :deep(.tab .datatable.list),
  :deep(.tab table.list) {
    display: block;
    background: transparent;
    overflow-x: visible;
    min-width: 0 !important;
    max-width: 100% !important;
    width: 100% !important;
    white-space: normal;
  }

  :deep(.tab .columns),
  :deep(.tab .columns .column) {
    max-width: 100%;
    min-width: 0;
    width: auto;
  }

  :deep(.tab .datatable .datatable-head),
  :deep(.tab .datatable thead) {
    display: none;
  }

  :deep(.tab .datatable .datatable-body),
  :deep(.tab .datatable tbody) {
    display: block;
  }

  :deep(.tab .datatable .datatable-row),
  :deep(.tab .datatable .datatable-row:nth-child(even)),
  :deep(.tab .datatable .datatable-row:hover),
  :deep(.tab .datatable .datatable-row:last-child) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    margin-bottom: var(--space-2);
    background-color: var(--background) !important;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    width: 100%;
    box-sizing: border-box;
    max-width: 100%;
  }

  :deep(.tab .datatable .datatable-row td),
  :deep(.tab .datatable .datatable-row:last-child td),
  :deep(.tab .datatable .datatable-row:last-child:nth-child(even) td),
  :deep(.tab .datatable .datatable-row:last-child:hover td) {
    display: block;
    padding: 0;
    border: 0;
    background-color: transparent !important;
    width: auto;
    min-width: 0;
    max-width: none;
  }
}
</style>
