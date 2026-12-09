<template>
  <div
    class="open-productions page"
    :class="{ 'is-client': isCurrentUserClient }"
  >
    <div class="access-error" v-if="accessError">
      <p role="alert">
        {{ $t(ACCESS_ERROR_TEXTS[accessError.reason]) }}
        <router-link
          :to="accessError.path"
          v-if="accessError.reason === 'failed'"
        >
          {{ $t('main.reload') }}
        </router-link>
      </p>
      <span
        class="close-access-error"
        role="button"
        tabindex="0"
        :aria-label="$t('main.close')"
        @click="hideAccessError"
        @keydown.enter.prevent="hideAccessError"
        @keydown.space.prevent="hideAccessError"
      >
        <x-icon :size="14" />
      </span>
    </div>
    <div
      class="social-contributions"
      v-if="isContributions && !isCurrentUserClient"
    >
      <div class="flexrow">
        <div class="flexrow-item left-column">
          <h1 class="subtitle">
            {{ $t('intro.title') }}
          </h1>
          <img
            class="kitsu-with-body"
            src="../../assets/illustrations/kitsu-band.png"
            alt=""
          />
        </div>
        <div class="filler">
          <span
            class="close-contributions"
            :title="$t('main.close')"
            role="button"
            tabindex="0"
            @click="hideContributions"
            @keydown.enter.prevent="hideContributions"
            @keydown.space.prevent="hideContributions"
          >
            <x-icon :size="14" />
          </span>
          <p>
            {{ $t('intro.main') }}
          </p>
          <div class="cta-list">
            <a
              class="cta cta-github"
              href="https://github.com/cgwire/kitsu"
              target="_blank"
              rel="noopener noreferrer"
            >
              <star-icon :size="18" />
              {{ $t('intro.star_github') }}
            </a>
            <a
              class="cta cta-discord"
              href="https://discord.gg/kitsu-community"
              target="_blank"
              rel="noopener noreferrer"
            >
              <message-circle-icon :size="18" />
              {{ $t('intro.join_discord') }}
            </a>
            <a
              class="cta cta-partner"
              href="https://cg-wire.com/partners"
              target="_blank"
              rel="noopener noreferrer"
            >
              <handshake-icon :size="18" />
              {{ $t('intro.join_partner') }}
            </a>
          </div>
        </div>
      </div>
    </div>
    <div
      class="flexrow open-productions-header"
      v-if="openProductions.length > 0 && !isCurrentUserClient"
    >
      <img class="logo" src="../../assets/kitsu.png" width="23" alt="" />
      <h1 class="title filler">
        {{ $t('productions.home.title') }}
      </h1>
      <button
        class="button"
        data-tour="new-production"
        @click="newProductionPage"
        v-if="isCurrentUserAdmin"
      >
        {{ $t('productions.home.create_new') }}
      </button>
    </div>
    <div class="client-welcome" v-if="isWelcome">
      <span
        class="close-welcome"
        :title="$t('main.close')"
        role="button"
        tabindex="0"
        @click="hideWelcome"
        @keydown.enter.prevent="hideWelcome"
        @keydown.space.prevent="hideWelcome"
      >
        <x-icon :size="14" />
      </span>
      <h2 class="welcome-title">
        {{
          $t('productions.home.welcome_title', { studio: organisation.name })
        }}
      </h2>
      <p>
        {{ $t('productions.home.welcome_text', { studio: organisation.name }) }}
      </p>
    </div>
    <div
      class="open-productions-box"
      :class="{ 'is-client': isCurrentUserClient }"
      v-if="openProductions.length > 0"
    >
      <!-- A client follows a production rather than browsing a list: each
           one is laid out with its progress and latest playlists. -->
      <template v-if="isCurrentUserClient">
        <production-overview
          :key="production.id"
          :production="production"
          :entities="overviews[production.id]?.entities"
          :episodes="overviews[production.id]?.episodes"
          :playlists="overviews[production.id]?.playlists"
          :is-loading="!overviews[production.id]"
          v-for="production in openProductions"
        />
      </template>
      <div
        class="flexrow search-area"
        v-if="openProductions.length > 6 && !isCurrentUserClient"
      >
        <search-field
          ref="searchField"
          class="search-field ml1"
          @change="onSearchChange"
          v-focus
        />
      </div>

      <div
        :class="{
          'open-productions-list': true,
          'is-grid': openProductions?.length > 4
        }"
        v-if="!isCurrentUserClient"
      >
        <div
          class="open-production has-text-centered"
          v-if="!filteredProductions?.length"
        >
          {{ $t('main.search.no_result') }}
        </div>
        <div
          class="open-production has-text-centered"
          :key="production.id"
          v-for="production in filteredProductions"
        >
          <router-link :to="getPath(production)">
            <div
              class="avatar has-text-centered"
              :style="{
                background: getAvatarColor(production)
              }"
            >
              <template v-if="!production.has_avatar">
                {{ generateAvatar(production) }}
              </template>
              <img :src="getThumbnailPath(production)" alt="" v-else />
            </div>
            <div class="production-name">
              {{ production.name }}
            </div>
          </router-link>
        </div>
      </div>
    </div>

    <div class="has-text-centered welcome" v-else>
      <p class="kitsu-logo info">
        <img src="../../assets/illustrations/empty_list.png" alt="" />
      </p>
      <div v-if="isCurrentUserAdmin">
        <p class="has-text-centered info">
          {{ $t('productions.home.empty') }}
        </p>
        <p class="has-text-centered mt1">
          <button
            class="button big-button"
            data-tour="new-production"
            @click="newProductionPage"
          >
            {{ $t('productions.home.create_new') }}
          </button>
        </p>
      </div>
      <div v-else-if="isCurrentUserClient">
        <p class="has-text-centered">
          {{ $t('productions.home.no_prod_for_client') }}
        </p>
      </div>
      <div v-else-if="!isCurrentUserManager">
        <p class="has-text-centered">
          {{ $t('productions.home.no_task') }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { HandshakeIcon, MessageCircleIcon, StarIcon, XIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useOpenProductionsTour } from '@/composables/tours/productions'
import colors from '@/lib/colors'
import { buildNameIndex } from '@/lib/indexing'
import preferences from '@/lib/preferences'

import ProductionOverview from '@/components/widgets/ProductionOverview.vue'
import SearchField from '@/components/widgets/SearchField.vue'

// Constants
// --------------------------------------------------------------------------

const ACCESS_ERROR_TEXTS = {
  failed: 'productions.home.access_failed',
  forbidden: 'productions.home.access_forbidden',
  missing: 'productions.home.access_missing'
}

// Composables
// --------------------------------------------------------------------------

const { t } = useI18n()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------

const searchFieldRef = useTemplateRef('searchField')

// Why a production page sent the user here, and that page: told until the
// page is left.
const accessError = ref(store.getters.productionAccessError)
const filteredProductions = ref([])
const isContributionsHidden = ref(
  preferences.getPreference('open-productions:contributions') === 'false'
)
const isWelcome = ref(false)
// The client overviews, by production id.
const overviews = ref({})

// The index is only read on search, it does not need to be reactive.
let productionIndex = {}

// Computed
// --------------------------------------------------------------------------

const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const organisation = computed(() => store.getters.organisation)
const lastProductionScreen = computed(() => store.getters.lastProductionScreen)
const mainConfig = computed(() => store.getters.mainConfig)
const openProductions = computed(() => store.getters.openProductions)

const isContributions = computed(
  () => mainConfig.value.is_self_hosted && !isContributionsHidden.value
)

// Functions
// --------------------------------------------------------------------------

const generateAvatar = production => (production.name?.[0] || 'P').toUpperCase()

const getAvatarColor = production => colors.fromString(production.name)

const getThumbnailPath = production => {
  const lastUpdate = production.updated_at || production.created_at
  const timestamp = Date.parse(lastUpdate)
  return `/api/pictures/thumbnails/projects/${production.id}.png?t=${timestamp}`
}

const getPath = production => {
  const routeName = isCurrentUserClient.value
    ? 'playlists'
    : production.homepage || lastProductionScreen.value
  const route = {
    name: routeName,
    params: {
      production_id: production.id
    },
    query: {}
  }
  if (production.production_type === 'tvshow') {
    if (routeName !== 'episodes') {
      route.name = `episode-${routeName}`
    }
    if (
      !['edits', 'episodes'].includes(routeName) &&
      production.first_episode_id
    ) {
      route.params.episode_id = production.first_episode_id
    } else {
      route.params.episode_id = 'all'
    }
  } else if (production.production_type === 'shots' && routeName === 'assets') {
    route.name = 'shots'
  } else if (
    production.production_type === 'assets' &&
    ['shots', 'sequences'].includes(routeName)
  ) {
    route.name = 'assets'
  }
  const isEntityPage = [
    'assets',
    'shots',
    'edits',
    'sequences',
    'episodes'
  ].includes(routeName)
  if (isEntityPage) {
    route.query.search = ''
  }
  return route
}

const newProductionPage = () => {
  router.push({ name: 'new-production' })
}

const onSearchChange = search => {
  filteredProductions.value = search
    ? productionIndex[search]
    : openProductions.value
}

// Only the productions new to the list are loaded: the list changes on
// every production event. A failed load shows an empty overview rather
// than a spinner for good.
const loadOverviews = () => {
  const loaded = overviews.value
  overviews.value = {}
  openProductions.value.forEach(production => {
    if (loaded[production.id]) {
      overviews.value[production.id] = loaded[production.id]
    } else {
      store
        .dispatch('loadProductionOverview', production)
        .catch(err => {
          console.error(err)
          return { entities: [], episodes: [], playlists: [] }
        })
        .then(overview => {
          overviews.value[production.id] = overview
        })
    }
  })
}

const hideContributions = () => {
  isContributionsHidden.value = true
  preferences.setPreference('open-productions:contributions', false)
}

const hideWelcome = () => {
  isWelcome.value = false
  preferences.setPreference('open-productions:client-welcome', false)
}

const hideAccessError = () => {
  accessError.value = null
}

// Watchers
// --------------------------------------------------------------------------

watch(
  openProductions,
  () => {
    productionIndex = buildNameIndex(openProductions.value)
    onSearchChange(searchFieldRef.value?.getValue() || '')
    if (isCurrentUserClient.value) loadOverviews()
  },
  { immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  isWelcome.value =
    isCurrentUserClient.value &&
    preferences.getPreference('open-productions:client-welcome') !== 'false'
  if (accessError.value) store.dispatch('setProductionAccessError', null)
})

// Head
// --------------------------------------------------------------------------

useHead({ title: computed(() => `${t('productions.home.title')} - Kitsu`) })
useOpenProductionsTour({ isAdmin: isCurrentUserAdmin })
</script>

<style lang="scss" scoped>
.dark {
  .open-productions {
    background: $dark-grey-light;
  }

  .open-productions-box:not(.is-client) {
    background: $dark-grey-lighter;
    box-shadow: 0 0 4px 2px #333;
  }

  .open-productions-list {
    .open-production:hover .avatar {
      box-shadow: 0 0 4px 2px #444;
    }
  }

  .big-button {
    background: $dark-grey-2;
    box-shadow: 0 0 4px 0 #393;
  }
}

h1.title {
  margin-bottom: 0;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: $grey;
  font-size: 1.9em;
}

.is-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));

  .open-production {
    margin: 2em auto 0 auto;
  }
}

