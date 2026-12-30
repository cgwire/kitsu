<template>
  <div
    class="columns fixed-page panel-layout"
    :class="{
      'always-drawer': alwaysDrawer,
      'paneled-side': !plainSide,
      'side-beside-tabs': sideBesideTabs,
      'side-drawer': sideDrawer,
      'side-focused': sideFocused,
      'side-open': isSideOpen,
      'wide-drawer': wideDrawer,
      'with-side': side,
      'with-tabs': $slots.tabs
    }"
  >
    <div class="page-tabs" v-if="$slots.tabs">
      <slot name="tabs" />
    </div>
    <div class="column main-column">
      <div
        class="panels"
        :style="maxWidth ? { maxWidth: `${maxWidth}px` } : null"
      >
        <div
          class="page-panel filters-panel"
          :class="{
            'phone-fold': phoneFold,
            'tablet-fold': tabletFold,
            'phone-unfolded': filtersShown ?? isUnfolded
          }"
          v-if="$slots.filters"
        >
          <slot name="filters" />
          <filters-toggle
            class="phone-toggle"
            :count="phoneFoldCount"
            :icon="phoneFoldIcon"
            v-model="isUnfolded"
            v-if="phoneFold && filtersShown === undefined"
          />
        </div>
        <div class="page-panel list-panel">
          <slot name="list" />
        </div>
      </div>
    </div>
    <slot />
    <button
      class="side-handle"
      type="button"
      :aria-expanded="isSideOpen"
      :aria-label="$t(isSideOpen ? 'main.close' : 'main.show')"
      :title="$t(isSideOpen ? 'main.close' : 'main.show')"
      @click="isSideOpen = !isSideOpen"
      v-if="side && sideDrawer && sideFocused === undefined"
    >
      <component
        :is="isSideOpen ? PanelRightCloseIcon : PanelRightOpenIcon"
        :size="18"
      />
    </button>
    <div class="column side-column" v-if="side">
      <slot name="side" />
    </div>
  </div>
</template>

<script setup>
/*
 * The panel layout of a page: its filters in a panel, its saved searches and
 * its list in a second one, and a side panel when it has one. The tabs of a
 * page go above them all.
 *
 * With phone-fold, a phone shows the header of All Tasks: the controls
 * marked phone-lead (stretched) or phone-keep on a line that a funnel ends,
 * the others folded under it. The slot holds rows of controls: a row nested
 * in one is marked phone-row.
 */
import { PanelRightCloseIcon, PanelRightOpenIcon } from '@lucide/vue'
import { ref } from 'vue'

import FiltersToggle from '@/components/widgets/FiltersToggle.vue'

// Props / Emits
// --------------------------------------------------------------------------

defineProps({
  // with side-drawer: the side panel is a drawer at every width, desktop
  // included
  alwaysDrawer: { type: Boolean, default: false },
  // the state of the funnel of the page, which then replaces the one of the
  // layout (always false: a phone header of one line, with nothing to unfold)
  filtersShown: { type: Boolean, default: undefined },
  // the width the two panels stop growing at, in pixels
  maxWidth: { type: Number, default: 0 },
  phoneFold: { type: Boolean, default: false },
  // the number of filters set among the folded ones, for the funnel
  phoneFoldCount: { type: Number, default: 0 },
  // for a header that already has a funnel among its controls
  phoneFoldIcon: { type: String, default: 'funnel' },
  // the side keeps the look it has on the other pages: a full-height column
  plainSide: { type: Boolean, default: false },
  side: { type: Boolean, default: false },
  // the tabs keep to the main column, and the side panel runs beside them
  sideBesideTabs: { type: Boolean, default: false },
  // on tablets the side panel slides over the list when it is focused,
  // where it left the list half of the page
  sideDrawer: { type: Boolean, default: false },
  // On phones the side panel shows in place of the list, never beside it.
  // A page that hands no state has a side panel of tools: phones hide it,
  // and on tablets a handle of the layout opens its drawer.
  sideFocused: { type: Boolean, default: undefined },
  // with phone-fold: tablets fold the filters like phones, up to 1024px
  tabletFold: { type: Boolean, default: false },
  // with side-drawer: landscape tablets keep the drawer, up to 1366px
  wideDrawer: { type: Boolean, default: false }
})

// State
// --------------------------------------------------------------------------

const isSideOpen = ref(false)
const isUnfolded = ref(false)
</script>

