<template>
  <div class="kanban-loading-skeleton" aria-hidden="true">
    <div
      class="skeleton-column"
      :key="`skeleton-column-${column}`"
      v-for="(cards, column) in LANES"
    >
      <div class="column-title">
        <span class="skeleton-block status" />
        <span class="skeleton-block count" />
      </div>
      <div class="skeleton-cards skeleton-fade">
        <div
          class="skeleton-card skeleton-enter"
          :key="`skeleton-card-${column}-${card}`"
          :style="{ '--row-index': card - 1 }"
          v-for="card in cards"
        >
          <div class="preview">
            <span class="skeleton-block avatar" />
          </div>
          <div class="infos">
            <span class="skeleton-block production" />
            <div class="entity-line">
              <span class="skeleton-block entity" />
              <span class="skeleton-block task-type" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
// The cards of each lane: a board never fills its statuses evenly.
const LANES = [3, 2, 3, 1]
</script>

<style lang="scss" scoped>
// The sizes are those of the lanes and cards of KanbanBoard.
.kanban-loading-skeleton {
  align-items: flex-start;
  display: flex;
  gap: 16px;
  overflow: hidden;
}

// the color of a lane in the board panels (task-panels.scss)
.skeleton-column {
  background: var(--background);
  border-radius: var(--radius-lg);
  flex: 0 0 300px;

  .dark & {
    background: var(--background-panel);
  }
}

.column-title {
  align-items: center;
  display: flex;
  gap: var(--space-2);
  padding: var(--space-2) 12px var(--space-1);
}

.skeleton-cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-3) 12px var(--space-4);
}

.skeleton-card {
  background: var(--background-alt-2);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.12),
    0 2px 8px rgba(0, 0, 0, 0.06);
  display: flex;
  flex-direction: column;
  min-height: 180px;

  .dark & {
    border-color: #55585d;
  }
}

.preview {
  background: rgba(var(--border-rgb), 0.25);
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  flex: 1;
  position: relative;
}

.infos {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: var(--space-2) var(--space-2) var(--space-2);
}

.entity-line {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: space-between;
}

.skeleton-block {
  &.status {
    border-radius: var(--radius-lg);
    height: 24px;
    width: 52px;
  }

  &.count {
    height: 10px;
    width: 12px;
  }

  &.avatar {
    border-radius: 50%;
    height: 20px;
    position: absolute;
    right: 8px;
    top: 8px;
    width: 20px;
  }

  &.production {
    height: 8px;
    width: 80px;
  }

  &.entity {
    height: 14px;
    width: 120px;
  }

  // square on the left, where the real tag has its color
  &.task-type {
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    height: 25px;
    width: 64px;
  }
}

// a phone shows one lane, the next one peeking, with smaller cards
@media screen and (max-width: 768px) {
  .skeleton-column {
    flex-basis: 75vw;
  }

  .skeleton-card {
    min-height: 110px;
  }
}
</style>