.open-productions .open-productions-list {
  max-width: 1000px;
  margin: auto;
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  text-align: center;

  .avatar {
    width: 100px;
    height: 100px;
    margin: auto;
    font-size: 64px;
    font-weight: bold;
    border-radius: 25px;
  }

  .avatar img {
    width: 100%;
    height: 100%;
    border-radius: 25px;
  }

  .open-production {
    overflow-wrap: break-word;
    padding: 10px;
    cursor: pointer;
    padding: 1em;
    flex: 1;
  }

  .open-production:hover {
    transition: all 0.4s ease-in-out;
    transform: scale(1.1);
  }

  .open-production:hover .avatar {
    transition: all 0.4s ease-in-out;
    box-shadow: 0 0 4px 2px var(--box-shadow);
  }

  .open-production:hover .production-name {
    transition: all 0.4s ease-in-out;
    transform: scale(1.15);
    text-shadow: 0 0 3px var(--box-shadow);
  }
}

.production-name {
  font-size: 1.4em;
  text-transform: uppercase;
  color: $grey;
  margin: 0.5em auto;
  width: 200px;
}

.welcome {
  max-width: 1000px;
  margin: auto;

  h1 {
    margin-top: 1em;
  }
}

.kitsu-logo {
  margin-top: 4em;
}

