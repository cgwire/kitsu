<template>
  <div>
    <div class="filters flexrow phone-row">
      <combobox-status
        class="flexrow-item selector nowrap phone-keep"
        :label="$t('news.task_status')"
        :task-status-list="taskStatusList"
        v-model="taskStatusId"
      />
      <combobox-task-type
        class="flexrow-item selector nowrap phone-lead"
        :label="$t('news.task_type')"
        :task-type-list="taskTypeList"
        v-model="taskTypeId"
      />
      <div class="flexrow-item selector filter-person">
        <label class="label person-label">
          {{ $t('main.person') }}
        </label>
        <people-field
          class="person-field"
          :people="isStudio ? displayedPeople : team"
          v-model="person"
        />
      </div>
      <div class="filler"></div>
      <filters-toggle
        class="flexrow-item"
        :count="secondRowFilterCount"
        :resettable="hasFilters"
        v-model="isFiltersDisplayed"
        @reset="resetFilters"
      />
    </div>

    <div class="filters flexrow mt1 phone-row" v-if="isFiltersDisplayed">
      <date-field
        class="flexrow-item"
        :max-date="today"
        :label="$t('main.from')"
        :with-margin="false"
        v-model="after"
      />
      <date-field
        class="flexrow-item"
        :max-date="today"
        :label="$t('main.to')"
        :with-margin="false"
        v-model="before"
      />
      <combobox
        class="flexrow-item selector"
        :label="$t('news.infos')"
        :options="previewOptions"
        v-model="previewMode"
      />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { usePhoneLayout } from '@/composables/phoneLayout'
import { useTime } from '@/composables/time'
import { sortByName, sortPeople } from '@/lib/sorting'

import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import DateField from '@/components/widgets/DateField.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'

const { t } = useI18n()
const { isPhoneWidth } = usePhoneLayout()
const store = useStore()
const { today } = useTime()

defineProps({
  isStudio: { type: Boolean, default: false }
})

const taskStatusId = defineModel('taskStatusId', { type: String, default: '' })
const taskTypeId = defineModel('taskTypeId', { type: String, default: '' })
const person = defineModel('person', { type: Object, default: null })
const before = defineModel('before', { default: null })
const after = defineModel('after', { default: null })
const previewMode = defineModel('previewMode', {
  type: String,
  default: 'comments'
})

// the page hands it to its layout, which folds the filters of a phone
const isFiltersDisplayed = defineModel('filtersDisplayed', {
  type: Boolean,
  default: false
})

// Computed

const currentProduction = computed(() => store.getters.currentProduction)
const displayedPeople = computed(() => store.getters.displayedPeople)
const personMap = computed(() => store.getters.personMap)
const productionTaskStatuses = computed(
  () => store.getters.productionTaskStatuses
)
const productionTaskTypes = computed(() => store.getters.productionTaskTypes)

// The toggle shows how many filters it folds: its second row and, on a
// phone, the person.
const secondRowFilterCount = computed(
  () =>
    [
      isPhoneWidth.value && person.value,
      after.value,
      before.value,
      previewMode.value !== 'comments'
    ].filter(Boolean).length
)

const hasFilters = computed(
  () =>
    Boolean(
      taskStatusId.value ||
      taskTypeId.value ||
      person.value ||
      after.value ||
      before.value
    ) || previewMode.value !== 'comments'
)

const previewOptions = computed(() => [
  { label: t('news.only_comments'), value: 'comments' },
  { label: t('news.only_previews'), value: 'previews' }
])

const taskStatusList = computed(() => [
  { id: '', color: '#999', short_name: t('news.all') },
  ...sortByName([...productionTaskStatuses.value])
])

const taskTypeList = computed(() => [
  { id: '', color: '#999', name: t('news.all') },
  ...sortByName([...productionTaskTypes.value])
])

const team = computed(() =>
  sortPeople(
    currentProduction.value?.team
      .map(personId => personMap.value.get(personId))
      .filter(Boolean) ?? []
  )
)

// Functions

const resetFilters = () => {
  after.value = null
  before.value = null
  person.value = null
  previewMode.value = 'comments'
  taskStatusId.value = ''
  taskTypeId.value = ''
}
</script>

<style lang="scss" scoped>
.selector {
  margin-bottom: 0;
  margin-right: var(--space-4);
}

.person-label {
  margin-top: 5px;
  margin-bottom: 4px;
}

.filters > :last-child {
  margin-right: 0;
}
</style>
