<template>
  <panel-layout class="login-logs">
    <template #tabs>
      <slot />
    </template>
    <template #filters>
      <div class="flexrow filters">
        <date-field
          class="date-range flexrow-item"
          :can-delete="false"
          :label="$t('logs.date_range_label')"
          :max-date="lastDay"
          :placeholder="$t('logs.date_range_placeholder')"
          range
          utc
          v-model="dateRange"
          @change="onDateRangeChange"
        />
        <people-field
          class="field flexrow-item people-filter"
          multiple
          search-email
          :label="$t('logs.people_label')"
          :people="people"
          :placeholder="$t('logs.people_placeholder')"
          v-model="selectedPeople"
          @select="onPeopleSelect"
        />
        <div class="filler"></div>
        <button-simple
          class="flexrow-item"
          icon="refresh"
          :is-loading="loading.logs"
          :title="$t('main.reload')"
          @click="loadLogs"
        />
        <button-simple
          class="flexrow-item reset-filters"
          icon="remove"
          :title="$t('main.clear_filters')"
          @click="resetFilters"
          v-if="hasFilters"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="loginLogsSearchFilterGroups"
        :is-group-enabled="true"
        :kept-query-keys="KEPT_QUERY_KEYS"
        :queries="loginLogsSearchQueries"
        type="loginLogs"
        with-route-query
      />

      <list-loading-skeleton
        :cells="4"
        :with-actions="false"
        :with-thumbnail="false"
        v-if="loading.logs"
      />
      <empty-section
        :icon="ScrollTextIcon"
        :text="$t('logs.empty_list')"
        v-else-if="!logs.length"
      />
      <div class="data-list" v-else>
        <div class="datatable-wrapper">
          <table class="datatable datatable--cards">
            <thead class="datatable-head">
              <tr>
                <th scope="col" class="date">{{ $t('main.date') }}</th>
                <th scope="col" class="person">{{ $t('logs.logins.user') }}</th>
                <th scope="col" class="email">
                  {{ $t('people.fields.email') }}
                </th>
                <th scope="col" class="ip-address">
                  {{ $t('logs.logins.ip_address') }}
                </th>
                <th scope="col" class="origin">
                  {{ $t('logs.logins.origin') }}
                </th>
              </tr>
            </thead>
            <tbody class="datatable-body">
              <tr class="datatable-row" :key="log.id" v-for="log in logs">
                <td class="date" :data-label="$t('main.date')">
                  {{ log.date }}
                </td>
                <td class="person card-head">
                  <span class="flexrow" v-if="log.person">
                    <people-avatar
                      class="flexrow-item"
                      :size="20"
                      :person="log.person"
                    />
                    <people-name
                      class="flexrow-item"
                      :person="log.person"
                      with-link
                    />
                  </span>
                </td>
                <td
                  class="email"
                  :data-label="
                    log.person?.email ? $t('people.fields.email') : null
                  "
                >
                  {{ log.person?.email }}
                </td>
                <td
                  class="ip-address"
                  :data-label="
                    log.ip_address ? $t('logs.logins.ip_address') : null
                  "
                >
                  {{ log.ip_address }}
                </td>
                <td
                  class="origin"
                  :data-label="log.origin ? $t('logs.logins.origin') : null"
                >
                  {{ log.origin }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="has-text-centered load-more" v-if="hasMoreLogs">
          <button-simple
            class="mt2"
            :is-loading="loading.moreLogs"
            :text="$t('main.load_more')"
            @click="loadMoreLogs"
          />
        </div>
      </div>
    </template>
  </panel-layout>
</template>

<script setup>
import { ScrollTextIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import moment from 'moment'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useTime } from '@/composables/time'
import {
  formatFullDateWithRevertedTimezone,
  getUserDay,
  parseSimpleDate
} from '@/lib/time'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import DateField from '@/components/widgets/DateField.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import ListLoadingSkeleton from '@/components/widgets/ListLoadingSkeleton.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

// the tab is where the logs are read, not one of their filters
const KEPT_QUERY_KEYS = ['tab']

const PAGE_SIZE = 100

// The field holds each day of the URL at UTC midnight, as a utc date field
// does: its day reads in UTC, not in the time zone of the profile.
const toUrlDay = date => moment.utc(date).format('YYYY-MM-DD')
// A day missing from the URL is today for the user profile.
const parseUrlDay = day => (day ? parseSimpleDate(day) : getUserDay())

const { t } = useI18n()
const { timezone, formatDate } = useTime()
const route = useRoute()
const router = useRouter()
const store = useStore()

// State

const dateRange = ref(null)
const logs = ref([])
const hasMoreLogs = ref(false)
const selectedPeople = ref([])
const loading = reactive({ logs: false, moreLogs: false })

// Computed

const asArray = value => {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

const loginLogsSearchFilterGroups = computed(
  () => store.getters.loginLogsSearchFilterGroups
)
const loginLogsSearchQueries = computed(
  () => store.getters.loginLogsSearchQueries
)
const people = computed(() => store.getters.people)
const personMap = computed(() => store.getters.personMap)

const hasFilters = computed(() =>
  Object.keys(route.query).some(key => !KEPT_QUERY_KEYS.includes(key))
)

// Today for the user profile, at UTC midnight as the field holds it
const lastDay = computed(() => getUserDay().toDate())

// Read from the route rather than from the widget model: the person map may
// still be loading, and an unresolved id must not silently drop the filter
// the URL asked for.
const queryParams = computed(() => {
  const params = {
    limit: PAGE_SIZE,
    personIds: asArray(route.query.person_ids)
  }
  if (dateRange.value) {
    const [start, end] = dateRange.value.map(toUrlDay)
    // The range is inclusive on both ends, so the upper bound is the day
    // after the last selected day.
    params.after = formatFullDateWithRevertedTimezone(start, timezone.value)
    params.before = formatFullDateWithRevertedTimezone(
      moment(end).add(1, 'days'),
      timezone.value
    )
  }
  return params
})

// Functions

const pushQuery = changes => {
  const query = { ...route.query, ...changes }
  Object.keys(query).forEach(key => {
    const value = query[key]
    if (value === undefined || value === '' || value?.length === 0) {
      delete query[key]
    }
  })
  router.push({ query })
}

const resetFilters = () => {
  router.push({ query: { tab: route.query.tab } })
}

const onDateRangeChange = value => {
  pushQuery({
    after: value ? toUrlDay(value[0]) : undefined,
    before: value ? toUrlDay(value[1]) : undefined
  })
}

const onPeopleSelect = selection => {
  pushQuery({ person_ids: (selection ?? []).map(person => person.id) })
}

const resolvePeopleFromQuery = () => {
  selectedPeople.value = asArray(route.query.person_ids)
    .map(personId => personMap.value.get(personId))
    .filter(Boolean)
}

const formatLogs = rawLogs => {
  return rawLogs.map(log => ({
    id: log.id,
    date: formatDate(log.created_at),
    ip_address: log.ip_address,
    person_id: log.person_id,
    person: personMap.value.get(log.person_id),
    origin: log.origin
  }))
}

const loadLogs = async () => {
  logs.value = []
  loading.logs = true
  try {
    const result = await store.dispatch('loadLoginLogs', queryParams.value)
    logs.value = formatLogs(result)
    hasMoreLogs.value = result.length >= PAGE_SIZE
  } catch (err) {
    console.error(err)
  } finally {
    loading.logs = false
  }
}

const loadMoreLogs = async () => {
  if (!logs.value.length) return

  loading.moreLogs = true
  const lastLoginLogId = logs.value[logs.value.length - 1].id
  try {
    const result = await store.dispatch('loadLoginLogs', {
      ...queryParams.value,
      lastLoginLogId
    })
    logs.value = [...logs.value, ...formatLogs(result)]
    hasMoreLogs.value = result.length >= PAGE_SIZE
  } catch (err) {
    console.error(err)
  } finally {
    loading.moreLogs = false
  }
}

// Watchers

watch(
  () => route.query,
  () => {
    const after = parseUrlDay(route.query.after)
    const before = parseUrlDay(route.query.before)
    dateRange.value =
      after.isValid() && before.isValid()
        ? [after.toDate(), before.toDate()]
        : null
    resolvePeopleFromQuery()
    loadLogs()
  },
  { immediate: true }
)

// The person map is filled asynchronously: names shown in the filter and in
// the log lines have to be resolved again once it lands.
watch(personMap, () => {
  resolvePeopleFromQuery()
  logs.value = logs.value.map(log => ({
    ...log,
    person: personMap.value.get(log.person_id)
  }))
})

// Head

useHead({ title: computed(() => `${t('logs.logins.title')} - Kitsu`) })
</script>

<style lang="scss" scoped>
.filters {
  align-items: flex-start;
  flex-wrap: wrap;
  row-gap: var(--space-4);

  > .flexrow-item {
    margin-bottom: 0;
  }

  > :last-child {
    margin-right: 0;
  }

  > .button {
    align-self: flex-end;
    height: var(--control-height);
  }

  // one label height and one control height for the whole row
  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  // app.scss sizes the date input under #app
  :deep(.datepicker input) {
    height: var(--control-height) !important;
  }
}

.reset-filters {
  color: var(--text);
  padding: 0 14px;
}

.date {
  max-width: 180px;
  min-width: 180px;
  width: 180px;
}

@media screen and (max-width: 768px) {
  .filters {
    align-items: flex-end;
    row-gap: var(--space-2);

    .filler,
    .reset-filters {
      display: none;
    }
  }

  // the .field bottom margin of DateField lifted it above the buttons
  .date-range {
    flex: 1;
    margin-bottom: 0;
    min-width: 0;
  }

  .people-filter {
    flex: 0 0 100%;
    margin-right: 0;
    order: 1;
  }
}
</style>
