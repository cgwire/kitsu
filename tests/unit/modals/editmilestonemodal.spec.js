import { mount } from '@vue/test-utils'
import moment from 'moment'
import { createI18n } from 'vue-i18n'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

const departments = [
  { id: 'dep-1', name: 'Animation', color: '#ff0000', archived: false },
  { id: 'dep-2', name: 'Lighting', color: '#00ff00', archived: false }
]
vi.mock('vuex', () => ({
  useStore: () => ({
    getters: {
      departments,
      departmentMap: new Map(departments.map(dep => [dep.id, dep])),
      dateFormat: 'DD/MM/YYYY',
      isCurrentUserManager: true,
      isCurrentUserSupervisor: false,
      user: { departments: [] }
    }
  })
}))

import BaseModal from '@/components/modals/BaseModal.vue'
import EditMilestoneModal from '@/components/modals/EditMilestoneModal.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import TextField from '@/components/widgets/TextField.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {
    en: {
      schedule: {
        milestone: {
          add_milestone: 'Add a milestone on {date}',
          edit_milestone: 'Edit the milestone on {date}'
        }
      }
    }
  },
  missingWarn: false,
  fallbackWarn: false
})

const openModal = async (milestone = {}) => {
  const wrapper = mount(EditMilestoneModal, {
    global: { plugins: [i18n] },
    props: { milestoneToEdit: { date: moment('2026-11-02'), ...milestone } }
  })
  await wrapper.setProps({ active: true })
  return wrapper
}

const pressEnterInName = wrapper =>
  wrapper.findComponent(TextField).vm.$emit('enter')

describe('modals/EditMilestoneModal', () => {
  it('names the day of the milestone in the date format of the user', async () => {
    const wrapper = await openModal()
    const title = () => wrapper.findComponent(BaseModal).props('title')
    expect(title()).toBe('Add a milestone on 02/11/2026')
    await wrapper.setProps({
      milestoneToEdit: { id: 'm-1', date: moment('2026-11-02'), name: 'Kickoff' }
    })
    expect(title()).toBe('Edit the milestone on 02/11/2026')
    wrapper.unmount()
  })

  // The name field confirms on Enter, past the grayed confirm button.
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('does not confirm on Enter without a name', async () => {
    const wrapper = await openModal()

    pressEnterInName(wrapper)

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('confirms on Enter once named', async () => {
    const wrapper = await openModal()

    await wrapper.find('input').setValue('Animatic')
    pressEnterInName(wrapper)

    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      name: 'Animatic'
    })
  })

  it('keeps the department of the milestone', async () => {
    const wrapper = await openModal({
      id: 'm1',
      name: 'Animation lock',
      department_id: 'dep-1'
    })

    expect(wrapper.findComponent(ComboboxDepartment).props('modelValue')).toBe(
      'dep-1'
    )
    pressEnterInName(wrapper)

    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      department_id: 'dep-1'
    })
  })

  it('links the milestone to the picked department', async () => {
    const wrapper = await openModal({ name: 'Lighting review' })

    expect(wrapper.findComponent(ComboboxDepartment).props('modelValue')).toBe(
      null
    )
    wrapper.findComponent(ComboboxDepartment).vm.$emit(
      'update:model-value',
      'dep-2'
    )
    pressEnterInName(wrapper)

    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      department_id: 'dep-2'
    })
  })
})
