<template>
  <panel-layout
    class="team"
    :filters-shown="false"
    phone-fold
    :side="isCurrentUserProductionManager"
    side-drawer
  >
    <template #filters>
      <div class="flexrow filters">
        <template v-if="isCurrentUserProductionManager">
          <people-field
            data-tour="team-add"
            ref="peopleFieldRef"
            class="flexrow-item"
            :people="unlistedPeople"
            :placeholder="$t('people.add_member_to_team')"
            v-model="person"
          />
          <button
            class="button flexrow-item"
            @click="addPerson"
            :disabled="!person"
          >
            {{ $t('main.add') }}
          </button>
        </template>
        <div class="filler"></div>
        <combobox-department
          class="flexrow-item phone-lead"
          all-departments-label
          :label="$t('main.department')"
          v-model="departmentId"
        />
        <combobox-styled
          class="flexrow-item phone-keep"
          :label="$t('people.fields.role')"
          locale-key-prefix="people.role."
          open-left
          :options="roleOptions"
          v-model="role"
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
        :groups="teamSearchFilterGroups"
        :is-group-enabled="true"
        :production-id="currentProduction?.id"
        :queries="teamSearchQueries"
        type="team"
        with-route-query
      />
      <error-text :text="cellSaveErrorText" v-if="cellSaveErrorText" />
      <production-team-list
        data-tour="team-list"
        :emails="teamEmails"
        :entries="filteredTeam"
        :project-roles="projectRoles"
        :role-redraws="roleRedraws"
        @remove-person="removePerson"
        @update-role="updateRole"
      />
    </template>
    <template #side>
      <div class="importers flexcolumn">
        <div
          class="project-import flexcolumn"
          v-if="availableProductions.length > 0"
        >
          <combobox-production
            class="flexrow-item"
            :label="$t('people.import_from_production')"
            :production-list="availableProductions"
            :with-margin="false"
            v-model="importProductionId"
          />
          <button-simple
            class="flexrow-item mt05"
            :disabled="!importProductionId"
            :text="$t('main.import')"
            @click="importTeamFromProduction"
          />
        </div>
        <div
          :class="{
            'department-import': true,
            flexcolumn: true,
            mt2: availableProductions.length > 0
          }"
        >
          <combobox-department
            class="flexrow-item"
            :label="$t('people.import_from_department')"
            :with-empty-choice="false"
            v-model="importDepartmentId"
          />
          <button-simple
            class="flexrow-item mt05"
            :disabled="!importDepartmentId"
            :text="$t('main.import')"
            @click="importTeamFromDepartment"
          />
        </div>
        <p class="label mt2">
          {{ $t('people.import_from_unlisted') }}
        </p>
        <div class="import-list">
          <transfer-list-item
            :key="`unlisted-person-${unlistedPerson.id}`"
            class="person-to-add"
            @add="addPersonToTeam(unlistedPerson)"
            v-for="unlistedPerson in unlistedPeople"
          >
            <people-avatar
              class="flexrow-item"
              :key="unlistedPerson.id"
              :person="unlistedPerson"
              :size="30"
              :is-link="false"
            />
            <people-name class="flexrow-item" :person="unlistedPerson" />
          </transfer-list-item>
        </div>
      </div>
    </template>
  </panel-layout>
</template>

<script setup>
// Imports
import { useHead } from '@unhead/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useCellSave } from '@/composables/cellSave'
import { useHelpPage } from '@/composables/helpPage'
import { useTeamTour } from '@/composables/tours/team'
import { logRequestFailure } from '@/lib/errors'
import { filterPeople, roleOptions } from '@/lib/people'
import { sortPeople } from '@/lib/sorting'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ProductionTeamList from '@/components/lists/ProductionTeamList.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import TransferListItem from '@/components/widgets/TransferListItem.vue'

// Composables
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const { cellSaveErrorText, saveCell } = useCellSave(
  member => member.full_name || member.name
)

// State
const importDepartmentId = ref(null)
const importProductionId = ref(null)
const peopleFieldRef = ref(null)
const person = ref(null)
const roleRedraws = ref({})

// Computed
const activePeople = computed(() => store.getters.activePeople)
const currentProduction = computed(() => store.getters.currentProduction)
const departments = computed(() => store.getters.departments)
const isCurrentUserProductionManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const openProductions = computed(() => store.getters.openProductions)
const personMap = computed(() => store.getters.personMap)
const productionMap = computed(() => store.getters.productionMap)
const projectRoles = computed(() => store.getters.productionTeamRoles)
const teamEmails = computed(() => store.getters.productionTeamEmails)
const teamSearchFilterGroups = computed(
  () => store.getters.teamSearchFilterGroups
)
const teamSearchQueries = computed(() => store.getters.teamSearchQueries)

