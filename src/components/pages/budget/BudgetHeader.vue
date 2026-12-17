<template>
  <div class="budget-header">
    <div class="flexrow budget-actions" aria-hidden="true" v-if="isLoading">
      <span class="skeleton-block version" />
      <span class="skeleton-block icon" />
      <span class="skeleton-block icon" />
      <span class="skeleton-block view" />
      <span class="skeleton-block view" />
      <div class="filler"></div>
      <span class="skeleton-block icon" />
      <span class="skeleton-block view" />
    </div>

    <div class="flexrow mt2" v-else-if="isError">
      <p class="list-error">
        {{ $t('budget.budgets_error') }}
      </p>
    </div>

    <div
      class="no-budget has-text-centered mt2"
      v-else-if="!budget || !budget.id"
    >
      <p>
        {{ $t('budget.no_budget_found') }}
      </p>
      <p class="mt1 has-text-centered create-budget-button is-hidden-mobile">
        <button-simple
          data-tour="new-budget"
          :text="$t('budget.create_budget')"
          is-big
          @click="$emit('new-version')"
        />
      </p>
    </div>

    <div
      class="flexrow budget-actions phone-row"
      data-tour="budget-actions"
      v-else
    >
      <h3 class="selected-budget flexrow-item phone-lead">
        <combobox-styled
          :aria-label="$t('budget.title')"
          :options="budgetOptions"
          :model-value="budget"
          @change="value => $emit('change-budget', value)"
        />
      </h3>
      <button-simple
        class="mr05 is-hidden-mobile"
        :title="$t('budget.edit_budget')"
        icon="pencil"
        @click="$emit('edit-budget')"
      />
      <button-simple
        class="mr05 is-hidden-mobile"
        :title="$t('budget.delete_budget')"
        icon="trash"
        @click="$emit('delete-budget')"
      />
      <button-simple
        class="mr05"
        :active="isShowingExpenses"
        :is-loading="isLoadingExpenses"
        :text="$t('budget.show_expenses')"
        @click="$emit('toggle-expenses')"
      />
      <button-simple
        class="mr05"
        :active="isShowingItems"
        :text="$t('budget.show_items')"
        @click="$emit('toggle-items')"
      />
      <span class="error" v-if="isErrorExpenses">
        {{ $t('budget.expenses_error') }}
      </span>
      <div class="flexrow end-actions is-hidden-mobile">
        <button-simple
          class="flexrow-item"
          icon="export"
          :title="$t('main.csv.export_file')"
          @click="$emit('export-budget')"
        />
        <button-simple
          :text="$t('budget.new_version')"
          icon="plus"
          @click="$emit('new-version')"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'

defineProps({
  budgetOptions: {
    type: Array,
    default: () => []
  },
  budget: {
    type: Object
  },
  isLoading: {
    type: Boolean,
    default: false
  },
  isError: {
    type: Boolean,
    default: false
  },
  isErrorExpenses: {
    type: Boolean,
    default: true
  },
  isLoadingExpenses: {
    type: Boolean,
    default: false
  },
  isShowingExpenses: {
    type: Boolean,
    default: false
  },
  isShowingItems: {
    type: Boolean,
    default: false
  }
})

defineEmits([
  'change-budget',
  'delete-budget',
  'edit-budget',
  'export-budget',
  'new-version',
  'toggle-expenses',
  'toggle-items'
])
</script>

<style lang="scss" scoped>
.no-budget {
  p {
    font-size: var(--font-size-xl);

    .dark & {
      color: $white;
    }
  }
}

.create-budget-button {
  font-size: var(--font-size-2xl);
}

.selected-budget {
  font-size: var(--font-size-xl);
}

// Wraps rather than pushing its last buttons out of the main column, which
// clips them: a long version name or label takes the room of a tablet. The
// skeleton stays on one line: a phone header has only one.
.budget-actions:not([aria-hidden]) {
  flex-wrap: wrap;
  row-gap: 0.5em;
}

// on the right of its line, wrapped or not
.end-actions {
  margin-left: auto;
}

.budget-actions .button {
  color: var(--text);
  height: 42px;
}

// the controls of the row, at their size
.budget-actions .skeleton-block {
  height: 42px;
  margin-right: var(--space-2);

  &.version {
    width: 220px;
  }

  &.icon {
    width: 42px;
  }

  &.view {
    width: 130px;

    &:last-child {
      margin-right: 0;
    }
  }
}

// on a phone the message has the size of the text
@media screen and (max-width: 768px) {
  .no-budget p {
    font-size: var(--font-size-md);
  }

  // as tall as the funnel beside it, at the size of the text
  .selected-budget {
    font-size: var(--font-size-md);

    :deep(.combo) {
      display: flex;
      flex-direction: column;
      height: 42px;
      justify-content: center;
      margin-top: 0;
    }
  }

  // unfolded, the two views take the width of the panel: at their own
  // widths they made a ragged column
  .budget-actions .button {
    flex: 1 1 100%;
    margin-right: 0;
  }
}
</style>
