<template>
  <div class="avatar-wrapper">
    <span
      class="avatar has-text-centered"
      :class="{ bot: person.is_bot }"
      :title="person.full_name"
      :style="style"
    >
      <img
        :loading="isLazy ? 'lazy' : undefined"
        :alt="person.full_name"
        :src="person.avatarPath"
        v-if="person.has_avatar"
      />
      <template v-else>{{ person.initials }}</template>
    </span>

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
import { computed } from 'vue'
import { useStore } from 'vuex'

const store = useStore()

const props = defineProps({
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
  fontSize: {
    type: Number,
    default: 18
  },
  isLazy: {
    type: Boolean,
    default: true
  }
})

defineEmits(['unassign'])

const isDarkTheme = computed(() => store.getters.isDarkTheme)

const style = computed(() => {
  return {
    color: isDarkTheme.value ? '#333' : '#FFF',
    'font-weight': isDarkTheme.value ? 600 : 400,
    width: `${props.size}px`,
    height: `${props.size}px`,
    fontSize: `${props.fontSize}px`,
    backgroundColor: props.person.color
  }
})
</script>

<style lang="scss" scoped>
.avatar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;

  a {
    padding: 0;
    margin: 0;
  }

  img {
    max-height: 100%;
    height: 100%;
    width: 100%;
  }
}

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
    padding: 0.5em;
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
      margin-bottom: 0.5em;
    }

    &:last-child {
      margin-top: 0.5em;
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
