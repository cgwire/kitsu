<template>
  <div
    class="open-productions page"
    :class="{ 'is-client': isCurrentUserClient }"
  >
    <h1 class="visuallyhidden" v-if="!isCurrentUserClient">
      {{ $t('productions.home.title') }}
    </h1>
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
        class="page-panel last-production"
        :style="{
          '--production-color': lastProduction.has_avatar
            ? null
            : getAvatarColor(lastProduction)
        }"
        v-if="lastProduction"
      >
        <router-link
          class="cover"
          :style="{ background: getAvatarColor(lastProduction) }"
          :title="$t('productions.creation.open_production')"
          :to="lastProductionPath"
        >
          <img
            :src="getThumbnailPath(lastProduction)"
            alt=""
            v-if="lastProduction.has_avatar"
          />
          <span v-else>{{ generateAvatar(lastProduction) }}</span>
        </router-link>
        <div class="last-production-body">
          <h2 class="last-production-name">
            <router-link :to="lastProductionPath">
              {{ lastProduction.name }}
            </router-link>
          </h2>
          <dl class="facts">
            <div :key="field" v-for="[field, value] in lastProductionFacts">
              <dt>{{ $t(`productions.fields.${field}`) }}</dt>
              <dd>{{ value }}</dd>
            </div>
          </dl>
          <div class="shortcuts">
            <router-link
              class="shortcut"
              :key="section.title"
              :to="section.path"
              v-for="section in lastProductionSections"
            >
              {{ $t(section.title) }}
            </router-link>
          </div>
        </div>
        <button
          class="favorite"
          type="button"
          :aria-pressed="isFavorite(lastProduction)"
          :title="$t('productions.home.favorite')"
          @click="toggleFavorite(lastProduction)"
        >
          <star-icon :size="16" />
        </button>
      </div>

      <!-- The favorites have a panel of their own, above the search. -->
      <template :key="panel.name" v-for="panel in productionPanels">
        <div
          class="flexrow page-panel toolbar"
          v-if="panel.name === 'others' && (isSearchable || isCurrentUserAdmin)"
        >
          <search-field
            ref="searchField"
            class="search"
            :placeholder="
              $t('main.search_example', { example: 'Big Buck Bunny' })
            "
            @change="onSearchChange"
            v-focus
            v-if="isSearchable"
          />
          <button-simple
            class="create-button"
            data-tour="new-production"
            icon="plus"
            is-medium
            is-responsive
            :text="$t('productions.home.create_new')"
            @click="newProductionPage"
            v-if="isCurrentUserAdmin"
          />
        </div>
        <div
          class="page-panel open-productions-list"
          :class="`is-${panel.name}`"
          v-if="panel.productions.length || panel.isNoResult"
        >
          <empty-section
            class="no-result"
            :hint="$t('main.no_results_hint')"
            :icon="SearchXIcon"
            :text="$t('main.no_results')"
            v-if="panel.isNoResult"
          />
          <div
            class="open-production"
            :key="production.id"
            v-for="production in panel.productions"
          >
            <router-link :to="getPath(production)">
              <div
                class="cover"
                :style="{ background: getAvatarColor(production) }"
              >
                <img
                  :src="getThumbnailPath(production)"
                  alt=""
                  v-if="production.has_avatar"
                />
                <span v-else>{{ generateAvatar(production) }}</span>
              </div>
              <div class="production-names">
                <div class="production-name">
                  {{ production.name }}
                </div>
                <div class="production-type" v-if="production.production_type">
                  {{ $t(`productions.type.${production.production_type}`) }}
                </div>
              </div>
            </router-link>
            <button
              class="favorite"
              type="button"
              :aria-pressed="isFavorite(production)"
              :title="$t('productions.home.favorite')"
              @click="toggleFavorite(production)"
            >
              <star-icon :size="16" />
            </button>
          </div>
        </div>
      </template>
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
import {
  HandshakeIcon,
  MessageCircleIcon,
  SearchXIcon,
  StarIcon,
  XIcon
} from '@lucide/vue'
import { useHead } from '@unhead/vue'
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useFormat } from '@/composables/format'
import { useOpenProductionsTour } from '@/composables/tours/productions'
import colors from '@/lib/colors'
import { buildNameIndex } from '@/lib/indexing'
import { getProductionPath } from '@/lib/path'
import preferences from '@/lib/preferences'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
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

