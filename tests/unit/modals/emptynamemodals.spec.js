import { nextTick } from 'vue'
import { createStore } from 'vuex'

import { shallowMountWithI18n } from '../fixtures/i18n'

import EditAssetTypeModal from '@/components/modals/EditAssetTypeModal.vue'
import EditDepartmentsModal from '@/components/modals/EditDepartmentsModal.vue'
import EditHardwareItemModal from '@/components/modals/EditHardwareItemModal.vue'
import EditProductionModal from '@/components/modals/EditProductionModal.vue'
import EditSoftwareLicenseModal from '@/components/modals/EditSoftwareLicenseModal.vue'
import EditStudiosModal from '@/components/modals/EditStudiosModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import TextField from '@/components/widgets/TextField.vue'

const store = createStore({
  getters: {
    archivedTaskTypes: () => [],
    productionStatusOptions: () => [],
    taskTypeMap: () => new Map(),
    taskTypes: () => []
  },
  actions: {
    getTaskTypes: () => [],
    loadHardwareItems: () => {},
    loadSoftwareLicenses: () => {}
  }
})

const creation = {}
const edit = { id: 'item-1', name: 'Tree', data: {} }

// Enter in the name field sends the form, except in the department and
// studio forms, which listen to no Enter there.
const modals = [
  { name: 'EditAssetTypeModal', modal: EditAssetTypeModal, entityProp: 'assetTypeToEdit', enter: true },
  { name: 'EditDepartmentsModal', modal: EditDepartmentsModal, entityProp: 'departmentToEdit', enter: false },
  { name: 'EditHardwareItemModal', modal: EditHardwareItemModal, entityProp: 'hardwareItemToEdit', enter: true },
  { name: 'EditProductionModal', modal: EditProductionModal, entityProp: 'productionToEdit', enter: true, editOnly: true },
  { name: 'EditSoftwareLicenseModal', modal: EditSoftwareLicenseModal, entityProp: 'softwareLicenseToEdit', enter: true },
  { name: 'EditStudiosModal', modal: EditStudiosModal, entityProp: 'studioToEdit', enter: false },
  { name: 'EditTaskTypeModal', modal: EditTaskTypeModal, entityProp: 'taskTypeToEdit', enter: true }
]

// Zou saves these names as typed: an empty one would name nothing. The form
// keeps it and asks for one.
describe.each(modals)('modals/$name, empty name', ({ modal, entityProp, enter, editOnly }) => {
  let wrapper

  afterEach(() => wrapper.unmount())

  const nameInput = () => wrapper.find('input').element
  const clickButton = () => wrapper.findComponent(ModalFooter).vm.$emit('confirm')
  const pressEnter = () =>
    wrapper.findAllComponents(TextField).at(0).vm.$emit('enter')

  const triggers = [
    ['its button', clickButton],
    ...(enter ? [['Enter in the name', pressEnter]] : [])
  ]
  const entities = [
    ...(editOnly ? [] : [['a creation', creation]]),
    ['an edit', edit]
  ]
  const cases = triggers.flatMap(([triggerName, trigger]) =>
    entities.map(([entityName, entity]) => [triggerName, entityName, trigger, entity])
  )

  // The forms fill themselves when the page hands them an entity.
  const open = async entity => {
    wrapper = shallowMountWithI18n(modal, {
      attachTo: document.body,
      global: { plugins: [store], renderStubDefaultSlot: true, stubs: { TextField: false } },
      props: { active: false, [entityProp]: { id: 'other', name: 'Other', data: {} } }
    })
    await wrapper.setProps({ active: true, [entityProp]: entity })
    await nextTick()
  }

  test.each(cases)(
    'sends nothing on %s in %s and focuses the name',
    async (_, __, trigger, entity) => {
      await open(entity)
      await wrapper.find('input').setValue('   ')
      nameInput().blur()

      await trigger()

      expect(wrapper.emitted('confirm')).toBeUndefined()
      expect(document.activeElement).toBe(nameInput())
    }
  )

  test('sends a name without its surrounding spaces', async () => {
    await open(editOnly ? edit : creation)
    await wrapper.find('input').setValue('  Bush  ')

    await clickButton()
    await nextTick()

    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.emitted('confirm')[0][0].name).toBe('Bush')
  })
})
