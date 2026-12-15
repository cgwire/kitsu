<template>
  <div class="notification-bell" :class="{ active: isNotificationPage }">
    <router-link
      :title="$t('notifications.title')"
      :to="{ name: 'notifications' }"
    >
      <bell-icon
        class="align-middle"
        :class="
          isNewNotification ? 'has-notifications' : 'has-no-notifications'
        "
      />
      <span
        class="number"
        :title="`${notificationCount} ${$t('notifications.unread_notifications', { count: notificationCount })}`"
        v-if="isNewNotification"
      >
        {{ notificationCount }}
      </span>
    </router-link>
  </div>
</template>

<script setup>
import { BellIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

const route = useRoute()
const store = useStore()

const isNewNotification = computed(() => store.getters.isNewNotification)
const notificationCount = computed(() => store.getters.notificationCount)

const isNotificationPage = computed(() => {
  return route.name === 'notifications'
})
</script>

<style lang="scss" scoped>
.number {
  align-items: center;
  background-color: var(--background-alt);
  border-radius: var(--radius-pill);
  display: inline-flex;
  font-size: var(--font-size-lg);
  height: 2em;
  justify-content: center;
  margin-right: var(--space-5);
  min-width: 2.5em;
  padding: var(--space-1) var(--space-2);
  text-align: center;
  vertical-align: top;
}

.dark {
  .has-no-notifications {
    color: $grey;

    &:hover {
      color: $white;
    }
  }

  .has-notifications {
    color: $pink;
  }

  .number {
    background: $pink-light;
    border: 2px solid $pink-strong;
    color: $pink-strong;
    font-size: var(--font-size-sm);
  }
}

.notification-bell {
  position: relative;
  width: 40px;
  height: 40px;

  &.active {
    border-radius: 50%;
    background: var(--selectable-accent);

    .dark & {
      background: $dark-grey-light;
    }
  }
}

.has-no-notifications {
  color: $light-grey;

  &:hover {
    color: var(--text);
  }
}

.has-notifications {
  color: $orange;
}

.number {
  position: absolute;
  left: 20px;
  top: 3px;
  background: $orange-light;
  border: 2px solid $orange;
  color: $orange;
  font-size: var(--font-size-2xs);
  margin: 0;
  width: auto;
  min-width: 20px;
  height: 20px;
  padding: 2px;
}
</style>