const { formatDisplayDate } = useFormat()
const { t } = useI18n()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------

const searchFieldRef = useTemplateRef('searchField')

// Why a production page sent the user here, and that page: told until the
// page is left.
const accessError = ref(store.getters.productionAccessError)
// Kept in the browser until the API holds them.
const storedFavoriteIds = preferences.getObjectPreference(
  'open-productions:favorites'
)
const favoriteIds = ref(
  Array.isArray(storedFavoriteIds) ? storedFavoriteIds : []
)
const filteredProductions = ref([])
const isSearching = ref(false)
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
const isCurrentUserVendor = computed(() => store.getters.isCurrentUserVendor)
const organisation = computed(() => store.getters.organisation)
const lastProductionRoute = computed(() => store.getters.lastProductionRoute)
const lastProductionScreen = computed(() => store.getters.lastProductionScreen)
const mainConfig = computed(() => store.getters.mainConfig)
const openProductions = computed(() => store.getters.openProductions)

const isSearchable = computed(() => openProductions.value.length > 6)

const isContributions = computed(
  () => mainConfig.value.is_self_hosted && !isContributionsHidden.value
)

// The production opened last, or the only one there is. The store cannot
// tell: it takes the first production for the current one when the app
// starts.
const lastProduction = computed(() => {
  if (isCurrentUserClient.value) return null
  if (openProductions.value.length === 1) return openProductions.value[0]
  const lastId = preferences.getPreference('open-productions:last-viewed')
  return openProductions.value.find(production => production.id === lastId)
})

const lastProductionFacts = computed(() => {
  const production = lastProduction.value
  return [
    [
      'type',
      production.production_type &&
        t(`productions.type.${production.production_type}`)
    ],
    [
      'style',
      production.production_style &&
        t(`productions.style.${production.production_style}`)
    ],
    ['fps', production.fps],
    ['resolution', production.resolution],
    ['end_date', formatDisplayDate(production.end_date)]
  ].filter(([, value]) => value)
})

// The page left last, when it is one of this production.
const lastProductionPath = computed(() =>
  lastProductionRoute.value.params?.production_id === lastProduction.value.id
    ? lastProductionRoute.value
    : getPath(lastProduction.value)
)

const lastProductionSections = computed(() => {
  const production = lastProduction.value
  return [
    production.production_type !== 'shots' && ['assets', 'assets.title'],
    production.production_type !== 'assets' && ['shots', 'shots.title'],
    // A vendor has the entity pages only.
    ...(isCurrentUserVendor.value
      ? []
      : [
          ['playlists', 'playlists.title'],
          ['schedule', 'schedule.title'],
          ['newsFeed', 'news.title']
        ])
  ]
    .filter(Boolean)
    .map(([section, title]) => ({
      title,
      path: getProductionPath(production, section, production.first_episode_id)
    }))
})

// The favorites, then the other productions. The one put first is in
// neither.
const productionPanels = computed(() => {
  if (isCurrentUserClient.value) return []
  const productions = (filteredProductions.value || []).filter(
    production => production.id !== lastProduction.value?.id
  )
  return [
    { name: 'favorites', productions: productions.filter(isFavorite) },
    {
      name: 'others',
      productions: productions.filter(production => !isFavorite(production)),
      isNoResult: isSearching.value && !productions.length
    }
  ]
})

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

const isFavorite = production => favoriteIds.value.includes(production.id)

const newProductionPage = () => {
  router.push({ name: 'new-production' })
}

