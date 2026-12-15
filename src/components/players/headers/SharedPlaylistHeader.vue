<template>
  <header class="shared-header flexrow">
    <a
      class="kitsu-logo-link"
      href="https://www.cg-wire.com/kitsu"
      target="_blank"
      rel="noopener noreferrer"
      :title="$t('share.kitsu_homepage')"
    >
      <img class="kitsu-logo" src="@/assets/kitsu.png" alt="Kitsu" />
    </a>
    <span class="project-name uppercase" v-if="projectName">
      {{ projectName }}
    </span>
    <span class="header-separator" v-if="projectName">|</span>
    <span class="playlist-name">{{ playlistName }}</span>
    <span class="header-separator" v-if="playlistName">|</span>

    <div class="flexrow flexrow-item entity-nav">
      <button-simple
        class="playlist-button flexrow-item"
        icon="back"
        :title="$t('playlists.actions.previous_shot')"
        @click="$emit('previous-entity')"
      />
      <button-simple
        class="playlist-button flexrow-item"
        icon="forward"
        :title="$t('playlists.actions.next_shot')"
        @click="$emit('next-entity')"
      />
      <span class="flexrow-item entity-counter">
        {{ entityCount > 0 ? playingEntityIndex + 1 : 0 }}
        /
        {{ entityCount }}
      </span>
    </div>

    <span
      class="flexrow-item current-entity-name"
      :title="currentEntityDisplayName"
      v-if="currentEntityDisplayName"
    >
      {{ currentEntityDisplayName }}
    </span>

    <div class="filler"></div>

    <!-- Zou builds the zip while it answers: a new tab shows the wait -->
    <a
      class="zip-download flexrow-item"
      :href="zipUrl"
      :title="$t('playlists.download_zip')"
      target="_blank"
      rel="noopener"
      v-if="zipUrl"
    >
      <download-icon class="icon" :size="16" :stroke-width="1.5" />
      <span class="zip-download-label">
        {{ $t('playlists.download_zip') }}
      </span>
    </a>

    <span
      class="flexrow-item guest-name"
      :title="guestDisplayName"
      v-if="guestDisplayName"
    >
      {{ guestDisplayName }}
    </span>
    <button
      class="logout-button flexrow-item"
      :title="$t('share.logout')"
      @click="$emit('logout')"
      v-if="guestId"
    >
      <log-out-icon class="icon" :size="16" />
    </button>
  </header>
</template>

<script setup>
import { DownloadIcon, LogOutIcon } from '@lucide/vue'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'

defineProps({
  currentEntityDisplayName: { type: String, default: '' },
  entityCount: { type: Number, default: 0 },
  guestDisplayName: { type: String, default: '' },
  guestId: { type: String, default: '' },
  playingEntityIndex: { type: Number, default: 0 },
  playlistName: { type: String, default: '' },
  projectName: { type: String, default: '' },
  zipUrl: { type: String, default: '' }
})

defineEmits(['logout', 'next-entity', 'previous-entity'])
</script>

<style lang="scss" scoped>
.shared-header {
  align-items: center;
  backdrop-filter: blur(14px);
  background: rgba(20, 20, 26, 0.7);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  color: rgba(244, 245, 250, 0.6);
  flex-shrink: 0;
  gap: var(--space-3);
  height: 52px;
  padding: 0 var(--space-5);

  .current-entity-name {
    color: #f4f5fa;
    font-size: var(--font-size-sm);
    font-weight: 500;
    max-width: 320px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .entity-counter {
    color: rgba(244, 245, 250, 0.6);
    font-size: var(--font-size-2xs);
    font-variant-numeric: tabular-nums;
    margin: 0 var(--space-1);
  }

  .entity-nav {
    align-items: center;
    background: #0e0e13;
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: var(--radius-md);
    flex-shrink: 0;
    gap: var(--space-1);
    padding: 0.15em var(--space-2);
  }

  .filler {
    flex: 1;
  }

  .guest-name {
    color: rgba(244, 245, 250, 0.6);
    font-size: var(--font-size-xs);
    margin-left: var(--space-2);
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kitsu-logo {
    height: 26px;
    width: auto;
  }

  .kitsu-logo-link {
    align-items: center;
    display: inline-flex;
    line-height: 0;
    transition: opacity var(--duration-fast) ease;

    &:hover {
      opacity: 0.75;
    }
  }

  .logout-button {
    align-items: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    color: rgba(244, 245, 250, 0.6);
    cursor: pointer;
    display: flex;
    margin-right: calc(var(--space-2) * -1);
    padding: var(--space-2) var(--space-2);
    transition: var(--duration-fast) ease;
    transition-property: background-color, border-color, color;

    &:hover {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(255, 255, 255, 0.12);
      color: #f4f5fa;
    }
  }

  .playlist-button {
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    color: rgba(244, 245, 250, 0.6);
    margin: 0 0.1em;
    padding: var(--space-1) var(--space-2);
    transition: var(--duration-fast) ease;
    transition-property: background-color, border-color, color;

    &:hover {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(255, 255, 255, 0.12);
      color: #f4f5fa;
    }
  }

  .playlist-name {
    color: #f4f5fa;
    font-size: var(--font-size-sm);
    font-weight: 600;
    margin: 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .project-name {
    color: rgba(244, 245, 250, 0.6);
    font-size: var(--font-size-2xs);
    letter-spacing: 0.08em;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .zip-download {
    align-items: center;
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    color: rgba(244, 245, 250, 0.6);
    display: flex;
    flex-shrink: 0;
    font-size: var(--font-size-xs);
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    transition: var(--duration-fast) ease;
    transition-property: background-color, border-color, color;

    &:hover {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(255, 255, 255, 0.12);
      color: #f4f5fa;
    }
  }
}

@media screen and (max-width: 768px) {
  .shared-header {
    .current-entity-name,
    .entity-nav,
    .guest-name,
    .header-separator,
    .project-name,
    .zip-download-label {
      display: none;
    }

    .playlist-name {
      flex: 1;
    }
  }
}

@media screen and (max-height: 500px) and (orientation: landscape) {
  .shared-header {
    display: none;
  }
}
</style>
