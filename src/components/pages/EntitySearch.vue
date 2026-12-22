<template>
  <panel-layout
    class="entity-search"
    phone-fold
    :phone-fold-count="foldedFilterCount"
  >
    <template #filters>
      <form class="filters flexrow" @submit.prevent="onResultSelected">
        <div class="search-field flexrow-item phone-lead">
          <span class="search-icon">
            <search-icon :size="20" />
          </span>
          <input
            ref="searchField"
            class="input"
            :placeholder="$t('search.placeholder')"
            v-model.trim="searchQuery"
          />
        </div>
        <combobox-production
          class="flexrow-item"
          :label="$t('main.production')"
          :production-list="productionList"
          v-model="productionId"
        />
        <div class="flexrow-item search-toggles">
          <checkbox
            class="search-toggle"
            :toggle="true"
            :label="$t('assets.title')"
            @change="search"
            v-model="searchFilter.assets"
          />
          <checkbox
            class="search-toggle"
            :toggle="true"
            :label="$t('shots.title')"
            @change="search"
            v-model="searchFilter.shots"
          />
        </div>
        <div class="filler"></div>
        <div class="flexrow-item search-limit-field">
          <span class="limit-label">
            {{ $t('search.limit') }}
          </span>
          <combobox
            class="search-limit"
            :options="limitOptions"
            :with-margin="false"
            v-model="limit"
          />
        </div>
      </form>
    </template>
    <template #list>
      <div class="search-results">
        <empty-section
          :icon="SearchIcon"
          :text="$t('main.search.type')"
          v-if="searchQuery.length < 3"
        />
        <empty-section
          :icon="ListFilterIcon"
          :text="$t('main.search.no_filter')"
          v-else-if="shownSections.length === 0"
        />
        <cards-loading-skeleton
          :groups="2"
          :cards="3"
          :card-width="300"
          :preview-height="200"
          v-else-if="isLoading"
        />
        <p class="search-message error" v-else-if="isError">
          {{ $t('main.loading_error') }}
        </p>
        <empty-section
          :hint="$t('main.no_results_hint')"
          :icon="SearchXIcon"
          :text="$t('main.no_results')"
          v-else-if="flattenResults.length === 0"
        />
        <template v-else>
          <section
            class="result-section"
            :key="section"
            v-for="section in filledSections"
          >
            <h2 class="section-title">
              {{ $t(`${section}.title`) }} ({{ results[section].length }})
            </h2>
            <div class="result-list">
              <div
                class="result"
                :class="{ 'selected-result': selectedResult === entity }"
                :key="entity.id"
                @mouseover="selectResultById(entity.id)"
                v-for="entity in results[section]"
              >
                <entity-preview
                  :empty-height="200"
                  :empty-width="300"
                  :height="200"
                  :width="300"
                  :entity="entity"
                  is-rounded-top-border
                />
                <router-link
                  class="result-description"
                  :id="`result-link-${entity.id}`"
                  :to="entityPath(entity, section)"
                >
                  <div class="production-name">
                    {{ entity.project_name }}
                  </div>
                  <div class="entity-name">
                    {{ getEntityLabel(entity, section) }}
                  </div>
                  <div class="match">
                    <search-icon class="match-icon" :size="15" />
                    <span class="match-details">
                      {{ getMatchDetails(entity) }}
                    </span>
                  </div>
                </router-link>
              </div>
            </div>
            <p class="load-more" v-if="hasMoreResults(section)">
              <spinner v-if="isLoadingMore[section]" />
              <button
                class="button is-link"
                @click="loadMoreResults(section)"
                v-else
              >
                {{ $t('main.load_more') }}
              </button>
            </p>
          </section>
        </template>
      </div>
    </template>
  </panel-layout>
</template>

<script setup>
/*
 * Page to allow wide search on every entities stored in the open projects.
 */
import { ListFilterIcon, SearchIcon, SearchXIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useIntroTour } from '@/composables/tours/intro'
import { logRequestFailure } from '@/lib/errors'
import func from '@/lib/func'
import { isSearchShortcut } from '@/lib/keyboard'
import { getEntityPath } from '@/lib/path'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import CardsLoadingSkeleton from '@/components/widgets/CardsLoadingSkeleton.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import EntityPreview from '@/components/widgets/EntityPreview.vue'
import Spinner from '@/components/widgets/Spinner.vue'

const AVAILABLE_LIMITS = [12, 24, 48]