<style lang="scss" scoped>
// The folded header of All Tasks, for the panels of filters that match $fold.
// A tablet has room for more on its first line: with $tablet, the controls
// marked tablet-keep stay on it too.
@mixin filters-fold($fold, $tablet: false) {
  $folded: ':not(.phone-row):not(.phone-lead):not(.phone-keep)';
  @if $tablet {
    $folded: $folded + ':not(.tablet-keep)';
  }

  // The rows of the page hand their controls over to the panel, which lays
  // them out: the first line ends on the funnel, of the page or of the
  // layout, and the folded controls wrap under it. A row is a root of the
  // slot, or any element marked phone-row under one.
  // (the left padding of the panel and the gaps between the lines are margins
  // of the controls: any of them can start a line, and Safari 14.0 has no
  // flex gap)
  .panel-layout .filters-panel#{$fold} {
    align-items: flex-end;
    flex-flow: row wrap;
    gap: 0;
    padding-left: 0;

    > :deep(:not(.phone-toggle)),
    :deep(.phone-row) {
      display: contents;
    }

    > .phone-toggle,
    > :deep(:not(.phone-toggle) > :not(.phone-row)),
    :deep(.phone-row > :not(.phone-row)) {
      // (in pixels: a control with a font size of its own keeps the grid)
      margin: 14px 0 0 14px;
      max-width: calc(100% - 14px);
      order: 1;
    }

    > :deep(* > .filler),
    :deep(.phone-row > .filler) {
      display: none;
    }

    // ends the first line: the folded controls start on the next one
    &::after {
      content: '';
      flex: 0 0 100%;
    }
  }

  // the first line (.panels: as many classes as the selectors above)
  .panel-layout .panels .filters-panel#{$fold} {
    > .phone-toggle,
    :deep(.phone-lead),
    :deep(.phone-keep),
    :deep(.filters-buttons) {
      margin-top: 0;
      order: 0;
    }

    > .phone-toggle,
    :deep(.filters-buttons) {
      display: flex;
    }

    @if $tablet {
      :deep(.tablet-keep) {
        margin-top: 0;
        order: 0;
      }

      :deep(.tablet-keep .label) {
        margin-bottom: 5px;
        padding-top: 0;
      }
    }

    // the status and task type comboboxes pad their label for the rows of a
    // desktop: here it made the header taller than the one of All Tasks
    :deep(.phone-lead .label),
    :deep(.phone-keep .label) {
      margin-bottom: 5px;
      padding-top: 0;
    }

    :deep(.phone-lead) {
      flex: 1;
      min-width: 0;

      // its control follows, whatever width it was given
      .combo,
      .datepicker,
      .department-combo,
      .people-field,
      .production-combo,
      .select,
      .select-input,
      .studio-combo,
      .task-type-combo,
      select {
        min-width: 0 !important;
        width: 100% !important;
      }

      // on two lines the field grew taller than the controls beside it
      // (block: an inline block that clips sits above the room of a descender)
      .multiselect__placeholder {
        display: block;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
  }

  .panel-layout .filters-panel#{$fold}:not(.phone-unfolded) {
    > :deep(:not(.phone-toggle) > #{$folded}:not(.filters-buttons)),
    :deep(.phone-row > #{$folded}:not(.filters-buttons)) {
      display: none;
    }
  }
}

.main-column {
  border: 0;
  overflow: hidden;
  // the 60px topbar and 10px above and below, 7px on the sides: the width
  // is what a list runs short of
  padding: 70px var(--space-2) 10px;
}

.panels {
  // the text of the theme, where the body keeps the darker one of Bulma
  color: var(--text);
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  margin: 0 auto;
}

// The tabs of a page run above its columns, in the place of their margin
// under the topbar: a row for them, another for the column a phone shows.
.with-tabs {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
}

.page-tabs {
  padding: 70px var(--space-2) 0;

  // Bulma sets the tabs apart from what follows: the columns already do
  :deep(.tabs) {
    margin-bottom: 0;
  }
}

.with-tabs .main-column,
.with-tabs.paneled-side .side-column {
  padding-top: 10px;
}

.with-tabs .side-column {
  margin-top: 0;
}

// the funnel of the layout is for phones, the handle of its drawer for
// tablets
.phone-toggle,
.side-handle {
  display: none;
}

// not .panel: Bulma gives that one a bottom margin and a font size
.page-panel {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  padding: 14px;
}

.filters-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.list-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
}

// the global .query-list margins indent the saved searches from the panel
// padding
.list-panel :deep(.query-list) {
  margin: 0;
}

// the default tag color is the panel background: take the tone made for
// tags laid on a panel (groups keep their inline tint)
.list-panel :deep(.search-queries .tag:not(.empty)) {
  background-color: var(--background-panel-tag);
}

// the dropdown of a group takes the same color, lifted off the panel (.group
// outweighs the color the list gives it, whichever style loads last)
.list-panel :deep(.search-queries .group .group-list) {
  background-color: var(--background-panel-tag);
  box-shadow: var(--shadow-md);
}

// a list sits right under the saved searches, in a frame of its own
.list-panel :deep(.data-list) {
  margin-top: 0;
}

