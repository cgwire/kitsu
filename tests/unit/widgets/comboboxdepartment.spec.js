import { createStore } from 'vuex'
import { describe, expect, it } from 'vitest'

import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

const departments = [
  { id: 'dep-1', name: 'Animation', color: '#111' },
  { id: 'dep-2', name: 'Lighting', color: '#222' },
  { id: 'dep-3', name: 'Rigging', color: '#333' }
]

const mountCombobox = ({ props = {}, getters = {} } = {}) => {
  const store = createStore({
    strict: true,
    getters: {
      departmentMap: () => new Map(departments.map(d => [d.id, d])),
      departments: () => departments,
      isCurrentUserManager: () => false,
      isCurrentUserSupervisor: () => true,
      user: () => ({ id: 'user-1', departments: ['dep-1'] }),
      ...getters
    }
  })
  return shallowMountWithI18n(ComboboxDepartment, {
    props: { displayAllAndMyDepartments: true, ...props },
    global: { plugins: [store] }
  })
}

const listedIds = wrapper => wrapper.vm.departmentList.map(({ id }) => id)

describe('ComboboxDepartment', () => {
  it('names the combobox by its label', () => {
    const labeled = mountCombobox({ props: { label: 'Department' } })
    const unlabeled = mountCombobox()

    const labelId = labeled.find('label').attributes('id')
    expect(labelId).toBeTruthy()
    expect(
      labeled.find('[role="combobox"]').attributes('aria-labelledby')
    ).toBe(labelId)
    expect(
      unlabeled.find('[role="combobox"]').attributes('aria-labelledby')
    ).toBeUndefined()
    labeled.unmount()
    unlabeled.unmount()
  })

  // The page filters show no label next to the picker.
  it('names the combobox without a label', () => {
    const named = mountCombobox({ props: { ariaLabel: 'Department' } })
    const unnamed = mountCombobox()

    expect(named.find('[role="combobox"]').attributes('aria-label')).toBe(
      'Department'
    )
    expect(
      unnamed.find('[role="combobox"]').attributes('aria-label')
    ).toBeUndefined()
    named.unmount()
    unnamed.unmount()
  })

  // "Tous les départements" needs 219px, "Todos los departamentos" 235px
  it('widens past its width for a longer label, its list at least as much', async () => {
    const wrapper = mountCombobox({ props: { width: 200 } })

    const combo = wrapper.find('.department-combo').element
    expect(combo.style.minWidth).toBe('200px')
    expect(combo.style.width).toBe('')
    await wrapper.find('[role="combobox"]').trigger('click')
    const list = wrapper.find('[role="listbox"]').element
    expect(list.style.minWidth).toBe('calc(100% + 2px)')
    expect(list.style.width).toBe('')
    wrapper.unmount()
  })

  describe('with displayAllAndMyDepartments', () => {
    it('lists my departments, all of them and every department', () => {
      const wrapper = mountCombobox()

      expect(listedIds(wrapper)).toEqual([
        'MY_DEPARTMENTS',
        'ALL',
        'dep-1',
        'dep-2',
        'dep-3'
      ])
      wrapper.unmount()
    })

    it('restricts a user to their departments with myDepartmentsOnly', () => {
      const wrapper = mountCombobox({ props: { myDepartmentsOnly: true } })

      expect(listedIds(wrapper)).toEqual(['MY_DEPARTMENTS', 'dep-1'])
      wrapper.unmount()
    })

    // The page decides the scope: a global manager supervising the selected
    // production is restricted like a supervisor.
    it('restricts a manager too when the page asks', () => {
      const wrapper = mountCombobox({
        props: { myDepartmentsOnly: true },
        getters: {
          isCurrentUserManager: () => true,
          isCurrentUserSupervisor: () => false
        }
      })

      expect(listedIds(wrapper)).toEqual(['MY_DEPARTMENTS', 'dep-1'])
      wrapper.unmount()
    })

    it('keeps every department for a supervisor attached to none', () => {
      const wrapper = mountCombobox({
        props: { myDepartmentsOnly: true },
        getters: { user: () => ({ id: 'user-1', departments: [] }) }
      })

      expect(listedIds(wrapper)).toEqual(['ALL', 'dep-1', 'dep-2', 'dep-3'])
      wrapper.unmount()
    })
  })
})
