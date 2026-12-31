<template>
  <transition name="main-fade" appear>
    <div class="main">
      <a class="skip-link" href="#main-content">{{
        $t('main.skip_to_content')
      }}</a>
      <topbar />
      <sidebar />
      <div v-if="isPreviewAccount" class="preview-banner" role="status">
        {{ $t('main.preview_account_banner') }}
      </div>
      <teleport :to="modalPage" :disabled="!modalPage">
        <onboarding-checklist />
      </teleport>
      <main id="main-content">
        <router-view />
      </main>
    </div>
  </transition>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted } from 'vue'
import { useStore } from 'vuex'

import { getOpenModalAncestor } from '@/composables/modal'

import Sidebar from '@/components/sides/Sidebar.vue'
import Topbar from '@/components/tops/Topbar.vue'
import OnboardingChecklist from '@/components/widgets/OnboardingChecklist.vue'

// Composables
// --------------------------------------------------------------------------

const store = useStore()
const isPreviewAccount = computed(
  () => !!store.getters.user?.preview_project_id
)
// A fixed page keeps the z-index of its modals to itself: the checklist goes
// into it while one is open, or it would cover their buttons.
const modalPage = computed(() => getOpenModalAncestor('.fixed-page'))
const socket = getCurrentInstance().appContext.config.globalProperties.$socket

// Lifecycle
// --------------------------------------------------------------------------

let playlistPlayerTimer = null

onMounted(() => {
  socket.connect()
  // Pages load the playlist player when a playlist opens, but a deploy
  // removes its chunks from under an open tab: fetch it once the first page
  // had time to show. Not offline: Chromium keeps a failed import failed
  // until the page reloads.
  playlistPlayerTimer = setTimeout(() => {
    if (navigator.onLine) {
      import('@/components/modals/ViewPlaylistModal.vue').catch(() => {})
    }
  }, 5000)
})

onBeforeUnmount(() => {
  clearTimeout(playlistPlayerTimer)
})
</script>

<style>
.main {
  height: 100%;
  display: flex;
  flex-direction: column;
}

/* Opacity alone: an animated transform makes .main, which has no height, the
   box of the fixed pages, and they collapse under the topbar until it ends. */
.main-fade-enter-active {
  transition: opacity var(--duration-slow) ease;
}

.main-fade-enter-from {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .main-fade-enter-active {
    transition: none;
  }
}

.preview-banner {
  position: fixed;
  bottom: 1em;
  left: 1em;
  z-index: 300;
  padding: var(--space-1) var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--background-selected);
  color: var(--text-strong);
  box-shadow: var(--shadow-md);
  pointer-events: none;
}

.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  z-index: 100;
  padding: var(--space-2) var(--space-4);
  background: var(--background);
  color: var(--text);
}

.skip-link:focus {
  top: 0;
}
</style>