// The search indexes, in the order of their results
const SECTIONS = ['assets', 'shots']

// Composables
// --------------------------------------------------------------------------

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------

const isError = ref(false)
// A full last page hints at more results on the server, which gives no
// total: a load that brings nothing ends the offer.
const isLastPageFull = reactive({ assets: false, shots: false })
const isLoading = ref(false)
const isLoadingMore = reactive({ assets: false, shots: false })
const limit = ref(AVAILABLE_LIMITS[0])
const productionId = ref('')
const searchField = ref(null)
const searchQuery = ref('')
const selectedIndex = ref(0)

// The combobox matches the select value, a string, against the option labels.
const limitOptions = AVAILABLE_LIMITS.map(value => ({
  label: String(value),
  value
}))

const results = reactive({ assets: [], shots: [] })
const searchFilter = reactive({ assets: true, shots: true })

// A slow search can answer after the next one has started: only the answers
// of the last one show, its more results included.
let lastSearch = 0

// Computed
// --------------------------------------------------------------------------

const openProductions = computed(() => store.getters.openProductions)
const productionMap = computed(() => store.getters.productionMap)

const shownSections = computed(() =>
  SECTIONS.filter(section => searchFilter[section])
)

const filledSections = computed(() =>
  shownSections.value.filter(section => results[section].length)
)

const flattenResults = computed(() =>
  shownSections.value.flatMap(section => results[section])
)

const selectedResult = computed(() => flattenResults.value[selectedIndex.value])

// the filters a phone folds, for its funnel: the limit is a view option
const foldedFilterCount = computed(
  () =>
    Number(Boolean(productionId.value)) +
    Number(!searchFilter.assets) +
    Number(!searchFilter.shots)
)

const productionList = computed(() => [
  { id: '', name: t('main.all') },
  ...openProductions.value
])

// Functions
// --------------------------------------------------------------------------

const search = () => {
  searchAfterTyping.cancel()
  const searchId = ++lastSearch
  isLoading.value = true
  isError.value = false
  isLoadingMore.assets = false
  isLoadingMore.shots = false

  store
    .dispatch('searchData', {
      query: searchQuery.value,
      limit: limit.value,
      productionId: productionId.value,
      index_names: shownSections.value
    })
    .then(found => {
      if (searchId === lastSearch) {
        SECTIONS.forEach(section => {
          results[section] = found[section] || []
          isLastPageFull[section] = results[section].length === limit.value
        })
      }
    })
    .catch(err => {
      if (searchId === lastSearch) isError.value = true
      logRequestFailure(err)
    })
    .finally(() => {
      if (searchId === lastSearch) isLoading.value = false
    })
}

// One search per pause in the typing, not one per key.
const searchAfterTyping = func.debounce(search, 250)

const clearSearchResult = () => {
  results.assets = []
  results.shots = []
  isLastPageFull.assets = false
  isLastPageFull.shots = false
}

const hasMoreResults = section => isLastPageFull[section]

const loadMoreResults = section => {
  const searchId = lastSearch
  isLoadingMore[section] = true

  store
    .dispatch('searchData', {
      query: searchQuery.value,
      limit: limit.value,
      offset: results[section].length,
      productionId: productionId.value,
      index_names: [section]
    })
    .then(found => {
      if (searchId === lastSearch) {
        const page = found[section] || []
        results[section] = results[section].concat(page)
        isLastPageFull[section] = page.length === limit.value
      }
    })
    .catch(logRequestFailure)
    .finally(() => {
      if (searchId === lastSearch) isLoadingMore[section] = false
    })
}

const scrollToSelection = () => {
  if (selectedResult.value) {
    document
      .getElementById(`result-link-${selectedResult.value.id}`)
      ?.scrollIntoView(false)
  }
}

// Moves the selection by step, wrapping around the ends of the results.
const moveSelection = step => {
  const nbResults = flattenResults.value.length
  if (nbResults) {
    selectedIndex.value = (selectedIndex.value + step + nbResults) % nbResults
    scrollToSelection()
  }
}

const selectResultById = id => {
  selectedIndex.value = flattenResults.value.findIndex(item => item.id === id)
}

const onResultSelected = () => {
  if (selectedResult.value) {
    document.getElementById(`result-link-${selectedResult.value.id}`)?.click()
  }
}

const entityPath = (entity, section) => {
  const project = productionMap.value.get(entity.project_id)
  const episodeId =
    project.production_type === 'tvshow' ? entity.episode_id || 'main' : null
  const entityType = section === 'assets' ? 'asset' : 'shot'
  return getEntityPath(entity.id, entity.project_id, entityType, episodeId)
}

