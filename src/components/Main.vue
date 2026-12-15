<template>
  <XyzTransition appear xyz="fade">
    <div class="main" :class="{ 'with-onboarding': isOnboardingShown }">
      <a class="skip-link" href="#main-content">{{
        $t('main.skip_to_content')
      }}</a>
      <topbar />
      <sidebar />
      <div v-if="isPreviewAccount" class="preview-banner" role="status">
        {{ $t('main.preview_account_banner') }}
      </div>
      <onboarding-checklist />
      <main id="main-content">
        <router-view />
      </main>
    </div>
  </XyzTransition>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted } from 'vue'
import { useStore } from 'vuex'

import { useOnboarding } from '@/composables/onboarding'

import Sidebar from '@/components/sides/Sidebar.vue'
import Topbar from '@/components/tops/Topbar.vue'
import OnboardingChecklist from '@/components/widgets/OnboardingChecklist.vue'

// Composables
// --------------------------------------------------------------------------

const store = useStore()
const isPreviewAccount = computed(
  () => !!store.getters.user?.preview_project_id
)
const socket = getCurrentInstance().appContext.config.globalProperties.$socket

const { isAlertVisible: isOnboardingShown } = useOnboarding(store)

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

/*
 * The onboarding checklist runs in the flow under the fixed topbar, and the
 * page fills what is left of the window below it: <main> takes the place of
 * the window for the fixed pages. Each page keeps its own room for the
 * topbar at its top, under the checklist. Not on a phone, where the
 * checklist does not show.
 */
@media screen and (min-width: 769px) and (min-height: 501px),
  screen and (min-width: 769px) and (orientation: portrait) {
  .main.with-onboarding {
    height: 100vh;
  }

  .main.with-onboarding > .onboarding-checklist {
    margin: 60px 0 -60px;
    position: relative;
    /* over the room of the topbar in the page, under the side drawers */
    z-index: 199;
  }

  .main.with-onboarding > main {
    flex: 1;
    min-height: 0;
    position: relative;
  }

  /* as weak as the base rules, under the overrides of the pages */
  .with-onboarding .page {
    height: 100%;
  }

  .with-onboarding .fixed-page {
    position: absolute;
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
