<template>
  <div>
    <label class="label" :id="labelId" v-if="label.length">
      {{ label }}
    </label>
    <div
      ref="combobox"
      class="department-combo"
      :class="{
        opened: showDepartmentList,
        rounded,
        top
      }"
      :style="{
        'min-width': `${width}px`
      }"
    >
      <div
        class="flexrow"
        role="combobox"
        :aria-labelledby="label.length ? labelId : undefined"
        :aria-label="ariaLabel || undefined"
        tabindex="0"
        aria-haspopup="listbox"
        :aria-expanded="showDepartmentList"
        :aria-activedescendant="
          activeIndex > -1 ? optionId(activeIndex) : undefined
        "
        @click="toggleDepartmentList"
        @keydown="onKeydown"
      >
        <div
          class="selected-department-line flexrow-item"
          v-if="currentDepartment"
        >
          <department-name :department="currentDepartment" />
        </div>
        <chevron-down-icon class="down-icon flexrow-item" />
      </div>
      <div
        class="select-input"
        ref="listRef"
        role="listbox"
        :style="listStyle"
        v-if="showDepartmentList"
      >
        <div
          :id="optionId(index)"
          :key="department.id"
          class="department-line"
          role="option"
          :aria-selected="department.id === currentDepartment?.id"
          @click="selectDepartment(department)"
          v-for="(department, index) in selectableDepartmentList"
        >
          <department-name :department="department" />
        </div>
      </div>
    </div>
    <combobox-mask
      :displayed="showDepartmentList"
      @click="toggleDepartmentList"
    />
  </div>
</template>

<script setup>
import { ChevronDownIcon } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useComboboxKeyboard } from '@/composables/comboboxKeyboard'

import ComboboxMask from '@/components/widgets/ComboboxMask.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'

const { t } = useI18n()
const store = useStore()

const props = defineProps({
  displayAllAndMyDepartments: {
    default: false,
    type: Boolean
  },
  label: {
    default: '',
    type: String
  },
  // Names the combobox when it shows no label.
  ariaLabel: {
    default: '',
    type: String
  },
  maxHeightSelectInput: {
    default: 200,
    type: Number
  },
  rounded: {
    default: false,
    type: Boolean
  },
  selectableDepartments: {
    type: Array,
    required: false
  },
  modelValue: {
    default: '',
    type: String
  },
  // with displayAllAndMyDepartments: a user attached to departments only
  // gets "My departments" and those, without the "All" entry, whatever
  // the global role (the page decides the scope)
  myDepartmentsOnly: {
    default: false,
    type: Boolean
  },
  width: {
    default: 250,
    type: Number
  },
  withEmptyChoice: {
    default: true,
    type: Boolean
  },
  top: {
    default: false,
    type: Boolean
  },
  allDepartmentsLabel: {
    default: false,
    type: Boolean
  }
})

const emit = defineEmits(['update:model-value'])

const combobox = ref(null)
const showDepartmentList = ref(false)
const labelId = useId()

const departmentMap = computed(() => store.getters.departmentMap)
const departments = computed(() => store.getters.departments)
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserSupervisor
)
const user = computed(() => store.getters.user)

const departmentsToTakeAccount = computed(() => {
  const deps = props.selectableDepartments
    ? [...props.selectableDepartments]
    : [...departments.value]
  return deps.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, {
      numeric: true
    })
  )
})

const departmentList = computed(() => {
  if (props.displayAllAndMyDepartments) {
    const hasOwnDepartments =
      !isCurrentUserManager.value && user.value.departments.length > 0
    const myDepartments = {
      name: t('tasks.combobox_departments.my_departments'),
      id: 'MY_DEPARTMENTS',
      color: '#000000'
    }
    if (props.myDepartmentsOnly && user.value.departments.length > 0) {
      return [
        myDepartments,
        ...departmentsToTakeAccount.value.filter(({ id }) =>
          user.value.departments.includes(id)
        )
      ]
    }
    const departmentFilter = [
      {
        name: t('tasks.combobox_departments.all_departments'),
        id: 'ALL',
        color: '#CCC'
      }
    ]
    if (hasOwnDepartments) {
      departmentFilter.unshift(myDepartments)
    }
    return [...departmentFilter, ...departmentsToTakeAccount.value]
  } else if (
    isCurrentUserSupervisor.value &&
    user.value.departments.length > 0
  ) {
    return [...departmentsToTakeAccount.value]
  } else if (props.withEmptyChoice) {
    return [
      {
        color: '#AAA',
        id: null,
        name: props.allDepartmentsLabel
          ? t('departments.all_departments')
          : t('departments.no_department')
      },
      ...departmentsToTakeAccount.value
    ]
  } else {
    return [...departmentsToTakeAccount.value]
  }
})

