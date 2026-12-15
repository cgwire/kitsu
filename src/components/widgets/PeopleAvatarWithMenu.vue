<template>
  <div class="avatar-wrapper">
    <people-avatar
      :is-lazy="isLazy"
      :is-link="false"
      :person="person"
      :size="size"
    />

    <div class="avatar-menu">
      <router-link
        :to="{ name: 'person', params: { person_id: person.id } }"
        class="menu-button flexrow"
        @click.stop
      >
        <user-icon class="flexrow-item" :size="16" />
        <span class="flexrow-item">
          {{ $t('main.avatar.open_page', { personName: person.name }) }}
        </span>
      </router-link>
      <div
        class="menu-button flexrow"
        role="button"
        tabindex="0"
        @click.stop="$emit('unassign', person)"
        @keydown.enter.stop.prevent="$emit('unassign', person)"
        @keydown.space.stop.prevent="$emit('unassign', person)"
      >
        <user-minus-icon class="flexrow-item" :size="16" />
        <span class="flexrow-item">
          {{ $t('main.avatar.unassign', { personName: person.name }) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { UserIcon, UserMinusIcon } from '@lucide/vue'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

defineProps({
  person: {
    type: Object,
    default: () => ({
      id: 'empty',
      color: '#FFF'
    })
  },
  size: {
    type: Number,
    default: 40
  },
  isLazy: {
    type: Boolean,
    default: true
  }
})

defineEmits(['unassign'])
</script>

<style lang="scss" scoped>
.flexrow-item {
  margin-right: 10px;
}

.avatar-wrapper {
  position: relative;

  .avatar-menu {
    background: var(--background-alt);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-md);
    display: none;
    left: -3px;
    padding: var(--space-2);
    position: absolute;
    visibility: hidden;
    width: 250px;
    z-index: 3;
  }

  .menu-button {
    align-items: center;
    color: var(--text);
    border-radius: var(--radius-sm);
    padding: 5px;

    &:first-child {
      color: var(--text);
      margin-bottom: var(--space-2);
    }

    &:last-child {
      margin-top: var(--space-2);
    }

    &:hover {
      background: var(--background-hover);
    }
  }

  &:hover {
    .avatar-menu {
      display: inline-block;
      visibility: visible;
    }
  }
}
</style>
