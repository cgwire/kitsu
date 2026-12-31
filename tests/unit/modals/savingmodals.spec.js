import moment from 'moment'
import { createStore } from 'vuex'

import { shallowMountWithI18n } from '../fixtures/i18n'

import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import DayOffModal from '@/components/modals/DayOffModal.vue'
import EditAssetTypeModal from '@/components/modals/EditAssetTypeModal.vue'
import EditBudgetEntryModal from '@/components/modals/EditBudgetEntryModal.vue'
import EditBudgetModal from '@/components/modals/EditBudgetModal.vue'
import EditConceptFolderModal from '@/components/modals/EditConceptFolderModal.vue'
import EditCustomActionModal from '@/components/modals/EditCustomActionModal.vue'
import EditDepartmentsModal from '@/components/modals/EditDepartmentsModal.vue'
import EditHardwareItemModal from '@/components/modals/EditHardwareItemModal.vue'
import EditLabelModal from '@/components/modals/EditLabelModal.vue'
import EditMilestoneModal from '@/components/modals/EditMilestoneModal.vue'
import EditPersonModal from '@/components/modals/EditPersonModal.vue'
import EditProductionModal from '@/components/modals/EditProductionModal.vue'
import EditScheduleVersionModal from '@/components/modals/EditScheduleVersionModal.vue'
import EditSoftwareLicenseModal from '@/components/modals/EditSoftwareLicenseModal.vue'
import EditStudiosModal from '@/components/modals/EditStudiosModal.vue'
import EditTaskStatusModal from '@/components/modals/EditTaskStatusModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'

const store = createStore({
  getters: {
    activePeople: () => [],
    archivedTaskTypes: () => [],
    currentProduction: () => ({ id: 'production-1', task_types: [] }),
    departmentMap: () => new Map(),
    departments: () => [],
    isCurrentUserProductionSupervisor: () => false,
    people: () => [],
    personMap: () => new Map(),
    productionStatusOptions: () => [],
    taskTypeMap: () => new Map(),
    taskTypes: () => [],
    user: () => ({ departments: [] })
  },
  actions: {
    getTaskTypes: () => [],
    loadHardwareItems: () => {},
    loadSoftwareLicenses: () => {},
    loadStaleMetadataDescriptors: () => {}
  }
})

const named = values => ({ id: 'item-1', name: 'Tree', ...values })

const modals = [
  ['AddMetadataModal', AddMetadataModal, () => ({
    descriptorToEdit: named({ data_type: 'string', choices: [], departments: [] })
  })],
  ['DayOffModal', DayOffModal, () => ({ dayOffToEdit: { id: 'item-1' } })],
  ['EditAssetTypeModal', EditAssetTypeModal, () => ({ assetTypeToEdit: named() })],
  ['EditBudgetEntryModal', EditBudgetEntryModal, () => ({
    budgetEntryToEdit: {
      id: 'item-1',
      department_id: 'd1',
      start_date: '2026-09-01',
      months_duration: 4
    },
    salaryScale: { d1: { artist: { junior: { salary: 300 } } } }
  })],
  ['EditBudgetModal', EditBudgetModal, () => ({ budgetToEdit: named() })],
  ['EditConceptFolderModal', EditConceptFolderModal, () => ({ folderToEdit: named() })],
  ['EditCustomActionModal', EditCustomActionModal, () => ({
    customActionToEdit: named({ url: 'https://example.com' })
  })],
  ['EditDepartmentsModal', EditDepartmentsModal, () => ({ departmentToEdit: named() })],
  ['EditHardwareItemModal', EditHardwareItemModal, () => ({ hardwareItemToEdit: named() })],
  ['EditLabelModal', EditLabelModal, () => ({ label: 'fixed' })],
  ['EditMilestoneModal', EditMilestoneModal, () => ({
    milestoneToEdit: named({ date: moment('2026-11-02') })
  })],
  ['EditPersonModal', EditPersonModal, () => ({
    personToEdit: named({ first_name: 'Ada', email: 'ada@studio.com' })
  })],
  ['EditProductionModal', EditProductionModal, () => ({ productionToEdit: named() })],
  ['EditScheduleVersionModal', EditScheduleVersionModal, () => ({
    scheduleVersionToEdit: named(),
    version: 'ref',
    versionOptions: []
  })],
  ['EditSoftwareLicenseModal', EditSoftwareLicenseModal, () => ({
    softwareLicenseToEdit: named()
  })],
  ['EditStudiosModal', EditStudiosModal, () => ({ studioToEdit: named() })],
  ['EditTaskStatusModal', EditTaskStatusModal, () => ({
    taskStatusToEdit: named({ short_name: 'tree' })
  })],
  ['EditTaskTypeModal', EditTaskTypeModal, () => ({ taskTypeToEdit: named() })]
]

// The forms fill themselves when the page hands them an entity, a new object
// on each call here. Attached: a detached form sends nothing.
const openModal = async (modal, getProps) => {
  const wrapper = shallowMountWithI18n(modal, {
    attachTo: document.body,
    global: {
      plugins: [store],
      renderStubDefaultSlot: true,
      stubs: {
        Combobox: false,
        ComboboxBoolean: false,
        ModalFooter: false,
        TextareaField: false,
        TextField: false
      }
    },
    props: { active: false, ...getProps() }
  })
  await wrapper.setProps({ active: true, ...getProps() })
  return wrapper
}

// As in a browser, Enter also presses the default button of the form, the
// first one that is not a mere button. In a list, only on a Mac.
const pressEnterInEachField = wrapper =>
  wrapper.findAll('input, select, textarea').forEach(field => {
    field.trigger('keydown', { key: 'Enter' })
    field.element.form?.querySelector('button:not([type="button"])')?.click()
    field.trigger('keyup', { key: 'Enter' })
  })

// Enter in a field reaches the form without its confirm button, the one that
// waits for the save.
describe('modals, Enter in a field while the form saves', () => {
  test.each(modals)('%s sends nothing more', async (_, modal, getProps) => {
    const wrapper = await openModal(modal, getProps)
    const countSent = () => wrapper.emitted('confirm')?.length ?? 0

    pressEnterInEachField(wrapper)
    const nbSent = countSent()
    expect(nbSent).toBeGreaterThan(0)

    await wrapper.setProps({ isLoading: true })
    pressEnterInEachField(wrapper)
    expect(countSent()).toBe(nbSent)

    // Once the save failed, Enter sends the form again.
    await wrapper.setProps({ isLoading: false, isError: true })
    pressEnterInEachField(wrapper)
    expect(countSent()).toBe(2 * nbSent)

    expect(wrapper.emitted('cancel')).toBeUndefined()
  })
})