const selectableDepartmentList = computed(() =>
  departmentList.value.filter(({ id }) => id !== props.modelValue)
)

const currentDepartment = computed(() => {
  if (props.modelValue) {
    const departmentMapped = departmentMap.value.get(props.modelValue)
    if (departmentMapped) {
      return departmentMapped
    } else {
      return departmentList.value.find(d => d.id === props.modelValue)
    }
  } else {
    return departmentList.value[0]
  }
})

const listStyle = computed(() => {
  const data = {
    'max-height': `${props.maxHeightSelectInput}px`,
    'min-width': 'calc(100% + 2px)',
    top: props.rounded ? '31px' : '37px',
    left: '0'
  }
  if (props.top) {
    Object.assign(data, {
      top: '-200px',
      bottom: '-90px',
      'border-top-left-radius': '10px',
      'border-top-right-radius': '10px',
      'border-bottom-left-radius': '0',
      'border-bottom-right-radius': '0'
    })
  }

  return data
})

const selectDepartment = department => {
  emit('update:model-value', department.id)
  showDepartmentList.value = false
}

const toggleDepartmentList = () => {
  showDepartmentList.value = !showDepartmentList.value
}

const listRef = ref(null)
const { activeIndex, onKeydown, optionId } = useComboboxKeyboard({
  isOpen: showDepartmentList,
  toggle: toggleDepartmentList,
  optionsLength: () => selectableDepartmentList.value.length,
  onSelect: index => selectDepartment(selectableDepartmentList.value[index]),
  listRef
})

const focus = () => {
  combobox.value.focus()
}

defineExpose({ focus })
</script>

<style lang="scss" scoped>
.dark {
  .select-input,
  .selected-department-line,
  .department-line,
  .department-combo {
    background: $dark-grey-light;
    border-color: $dark-grey;
  }

  .department-line:hover {
    background: $dark-purple;
  }
}

.department-combo {
  background: $white;
  border: 1px solid $light-grey-light;
  user-select: none;
  cursor: pointer;
  border-radius: var(--radius-md);
  margin: 0;
  // as wide as its label (the width given is a floor), within its column
  max-width: 100%;
  padding: 0.15em;
  position: relative;
  width: max-content;

  &.opened {
    &.top {
      border-top-left-radius: 0;
      border-top-right-radius: 0;
    }
    &:not(.top) {
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
    }
  }
}

.department-combo:hover {
  border: 1px solid $green;
}

// the gap the other combos leave between a mark and its label
.department-combo :deep(.department-name .name) {
  margin-left: var(--icon-gap);
}

.selected-department-line {
  background: $white;
  // 38px tall with the combo, the height its list opens under
  padding: 3px var(--space-1);
  flex: 1;
  min-width: 0;

  // where the column is narrower than the label, the chevron stays in
  :deep(.department-name) {
    max-width: 100%;
  }

  :deep(.dot) {
    flex: none;
  }

  :deep(.name) {
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.department-line {
  background: $white;
  cursor: pointer;
  padding: var(--space-1);
  margin: 0;

  &:hover {
    background: $purple;
  }
}

.down-icon {
  width: 15px;
  min-width: 15px;
  margin-right: var(--space-1);
  color: $green;
  cursor: pointer;
}

.select-input {
  background: $white;
  border-bottom-left-radius: var(--radius-md);
  border-bottom-right-radius: var(--radius-md);
  position: absolute;
  border: 1px solid $light-grey-light;
  z-index: $z-dropdown;
  margin-left: -1px;
  max-height: 200px;
  overflow-y: auto;
  left: 0;
  // its longest name, never narrower than the combo
  width: max-content;
}

.field .label {
  padding-top: 5px;
}

.rounded {
  border-radius: var(--radius-md);

  &.opened {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  .selected-department-line {
    padding-top: 0;
    padding-bottom: 0;
    border-radius: var(--radius-pill);
  }
}
</style>
