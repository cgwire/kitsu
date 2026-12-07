<template>
  <div class="data-list">
    <div class="datatable-wrapper">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name datatable-row-header">
              {{ $t('people.list.name') }}
            </th>
            <!-- Email and contract stay on the global role: zou only serves
                 these person fields to global managers, a per-project manager
                 would get empty cells. -->
            <th scope="col" class="email" v-if="isCurrentUserManager">
              {{ $t('people.list.email') }}
            </th>
            <th scope="col" class="contract" v-if="isCurrentUserManager">
              {{ $t('people.list.contract') }}
            </th>
            <th scope="col" class="role">
              {{ $t('people.list.role') }}
            </th>
            <th scope="col">
              {{ $t('people.list.departments') }}
            </th>
            <th
              scope="col"
              class="actions"
              v-if="isCurrentUserProductionManager"
            ></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isEmpty">
          <tr class="datatable-row" :key="person.id" v-for="person in entries">
            <people-name-cell
              class="name datatable-row-header card-head"
              :person="person"
            />
            <td
              class="email"
              :data-label="person.email ? $t('people.list.email') : null"
              v-if="isCurrentUserManager"
            >
              {{ person.email }}
            </td>
            <td
              class="contract"
              :data-label="
                person.contract_type ? $t('people.list.contract') : null
              "
              v-if="isCurrentUserManager"
            >
              {{ $t(`people.contract.${person.contract_type}`) }}
            </td>
            <td
              class="role"
              :class="{ editing: isRoleEditable(person) }"
              :data-label="$t('people.list.role')"
            >
              <div class="flexrow">
                <combobox
                  v-if="isRoleEditable(person)"
                  :key="`role-${person.id}-${roleRedraws[person.id] || 0}`"
                  thin
                  class="flexrow-item editor"
                  :options="roleOptions"
                  :with-margin="false"
                  :model-value="displayedRole(person)"
                  @update:model-value="value => onRoleChange(person, value)"
                />
                <span class="flexrow-item value">
                  {{ $t(`people.role.${displayedRole(person)}`) }}
                </span>
                <span
                  v-if="isOverridden(person)"
                  class="tag project-role-tag flexrow-item"
                  :title="overriddenTitle(person)"
                >
                  {{ $t('people.project_role') }}
                </span>
              </div>
            </td>
            <department-names-cell
              :data-label="
                person.departments?.length
                  ? $t('people.list.departments')
                  : null
              "
              :departments="person.departments"
            />
            <td
              class="actions has-text-right"
              v-if="isCurrentUserProductionManager"
            >
              <button class="button" @click="removePerson(person)">
                {{ $t('main.remove') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="has-text-centered mt2" v-if="isEmpty">
      {{ $t('people.empty_team') }}
    </p>

    <p class="has-text-centered footer-info" v-else>
      {{ entries.length }} {{ $t('people.persons', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
// Imports
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import DepartmentNamesCell from '@/components/cells/DepartmentNamesCell.vue'
import PeopleNameCell from '@/components/cells/PeopleNameCell.vue'
import Combobox from '@/components/widgets/Combobox.vue'

// Composables
const { t } = useI18n()
const store = useStore()

// Props / Emits
const props = defineProps({
  entries: { type: Array, default: () => [] },
  projectRoles: { type: Object, default: () => ({}) },
  // Bumped for a person whose role Zou refused: drawn again, the select shows
  // the stored role, as Vue patches a selected option only when its value
  // changes.
  roleRedraws: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['remove-person', 'update-role'])

// Computed
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const isCurrentUserProductionManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const user = computed(() => store.getters.user)
const isEmpty = computed(() => !props.entries?.length)

// No 'client' here: making someone a client on a single project makes no
// sense, clients are invited as such globally.
const PROJECT_ROLES = ['user', 'supervisor', 'manager', 'vendor']

const roleOptions = computed(() =>
  PROJECT_ROLES.map(role => ({
    label: t(`people.role.${role}`),
    value: role
  }))
)

// Functions
// Admins ignore project overrides (zou refuses to set one on them, but a
// stale link role can linger from before a promotion to admin).
const isOverridden = person =>
  person.role !== 'admin' && Boolean(props.projectRoles[person.id])

// Admin and client are global-only roles: no project role select. Own row
// excluded too: a manager demoting themselves would lock themselves out
// with no way back.
const isRoleEditable = person =>
  isCurrentUserProductionManager.value &&
  !['admin', 'client'].includes(person.role) &&
  person.id !== user.value.id

const displayedRole = person =>
  isOverridden(person) ? props.projectRoles[person.id] : person.role

const overriddenTitle = person =>
  isOverridden(person)
    ? t('people.global_role', { role: t(`people.role.${person.role}`) })
    : undefined

const onRoleChange = (person, value) => {
  // Picking the person's global role back means inheriting it again.
  emit('update-role', {
    person,
    role: value === person.role ? null : value
  })
}

const removePerson = person => emit('remove-person', person)
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  width: 230px;
  min-width: 230px;
}

.email {
  width: 300px;
  min-width: 300px;
}

.phone {
  width: 200px;
  min-width: 200px;
}

.role {
  width: 200px;
  min-width: 200px;
}

.contract {
  width: 125px;
  min-width: 125px;
}

.actions {
  min-width: 100px;
}

.data-list {
  margin-top: 2em;
}

.project-role-tag {
  background: $blue;
  color: white;
  font-size: 0.7em;
  letter-spacing: 1px;
  text-transform: uppercase;
}

.footer-info {
  color: var(--text);
}

.editing .value {
  display: none;
}

// a tablet has no room for the first column of the desktop
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .name {
    min-width: 190px;
    width: 190px;
  }
}

@media screen and (max-width: 768px) {
  .datatable-wrapper {
    background: transparent;
    border: 0;
    overflow-x: visible;
  }

  // read-only: the cards keep the role as text
  .editor {
    display: none;
  }

  .editing .value {
    display: inline;
  }
}
</style>