.list-panel :deep(.datatable-wrapper) {
  border-radius: var(--radius-md);
}

// A search field has no background of its own: on a panel it takes the one
// of the comboboxes beside it.
.page-panel :deep(.search-field-wrapper),
.paneled-side .side-column :deep(.search-field-wrapper) {
  background: var(--background-input);
}

// the side panel is its own surface: the column only frames it, level with
// the filters panel
.panel-layout.paneled-side .side-column {
  background: transparent;
  padding: 10px var(--space-2);
}

.paneled-side .side-column :deep(.side.task-info) {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
}

// The task panel keeps the height of its column and scrolls what it holds:
// left alone it grows with it, for a column that scrolls.
.paneled-side .side-column :deep(.side-wrapper) {
  height: 100%;
}

// The resize handle of the task panel lies over the gutter before it, its
// line showing only on hover (the layout selector outweighs the dark theme
// color).
.panel-layout.paneled-side .side-column :deep(.extend-bar) {
  background: transparent;
  margin-left: -7px;
  width: 7px;

  &:hover {
    background: linear-gradient(var(--border), var(--border)) center / 3px 100%
      no-repeat;
  }
}

@media screen and (min-width: 769px) {
  // the tabs run over the two columns, the side one as wide as it asks
  .with-tabs {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .page-tabs {
    grid-column: 1 / -1;
  }

  // The tabs of the main column alone leave the side one its two rows, from
  // the topbar down, and the gutter between the columns.
  // (the main column names its cell: with no side column it took the free
  // one beside the tabs)
  .side-beside-tabs .page-tabs,
  .with-tabs.side-beside-tabs .main-column {
    grid-column: 1;
  }

  .with-tabs.side-beside-tabs .main-column {
    grid-row: 2;
  }

  .side-beside-tabs.with-side .page-tabs {
    padding-right: 0;
  }

  .with-tabs.side-beside-tabs .side-column {
    grid-column: 2;
    grid-row: 1 / -1;
    margin-top: 60px;
  }

  .with-tabs.side-beside-tabs.paneled-side .side-column {
    padding-top: 10px;
  }

  // the gutter before the side panel belongs to its column
  .paneled-side.with-side .main-column {
    padding-right: 0;
  }

  // The frame of a list is a sheet of the page color: the rows of a list in
  // sections round their own corners, over a background they expect behind
  // them. Phones get borderless cards instead.
  .list-panel :deep(.datatable-wrapper) {
    background: var(--background);
    border: 1px solid var(--border);
  }

  // The count under a list takes half a line above it, and as much under it
  // out of the padding of the panel.
  .list-panel :deep(.datatable-wrapper) {
    margin-bottom: var(--space-2);
  }

  .list-panel :deep(.data-list > p.has-text-centered) {
    margin-bottom: calc(var(--space-2) * -1);
  }

  // The frame is the outline of the whole list: the sections of a list
  // keep square rows in it, where they rounded their own first and last row
  // for a page without a frame.
  .list-panel :deep(.datatable.multi-section .datatable-row) {
    th:first-child,
    td:first-child,
    td:last-child {
      border-radius: 0;
    }
  }

  // The last row of the other lists rounds its corners too.
  // (not on a landscape phone: no frame there, and the chips of a card are
  // round)
  @media screen and (min-height: 501px) {
    .list-panel :deep(.datatable-wrapper .datatable-row) {
      td:first-child,
      td:last-child {
        border-radius: 0;
      }
    }
  }
}

// A landscape phone is wider than 768px and gets the cards of a phone: no
// frame around them there either.
@media screen and (max-height: 500px) and (orientation: landscape) {
  .list-panel :deep(.datatable-wrapper) {
    background: transparent;
    border: 0;
  }
}

// The drawer of a tablet, as the one of the entity pages: fixed under the
// topbar, it leaves the page its whole width and the list beside it stays
// in reach.
@mixin side-drawer($drawer) {
  // (as many classes as the rules that frame the column and pad it beside
  // the tabs; TaskInfo writes the width of its resizable panel inline)
  .panel-layout#{$drawer}.with-side .side-column {
    background: var(--background-panel);
    bottom: 0;
    margin-top: 0;
    max-width: none;
    min-width: 0 !important;
    overflow-y: auto;
    padding: 0;
    position: fixed;
    right: 0;
    top: 60px;
    transform: translateX(100%);
    // shut, it is out of reach of the keyboard, once it has slid out: a
    // field focused in it scrolled it out of sight
    transition:
      transform 0.25s ease,
      visibility 0s 0.25s;
    visibility: hidden;
    width: 420px !important;
    z-index: 250;
  }

  // shut, the drawer would cast its shadow over the edge of the page
  .panel-layout#{$drawer}.side-focused .side-column,
  .panel-layout#{$drawer}.side-open .side-column {
    box-shadow: var(--shadow-lg);
    transform: none;
    transition: transform var(--duration-slow) ease;
    visibility: visible;
  }

  // The backdrop of a page, a .drawer-backdrop in the default slot: it
  // catches the taps outside the drawer, to close it.
  #{$drawer} > :deep(.drawer-backdrop) {
    background: rgba(0, 0, 0, 0.4);
    bottom: 0;
    display: block;
    left: 0;
    opacity: 0;
    pointer-events: none;
    position: fixed;
    right: 0;
    top: 0;
    transition: opacity var(--duration-slow) ease;
    z-index: 249;

    &.is-open {
      opacity: 1;
      pointer-events: auto;
    }
  }

  // a tab on the edge of the screen, that follows the edge of the drawer
  #{$drawer} .side-handle {
    align-items: center;
    background: var(--background-panel);
    border: 1px solid var(--border);
    border-radius: var(--radius-md) 0 0 var(--radius-md);
    border-right: 0;
    box-shadow: var(--shadow-md);
    color: var(--text);
    cursor: pointer;
    display: flex;
    height: 48px;
    justify-content: center;
    padding: 0;
    position: fixed;
    right: 0;
    top: 50%;
    transition: right var(--duration-slow) ease;
    width: 28px;
    z-index: 251;
  }

  #{$drawer}.side-open .side-handle {
    right: 420px;
  }

  // out of the flow, the drawer leaves the page its right margin
  .panel-layout#{$drawer}.with-side .main-column,
  .panel-layout#{$drawer}.with-side .page-tabs {
    padding-right: var(--space-2);
  }

  #{$drawer} .side-column {
    // in the drawer the task panel is the sheet itself, not a panel on it
    :deep(.side.task-info) {
      border-radius: 0;
    }

    // a drawer is not resized
    :deep(.extend-bar) {
      display: none;
    }

    // the cross of the phone sheets, in the place of the one of the actions
    :deep(.side-panel-close) {
      display: flex;
    }

    :deep(.side-panel-close ~ .side-wrapper .clear-selection) {
      min-width: 36px;
      visibility: hidden;
    }

    // Under a bar of actions too: once it scrolls out, the pinned title of
    // the panel is beside the cross.
    :deep(.side-panel-close ~ .side-wrapper .header-title) {
      padding-right: 40px;
    }
  }
}