const onSearchChange = search => {
  isSearching.value = Boolean(search)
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

const toggleFavorite = production => {
  favoriteIds.value = isFavorite(production)
    ? favoriteIds.value.filter(id => id !== production.id)
    : [...favoriteIds.value, production.id]
  preferences.setObjectPreference(
    'open-productions:favorites',
    favoriteIds.value
  )
}

// Watchers
// --------------------------------------------------------------------------

watch(
  openProductions,
  () => {
    productionIndex = buildNameIndex(openProductions.value)
    // A ref inside a v-for is a list.
    onSearchChange(searchFieldRef.value?.[0]?.getValue() || '')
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
  .big-button {
    background: $dark-grey-2;
    box-shadow: 0 0 4px 0 #393;
  }

  .production-names {
    background: rgba($dark-grey-2, 0.7);
  }
}

.open-productions-list {
  display: grid;
  gap: 24px;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
}

// The picture of a production, or its color and its initial.
.cover {
  align-items: center;
  border-radius: 8px;
  color: $white;
  display: flex;
  flex: none;
  font-weight: 600;
  justify-content: center;
  overflow: hidden;

  img {
    height: 100%;
    object-fit: cover;
    width: 100%;
  }
}

// A production is its picture, a square: its name is written over it.
.open-production {
  border-radius: 12px;
  // keeps the column to its share of the row, whatever the name
  min-width: 0;
  position: relative;
  transition:
    box-shadow 0.15s ease-out,
    transform 0.15s ease-out;

  &:hover {
    box-shadow: 0 8px 20px -8px rgba(0, 0, 0, 0.3);
    transform: translateY(-3px);
  }

  a {
    // shows at the bottom corners, which the picture leaves
    background: var(--background);
    border-radius: 12px;
    display: block;
    overflow: hidden;
    // a square, whatever the width of the column: Safari 14 has no
    // aspect-ratio
    padding-top: 100%;
    position: relative;
  }

  .cover {
    // Cut deeper than the link: a sharp line of the picture shows around
    // the blur of the band when both round the same corner.
    border-radius: 0 0 20px 20px;
    font-size: 64px;
    height: 100%;
    left: 0;
    position: absolute;
    top: 0;
    width: 100%;

    // The initial is centered in what the band of the name leaves.
    span {
      opacity: 0.4;
      transform: translateY(-26px);
    }
  }

  .favorite {
    background: rgba(0, 0, 0, 0.28);
    position: absolute;
    right: 8px;
    top: 8px;

    &:hover {
      background: rgba(0, 0, 0, 0.5);
    }
  }

  // The star of a production that is no favorite waits for the pointer.
  .favorite[aria-pressed='false'] {
    color: $white;
    opacity: 0;
  }

  &:hover .favorite,
  .favorite:focus {
    opacity: 1;
  }
}

// A frosted band keeps the name readable on any picture. It is --background
// seen through: Safari 14 has no color-mix, and Firefox 79 no
// backdrop-filter, where the band is opaque enough without it.
.production-names {
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  background: rgba($white, 0.7);
  bottom: 0;
  left: 0;
  overflow-wrap: break-word;
  padding: 8px 12px;
  position: absolute;
  right: 0;
}

.production-name {
  color: var(--text-strong);
  font-size: var(--font-size-md);
  font-weight: 600;
  line-height: 20px;
}

.production-type {
  color: var(--text);
  font-size: var(--font-size-xs);
  line-height: 16px;
}

.favorite {
  align-items: center;
  background: none;
  border: 0;
  border-radius: 8px;
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  flex: none;
  height: 32px;
  justify-content: center;
  padding: 0;
  transition: opacity 0.15s ease-out;
  width: 32px;

  &:hover {
    background: var(--background-hover);
    color: var(--text-strong);
  }

  &[aria-pressed='true'] {
    color: $yellow;

    svg {
      fill: currentColor;
    }
  }
}

// No pointer to wait for on a touch screen.
@media (hover: none) {
  .open-production .favorite[aria-pressed='false'] {
    opacity: 1;
  }
}

// The production opened last takes the width of the page.
.page-panel.last-production {
  align-items: center;
  // No line in the dark theme, where --border is the color of the panel: a
  // lighter one would stand out between the panel and its shadow.
  border: 1px solid var(--border);
  border-radius: 20px;
  box-shadow: 0 4px 12px -8px rgba(0, 0, 0, 0.2);
  display: flex;
  margin: 20px 0 10px;
  padding: 24px;
  position: relative;

  .cover {
    border-radius: 20px;
    // the color of the production under its initial, not under a picture
    box-shadow: 0 6px 12px -8px var(--production-color, rgba(0, 0, 0, 0.4));
    font-size: 64px;
    height: 176px;
    margin-right: 28px;
    width: 176px;
  }

  .favorite {
    position: absolute;
    right: 16px;
    top: 16px;
  }
}

.last-production-body {
  flex: 1;
  min-width: 0;
}

// The global h2 is an uppercase, underlined section title.
.last-production-name {
  border-bottom: 0;
  color: var(--text-strong);
  font-size: var(--font-size-2xl);
  font-weight: 600;
  line-height: 1.15;
  margin: 0 0 12px;
  overflow-wrap: break-word;
  // clears the star
  padding-right: 32px;
  text-transform: none;

  a {
    color: inherit;

    &:hover {
      text-decoration: underline;
    }
  }
}

.facts {
  display: flex;
  flex-wrap: wrap;
  margin: 0 0 8px;

  div {
    margin: 0 28px 10px 0;
  }

  dt {
    color: var(--text);
    font-size: var(--font-size-xs);
  }

  dd {
    color: var(--text-strong);
    font-size: var(--font-size-lg);
    font-weight: 600;
    margin: 0;
  }
}

.shortcuts {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: -8px;

  .shortcut {
    align-items: center;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 10px;
    color: var(--text-strong);
    display: flex;
    height: 36px;
    margin: 0 8px 8px 0;
    padding: 0 12px;
    transition: transform 0.15s ease-out;

    &:hover {
      transform: translateY(-2px);
    }
  }
}

.no-result {
  grid-column: 1 / -1;
}

@media (prefers-reduced-motion: reduce) {
  .open-production,
  .favorite,
  .shortcut {
    transition: none;

    &:hover {
      transform: none;
    }
  }
}

.welcome {
  max-width: 1000px;
  margin: auto;
}

.kitsu-logo {
  margin-top: 4em;
}

// The panels of the panel layout, on a page that scrolls: the layout keeps
// its own to the height of the window.
.page-panel {
  background: var(--background-panel);
  border-radius: 12px;
  padding: 14px;
}

// The productions are what the page is for: their panel takes more room.
.page-panel.open-productions-list {
  border-radius: 20px;
  padding: 24px;

  &.is-favorites {
    margin-bottom: 10px;
  }
}

.open-productions-box {
  margin: 0 auto;
  max-width: 1000px;

  // A client gets one panel per production instead of the cards.
  &.is-client {
    margin-top: 1.5em;
    max-width: 1100px;
  }
}

.access-error {
  background: rgba($orange-carrot, 0.08);
  border: 1px solid $orange-carrot;
  border-radius: 10px;
  // The light --text grey falls below 4.5:1 on the tint.
  color: var(--text-strong);
  margin: 0 auto 10px;
  max-width: 1000px;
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
    font-size: var(--font-size-xl);
    font-weight: 600;
    margin: 0 0 0.4em;
    text-transform: none;
  }

  p {
    margin: 0;
  }
}

.toolbar {
  margin-bottom: 10px;

  // the corners and the height of the button next to it
  .search {
    background: var(--background-input);
    border-radius: 10px;
    height: 40px;
    max-width: 320px;
  }

  .create-button {
    margin-left: auto;
  }
}

.open-productions.page {
  height: auto;
  min-height: 100vh;
  padding-bottom: 3em;
}

.social-contributions {
  background: var(--background-panel);
  color: var(--text);
  border-radius: 12px;
  font-size: var(--font-size-lg);
  max-width: 1000px;
  margin: 0 auto 10px;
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

.info {
  img {
    width: 800px;
  }
}

@media screen and (max-width: 768px) {
  .page-panel {
    padding: 0.5em;
  }

  .page-panel.open-productions-list {
    padding: 12px;
  }

  .open-productions-list {
    gap: 0.5em;
  }

  .page-panel.last-production {
    align-items: flex-start;
    padding: 12px;

    .cover {
      border-radius: 12px;
      font-size: var(--font-size-2xl);
      height: 72px;
      margin-right: 12px;
      width: 72px;
    }

    .favorite {
      right: 8px;
      top: 8px;
    }
  }

  .last-production-name {
    font-size: var(--font-size-xl);
  }

  .open-productions-box.is-client {
    margin: 1em 0.5em 0;
  }

  .client-welcome {
    margin: 1em 0.5em 0;
    padding: 1.2em 2.5em 1.2em 1.2em;
  }

  // The right padding clears the close control.
  .access-error {
    margin: 0 0 0.5em;
    padding: 1em 3.5em 1em 1em;
  }

  .social-contributions .flexrow {
    flex-direction: column;
  }
}
</style>
