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
        .filter(button => button.classes().includes('is-hidden-mobile'))
        .map(button => button.props('icon'))
    ).toEqual(['pencil', 'trash', 'export', 'plus'])
  })

  it('hides the creation of the first budget on a phone', () => {
    const wrapper = shallowMount(BudgetHeader, {
      props: { budget: {}, budgetOptions: [], isErrorExpenses: false },
      global: { mocks: { $t: key => key } }
    })

    expect(wrapper.find('.create-budget-button').classes()).toContain(
      'is-hidden-mobile'
    )
  })
})
