<template>
  <div class="production-name flexrow" v-if="production">
    <span
      class="flexrow-item avatar has-text-centered"
      :class="{ letter: !production.has_avatar }"
      :style="{
        background: avatarColor,
        width: `${size}px`,
        height: `${size}px`,
        fontSize: `${Math.max(Math.min(size - 15, Math.round(size * 0.6)), 10)}px`,
        lineHeight: `${size}px`
      }"
      :title="production.name"
      v-if="withAvatar"
    >
      <span class="letter-text" v-if="!production.has_avatar">
        {{ avatar }}
      </span>
      <img
        :src="thumbnailPath"
        :alt="onlyAvatar ? production.name : ''"
        :style="{
          width: `${size}px`,
          height: `${size}px`
        }"
        v-else
      />
    </span>
    <span
      class="flexrow-item avatar-name"
      :style="{
        'margin-left': withAvatar ? 'var(--icon-gap)' : '0'
      }"
      v-if="!onlyAvatar"
    >
      {{ production.name }}
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import colors from '@/lib/colors.js'

const props = defineProps({
  onlyAvatar: {
    default: false,
    type: Boolean
  },
  production: {
    default: () => {},
    type: Object
  },
  size: {
    default: 40,
    type: Number
  },
  withAvatar: {
    default: true,
    type: Boolean
  }
})

const avatar = computed(() => {
  const firstLetter = props.production.name[0] || 'P'
  return firstLetter.toUpperCase()
})

const avatarColor = computed(() => {
  return colors.fromString(props.production.name)
})

const thumbnailPath = computed(() => {
  const lastUpdate = props.production.updated_at || props.production.created_at
  const timestamp = Date.parse(lastUpdate)
  return `/api/pictures/thumbnails/projects/${props.production.id}.png?t=${timestamp}`
})
</script>

<style lang="scss" scoped>
.flexrow-item {
  margin: 0;
}

// Rounded square like OpenProductions, to tell projects from people
.avatar,
.avatar img {
  border-radius: 25%;
}

.avatar {
  flex-shrink: 0;
  font-weight: 600;
}

.letter {
  align-items: center;
  display: flex;
  justify-content: center;
}

// Trimmed to its capital, the letter is centered on it, not on the line of
// the font. Without text-box, Firefox reads metrics that set it 0.05em high.
.letter-text {
  line-height: 1;
  text-box: trim-both cap alphabetic;

  @supports (-moz-appearance: none) and
    (not (text-box: trim-both cap alphabetic)) {
    position: relative;
    top: 0.05em;
  }
}

.avatar-name {
  color: $black;

  .dark & {
    color: $white;
  }
}
</style>
