<template>
  <router-link
    class="avatar has-text-centered"
    :class="{ bot: person.is_bot }"
    :style="style"
    :title="person.full_name"
    :to="{
      name: 'person',
      params: {
        person_id: person.id
      }
    }"
    v-if="person?.id && isLink"
  >
    <img
      :loading="isLazy ? 'lazy' : undefined"
      alt=""
      :src="person.avatarPath"
      v-if="person.has_avatar"
    />
    <span class="initials" v-else>{{ person.initials }}</span>
  </router-link>

  <span
    class="avatar has-text-centered"
    :class="{ bot: person.is_bot }"
    :title="person.full_name"
    :style="style"
    v-else-if="person"
  >
    <img
      :loading="isLazy ? 'lazy' : undefined"
      alt=""
      :src="person.avatarPath"
      v-if="person.has_avatar"
    />
    <span class="initials" v-else>{{ person.initials }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  person: {
    type: Object,
    required: true
  },
  size: {
    type: Number,
    default: 40
  },
  isLink: {
    type: Boolean,
    default: true
  },
  isLazy: {
    type: Boolean,
    default: true
  }
})

// Two capitals fill about half of the circle, and stay readable in the
// smallest ones.
const fontSize = computed(() => Math.max(10, Math.round(props.size * 0.45)))

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: props.person.has_avatar ? 0 : `${fontSize.value}px`,
  backgroundColor: props.person.color
}))
</script>

<style lang="scss" scoped>
.avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  flex-shrink: 0;

  a {
    margin: 0;
  }

  img {
    max-height: 100%;
    height: 100%;
    width: 100%;
  }
}

// The class pair outranks the global .flexrow-item:last-child, .no-margin and
// .mr02 rules, which the production build may load after this file
.avatar.flexrow-item {
  margin-right: 10px;
}
</style>