const getEntityLabel = (entity, section) =>
  section === 'assets'
    ? `${entity.asset_type_name} / ${entity.name}`
    : [entity.episode_name, entity.sequence_name, entity.name]
        .filter(Boolean)
        .join(' / ')

const getMatchDetails = entity =>
  t('search.match_details', { target: entity.matched_terms.join(', ') })

const onKeyDown = event => {
  if (isSearchShortcut(event)) {
    searchField.value?.focus()
  } else if (event.key === 'ArrowDown') {
    moveSelection(1)
  } else if (event.key === 'ArrowUp') {
    moveSelection(-1)
  }
}

// Watchers
// --------------------------------------------------------------------------

watch(productionId, search)
watch(limit, search)

watch(searchQuery, () => {
  router.push({
    query: searchQuery.value.length ? { search: searchQuery.value } : {}
  })

  // The answers to the previous query no longer count.
  lastSearch++
  if (searchQuery.value.length > 2) {
    isLoading.value = true
    searchAfterTyping()
  } else {
    searchAfterTyping.cancel()
    isLoading.value = false
    clearSearchResult()
  }

  selectedIndex.value = 0
})

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)

  if (route.query.search) {
    searchQuery.value = route.query.search
  }

  searchField.value?.focus()
})

onBeforeUnmount(() => {
  searchAfterTyping.cancel()
  window.removeEventListener('keydown', onKeyDown)
})

// Head
// --------------------------------------------------------------------------

useHead({ title: computed(() => `${t('search.title')} - Kitsu`) })
useIntroTour('entity-search')
</script>

<style lang="scss" scoped>
// Controls of unequal height (the search, a select under its label, the
// toggles) only line up on their bottom edge.
.filters {
  align-items: flex-end;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-2);

  > .flexrow-item {
    margin-right: 0;
  }

  :deep(.field) {
    margin-bottom: 0;
  }

  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  // the 230px of the dropdowns of the other filter rows
  :deep(.production-combo),
  :deep(.production-combo .select-input) {
    min-width: 0;
    width: 230px;
  }
}

// The search gives its width up before the row wraps.
.search-field {
  flex: 1 1 230px;
  max-width: 420px;
  position: relative;

  .input {
    border-radius: var(--radius-md);
    height: var(--control-height);
    padding-left: 40px;
  }

  .search-icon {
    color: $grey;
    left: 10px;
    position: absolute;
    top: 11px;
    z-index: 4;
  }
}

// One control each, which a phone keeps on one line: the toggles, and the
// limit with its label, centered on the 42px of the controls beside them.
.search-toggles,
.search-limit-field {
  align-items: center;
  display: flex;
  gap: var(--space-2);
  min-height: var(--control-height);
}

.search-toggle {
  padding: 0 var(--space-2);
}

// the results scroll in the panel of the list
.search-results {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.search-message {
  color: var(--text-alt);
  padding: var(--space-7) 0;
  text-align: center;
}

.result-section + .result-section {
  margin-top: var(--space-7);
}

// (the global h2 rule underlines it and pushes it down)
.section-title {
  border: 0;
  color: var(--text-strong);
  font-size: var(--font-size-lg);
  font-weight: 600;
  margin: 0 0 var(--space-3);
  padding: 0;
}

.result-list {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(auto-fill, 300px);
}

.result {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  transition: background var(--duration-fast) ease;

  .dark & {
    background: var(--background-alt);
  }

  &.selected-result {
    background: var(--background-hover);
    border-color: var(--border-alt);
  }
}

.result-description {
  color: var(--text-strong);
  flex: 1;
  font-weight: 600;
  padding: var(--space-2) var(--space-4) var(--space-3);
}

.production-name {
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  font-weight: 500;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.entity-name {
  margin: 0.1em 0 var(--space-1);
  overflow-wrap: anywhere;
}

.match {
  align-items: center;
  color: var(--text-alt);
  display: flex;
  font-size: var(--font-size-sm);
  font-weight: 400;
  gap: var(--space-1);
}

.match-icon {
  flex-shrink: 0;
}

.load-more {
  margin-top: var(--space-5);
  text-align: center;
}

// A phone: the cards take the width of the panel.
@media screen and (max-width: 768px) {
  .result-list {
    grid-template-columns: minmax(0, 300px);
    justify-content: center;
  }
}
</style>
