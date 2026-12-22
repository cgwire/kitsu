import { shallowMount } from '@vue/test-utils'

import BudgetHeader from '@/components/pages/budget/BudgetHeader.vue'

describe('BudgetHeader', () => {
  // the hooks of the phone header: the version leads the first line, the
  // two views fold under it, and read-only hides what changes the budget
  it('marks the version and the editing buttons for a phone', () => {
    const wrapper = shallowMount(BudgetHeader, {
      props: {
        budget: { id: 'budget-1', name: 'First', revision: 1 },
        budgetOptions: [{ label: 'First', value: 'budget-1' }],
        isErrorExpenses: false
      },
      global: { mocks: { $t: key => key } }
    })

    expect(wrapper.find('.budget-actions').classes()).toContain('phone-row')
    expect(wrapper.findAll('.phone-lead')).toHaveLength(1)
    expect(wrapper.find('.selected-budget').classes()).toContain('phone-lead')
    expect(
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .filter(button => button.element.closest('.is-hidden-mobile'))
        .map(button => button.props('icon'))
    ).toEqual(['pencil', 'trash', 'export', 'plus'])
  })

  // Wrapped one at a time, the export stayed behind on the first line.
  it('groups the export and the new version, hidden on a phone', () => {
    const wrapper = shallowMount(BudgetHeader, {
      props: {
        budget: { id: 'budget-1', name: 'First', revision: 1 },
        budgetOptions: [{ label: 'First', value: 'budget-1' }],
        isErrorExpenses: false
      },
      global: { mocks: { $t: key => key } }
    })
    const group = wrapper.find('.budget-actions > .end-actions')

    expect(group.classes()).toContain('is-hidden-mobile')
    expect(
      group
        .findAllComponents({ name: 'ButtonSimple' })
        .map(button => button.props('icon'))
    ).toEqual(['export', 'plus'])
  })

  // The skeleton has the row of the real header: the version, its two
  // icons, the two views, then the export and the new version on the right.
  it('draws its controls while the budgets load', () => {
    const wrapper = shallowMount(BudgetHeader, {
      props: { budgetOptions: [], isErrorExpenses: false, isLoading: true },
      global: { mocks: { $t: key => key } }
    })
    const row = wrapper.find('.budget-actions[aria-hidden="true"]')

    expect(
      row.findAll('.skeleton-block').map(block => block.classes().at(-1))
    ).toEqual(['version', 'icon', 'icon', 'view', 'view', 'icon', 'view'])
    expect(wrapper.findComponent({ name: 'ButtonSimple' }).exists()).toBe(false)
  })

  it('hides the creation of the first budget on a phone', () => {
    const wrapper = shallowMount(BudgetHeader, {
      props: { budget: {}, budgetOptions: [], isErrorExpenses: false },
      global: {
        mocks: { $t: key => key },
        stubs: { EmptySection: false }
      }
    })

    expect(
      wrapper.findComponent({ name: 'ButtonSimple' }).classes()
    ).toContain('is-hidden-mobile')
  })
})