a.secondary {
  color: #bbb;
}

a.secondary:hover {
  text-decoration: underline;
}

.new-production-link {
  margin-top: 4em;

  a {
    color: #bbb;
  }
}

.open-productions {
  background: #fafafa;
}

.open-productions-box {
  background: white;
  box-shadow: 0 0 3px 3px #eee;
  border-radius: 3em;
  max-width: 800px;
  margin-left: auto;
  margin-right: auto;
  padding: 3em 3em 4em 3em;

  // A client gets one panel per production instead of the shared box.
  &.is-client {
    background: none;
    box-shadow: none;
    margin-top: 1.5em;
    max-width: 1100px;
    padding: 0;
  }
}

.access-error {
  background: rgba($orange-carrot, 0.08);
  border: 1px solid $orange-carrot;
  border-radius: 10px;
  // The light --text grey falls below 4.5:1 on the tint.
  color: var(--text-strong);
  margin: 1.5em auto 0;
  max-width: 800px;
  padding: 1em 3.5em 1em 1.5em;
  position: relative;

  p {
    margin: 0;
  }

  a {
    color: var(--text-strong);
    text-decoration: underline;
  }
}

// As wide as the production overviews of a client.
.is-client .access-error {
  max-width: 1100px;
}

.close-access-error,
.close-contributions,
.close-welcome {
  align-items: center;
  border-radius: 50%;
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  height: 28px;
  justify-content: center;
  position: absolute;
  right: 15px;
  top: 15px;
  transition: all 0.2s ease-in-out;
  width: 28px;

  &:hover {
    background: var(--background-alt);
    color: var(--text);
  }
}

