<template>
  <div class="comment-menu">
    <button
      type="button"
      :key="action.label"
      :class="{ danger: action.isDanger }"
      @click="action.run"
      v-for="action in actions"
    >
      <component :is="action.icon" class="action-icon" :size="16" />
      {{ action.label }}
    </button>
  </div>
</template>

<script setup>
import {
  ArrowRightLeftIcon,
  Edit2Icon,
  EyeIcon,
  PinIcon,
  PinOffIcon,
  SendIcon,
  TrashIcon
} from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  isEditable: {
    type: Boolean,
    default: true
  },
  isEmpty: {
    type: Boolean,
    default: false
  },
  isPinnable: {
    type: Boolean,
    default: true
  },
  isPinned: {
    type: Boolean,
    default: false
  },
  canToggleForClient: {
    type: Boolean,
    default: false
  },
  canToggleDraft: {
    type: Boolean,
    default: false
  },
  isDraft: {
    type: Boolean,
    default: false
  },
  canMove: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'delete-clicked',
  'edit-clicked',
  'move-clicked',
  'pin-clicked',
  'toggle-draft-clicked',
  'toggle-for-client-clicked'
])

// Computed
// --------------------------------------------------------------------------
const actions = computed(() =>
  [
    {
      icon: props.isPinned ? PinOffIcon : PinIcon,
      isShown: props.isPinnable && !props.isEmpty,
      label: props.isPinned ? t('comments.unpin') : t('comments.pin'),
      run: () => emit('pin-clicked')
    },
    {
      icon: EyeIcon,
      isShown: props.canToggleForClient,
      label: t('comments.toggle_for_client'),
      run: () => emit('toggle-for-client-clicked')
    },
    {
      icon: SendIcon,
      isShown: props.canToggleDraft && props.isDraft,
      label: t('comments.publish_comment'),
      run: () => emit('toggle-draft-clicked')
    },
    {
      icon: Edit2Icon,
      isShown: props.isEditable,
      label: t('main.edit'),
      run: () => emit('edit-clicked')
    },
    {
      icon: ArrowRightLeftIcon,
      isShown: props.canMove,
      label: t('comments.move_to_task'),
      run: () => emit('move-clicked')
    },
    {
      icon: TrashIcon,
      isDanger: true,
      isShown: props.isEditable,
      label: t('main.delete'),
      run: () => emit('delete-clicked')
    }
  ].filter(action => action.isShown)
)
</script>

<style lang="scss" scoped>
.comment-menu {
  background: var(--background);
  border: 1px solid var(--border-alt);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  min-width: 180px;
  padding: var(--space-1);
  position: absolute;
  right: 0;
  top: calc(100% + var(--space-1));
  z-index: 100;
}

button {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--radius-md);
  color: var(--text);
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: var(--font-size-sm);
  gap: var(--icon-gap);
  padding: var(--space-2);
  text-align: left;
  transition: background-color var(--duration-fast) ease;
  white-space: nowrap;
  width: 100%;

  &:hover {
    background: var(--background-hover);
    color: var(--text-strong);
  }
}

.action-icon {
  color: var(--text-alt);
  flex-shrink: 0;
}

.danger,
.danger:hover,
.danger .action-icon {
  color: $red;
}

.danger:hover {
  background: rgba($red, 0.12);
}
</style>