@media screen and (min-width: 769px) and (max-width: 1024px) {
  @include side-drawer('.side-drawer');
  @include filters-fold('.phone-fold.tablet-fold', true);
}

// A landscape tablet, 1366px for the widest: the side panel took a third of
// it, selection or not.
@media screen and (min-width: 1025px) and (max-width: 1366px) {
  @include side-drawer('.wide-drawer');
}

// A side panel of tools a page folds away on a desktop too.
@media screen and (min-width: 1025px) {
  @include side-drawer('.always-drawer');
}

@media (prefers-reduced-motion: reduce) {
  // (as many classes as the rules that slide the drawer)
  .panel-layout.side-drawer.with-side .side-column,
  .panel-layout.side-drawer.side-focused .side-column,
  .panel-layout.side-drawer.side-open .side-column,
  .side-drawer .side-handle,
  .side-drawer > :deep(.drawer-backdrop) {
    transition: none;
  }
}

@media screen and (max-width: 768px) {
  // room is short on a phone: half the margins above and below the panels too
  .main-column {
    padding: calc(60px + var(--space-2)) var(--space-2) var(--space-2);
  }

  .panels {
    gap: var(--space-2);
  }

  .page-tabs {
    padding: calc(60px + var(--space-2)) var(--space-2) 0;
  }

  .with-tabs .main-column {
    padding-top: var(--space-2);
  }

  // the cards of a list carry their own padding
  .list-panel {
    padding: var(--space-2);
  }

  @include filters-fold('.phone-fold');

  // read-only: the saved searches stay, without their editing
  .list-panel :deep(.query-list .tag.folder) {
    display: none;
  }

  // A list lets its cards overflow, for a page that scrolls: here they
  // scroll inside the panel, without the bar.
  .list-panel :deep(.datatable-wrapper) {
    overflow-y: auto;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  // TaskInfo writes the width of its resizable panel inline on the column
  .side-column {
    display: none;
    max-width: none;
    min-width: 0 !important;
    width: 100%;
  }

  .side-focused .main-column {
    display: none;
  }

  // The side panel is a sheet that takes the screen under the topbar, flush
  // with its edges, the cross that closes it floating in its corner. (as
  // many classes as the rule that makes the column a frame)
  .panel-layout.side-focused .side-column {
    background: var(--background-panel);
    display: block;
    padding: 0;
    position: relative;
  }

  .side-focused .side-column :deep(.side.task-info) {
    border-radius: 0;
  }
}
</style>