.client-welcome {
  background: var(--background);
  border: 3px solid var(--selected);
  border-radius: 1em;
  box-shadow: 0 0 3px 3px var(--box-shadow-alt);
  color: var(--text);
  margin: 1.5em auto 0;
  max-width: 1100px;
  padding: 1.5em 3.5em 1.5em 2em;
  position: relative;

  // The global h2 is an uppercase, underlined section title.
  .welcome-title {
    border-bottom: 0;
    color: var(--text-strong);
    font-size: 1.3em;
    font-weight: 600;
    margin: 0 0 0.4em;
    text-transform: none;
  }

  p {
    margin: 0;
  }
}

.open-productions-header {
  gap: 0 1em;
  margin-top: 4em;
  margin-bottom: 1em;
  max-width: 800px;
  margin-left: auto;
  margin-right: auto;

  .logo {
    margin: 0 3px;
  }
}

.open-productions.page {
  height: auto;
  min-height: 100vh;
  padding-bottom: 3em;
}

.social-contributions {
  background: var(--background);
  border: 3px solid var(--selected);
  box-shadow: 0 0 3px 3px var(--box-shadow-alt);
  color: var(--text);
  border-radius: 1em;
  font-size: 1.1rem;
  max-width: 800px;
  margin-bottom: 0;
  margin-top: 2em;
  margin-left: auto;
  margin-right: auto;
  padding: 2em;
  position: relative;

  a {
    color: $green;
  }

  .left-column {
    align-items: center;
    display: flex;
    flex-direction: column;
    gap: 1em;
    margin-right: 2em;

    .subtitle {
      margin-bottom: 0;
      text-align: center;
    }
  }

  .filler {
    padding: 1em 2em;
  }

  .cta-list {
    display: flex;
    flex-direction: column;
    gap: 0.8em;
    margin-top: 1.5em;
    max-width: 400px;
  }

  .cta {
    align-items: center;
    background: var(--background-alt-2);
    border: 1px solid var(--border);
    border-radius: 10px;
    color: var(--text);
    display: flex;
    font-weight: 500;
    gap: 0.8em;
    padding: 0.8em 1.2em;
    transition: all 0.2s ease-in-out;

    svg {
      color: var(--accent);
    }

    &:hover {
      border-color: var(--accent);
      transform: translateX(4px);
    }
  }

  .cta-github {
    --accent: #{$yellow};
  }

  .cta-discord {
    --accent: #{$blue};
  }

  .cta-partner {
    --accent: #{$green};
  }

  .kitsu-with-body {
    width: 320px;
  }
}

.big-button {
  background: $white;
  border: 1px solid $green;
  box-shadow: 0 0 4px 0 #9c9;
  color: $green;
  margin-top: 1em;
  transition: all 0.2s ease-in-out;

  &:hover {
    transform: scale(1.1);
    width: auto;
  }

  &:active {
    box-shadow: none;
  }
}

.search-area {
  justify-content: center;
}

.info {
  img {
    width: 800px;
  }
}

// a tablet has less height to give to the margins above the productions
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .social-contributions {
    margin-top: 1em;
  }

  .open-productions-header {
    margin-top: 2em;
  }
}

@media screen and (max-width: 768px) {
  .production-name {
    font-size: 1.1em;
  }

  .page {
    padding-top: 3em;
  }

  // Clear the topbar: the client home has no title to push its content down.
  .page.is-client {
    padding-top: 4.5em;
  }

  .open-productions-header {
    margin-bottom: 2em;

    .logo,
    .title {
      display: none;
    }
  }

  .open-productions-box {
    padding: 1em 0;
  }

  .open-productions-box.is-client {
    margin: 1em 0.5em 0;
  }

  .client-welcome {
    margin: 1em 0.5em 0;
    padding: 1.2em 2.5em 1.2em 1.2em;
  }

  // The right padding clears the close control, the top margin the topbar:
  // only the client home pads the page enough for it.
  .access-error {
    margin: 2em 0.5em 0;
    padding: 1em 3.5em 1em 1em;
  }

  .is-client .access-error {
    margin-top: 1em;
  }

  .open-productions-header,
  .social-contributions .flexrow {
    flex-direction: column;
  }
}
</style>