const availableProductions = computed(() =>
  openProductions.value.filter(
    production => production.id !== currentProduction.value.id
  )
)

const teamPersons = computed(() =>
  sortPeople(
    currentProduction.value?.team
      .map(personId => personMap.value.get(personId))
      .filter(Boolean) ?? []
  )
)

// the filters live in the query so that a reload or a shared link keeps
// them; defaults stay out of the URL
const departmentId = computed({
  get: () => route.query.department ?? '',
  set: value => pushQuery('department', value)
})

const role = computed({
  get: () => route.query.role ?? 'all',
  set: value => pushQuery('role', value === 'all' ? '' : value)
})

// both filters, and nothing else, live in the query
const hasFilters = computed(() => Object.keys(route.query).length > 0)

const filteredTeam = computed(() =>
  filterPeople(teamPersons.value, {
    departmentId: departmentId.value,
    role: role.value,
    projectRoles: projectRoles.value
  })
)

const unlistedPeople = computed(() =>
  activePeople.value.filter(
    p => !currentProduction.value?.team.includes(p.id) && p.active
  )
)

// Functions
const pushQuery = (key, value) =>
  router.push({ query: { ...route.query, [key]: value || undefined } })

const resetFilters = () => {
  router.push({ query: {} })
}

// The store puts back a change Zou refuses: the page tells it.
const addPersonToTeam = personToAdd =>
  saveCell(personToAdd, () => store.dispatch('addPersonToTeam', personToAdd))

const removePerson = member =>
  saveCell(member, () => store.dispatch('removePersonFromTeam', member))

const addPerson = () => {
  if (person.value) {
    addPersonToTeam(person.value)
    peopleFieldRef.value.focus()
  }
}

const importTeamFromProduction = () => {
  const production = productionMap.value.get(importProductionId.value)
  production.team.forEach(personId => {
    const member = personMap.value.get(personId)
    if (member) addPersonToTeam(member)
  })
}

const importTeamFromDepartment = () => {
  const departmentId = importDepartmentId.value
  activePeople.value
    .filter(p => p.departments.includes(departmentId))
    .forEach(p => {
      addPersonToTeam(p)
    })
}

const loadTeamRoles = () => {
  store.dispatch('loadProductionTeam').catch(logRequestFailure)
}

const updateRole = async ({ person: member, role }) => {
  const isSaved = await saveCell(member, () =>
    store.dispatch('setTeamMemberRole', { personId: member.id, role })
  )
  if (!isSaved) {
    roleRedraws.value[member.id] = (roleRedraws.value[member.id] || 0) + 1
  }
}

// Watchers
watch(
  () => currentProduction.value?.id,
  () => loadTeamRoles()
)

// Lifecycle
onMounted(() => {
  if (availableProductions.value.length > 0) {
    importProductionId.value = availableProductions.value[0]?.id
    importDepartmentId.value = departments.value.toSorted((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true
      })
    )[0]?.id
  }
  loadTeamRoles()
})

// Head
useHead({
  title: computed(
    () => `${currentProduction.value?.name || ''} | ${t('people.team')} - Kitsu`
  )
})
useHelpPage('guides/team-management/managing-teams/')
useTeamTour({
  isManager: isCurrentUserProductionManager,
  canAdd: computed(() => unlistedPeople.value.length > 0),
  teamSize: computed(() => teamPersons.value.length)
})
</script>

<style lang="scss" scoped>
// One label height and one control height for the whole row, as on the
// People page.
.filters {
  align-items: flex-end;
  flex-wrap: wrap;
  row-gap: var(--space-4);

  > :last-child {
    margin-right: 0;
  }

  .button {
    height: var(--control-height);
  }

  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  :deep(.department-combo),
  :deep(.combo) {
    display: flex;
    flex-direction: column;
    height: var(--control-height);
    justify-content: center;
  }
}

.reset-filters {
  color: var(--text);
  padding: 0 14px;
}

.label {
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  letter-spacing: 1px;
  text-transform: uppercase;
  margin-bottom: 0;
}

.importers {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  height: 100%;
  max-height: 100%;
  padding: 14px;
}

.import-list {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  margin-top: var(--space-2);
  padding: var(--space-1);
  flex: 1;
  overflow-y: auto;
}

// The gray name would read 3.5:1 on the light hover color, under AA.
.person-to-add:hover,
.person-to-add:focus-visible {
  :deep(.person-name) {
    color: var(--text-strong);
  }
}
</style>
