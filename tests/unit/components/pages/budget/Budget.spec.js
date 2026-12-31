import { flushPromises } from '@vue/test-utils'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import Budget from '@/components/pages/budget/Budget.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'

import { mountEntityPage } from '../../../fixtures/entity-page'
import { buildRefusal } from '../../../fixtures/refusal'

const mountBudget = (
  budgets = [],
  { actions, getters, messages, stubs } = {}
) =>
  mountEntityPage(Budget, {
    listName: 'BudgetList',
    config: {
      globalProperties: { $socket: { on: vi.fn(), off: vi.fn() } }
    },
    getters: {
      currentProduction: {
        id: 'production-1',
        name: 'Production',
        start_date: '2026-01-01',
        end_date: '2026-03-31'
      },
      ...getters
    },
    actions: {
      loadProductionBudgets: () => budgets,
      loadProductionBudgetEntries: () => [],
      ...actions
    },
    messages,
    stubs: { PanelLayout: false, ...stubs }
  })

const header = wrapper => wrapper.findComponent({ name: 'BudgetHeader' })
const list = wrapper => wrapper.findComponent({ name: 'BudgetList' })

const buildBudgets = () => [
  { id: 'budget-2', name: 'Second', revision: 2, currency: 'EUR' },
  { id: 'budget-1', name: 'First', revision: 1, currency: 'EUR' }
]

// A save that waits for the test to answer it
const buildSave = () => {
  const save = vi.fn(
    () =>
      new Promise((resolve, reject) => Object.assign(save, { reject, resolve }))
  )
  return save
}

describe('Budget page', () => {
  test('lays its header, its list and its analytics out in panels', async () => {
    const { wrapper } = await mountBudget([
      { id: 'budget-1', name: 'First', revision: 1 }
    ])

    expect(header(wrapper.find('.filters-panel')).exists()).toBe(true)
    expect(list(wrapper.find('.list-panel')).exists()).toBe(true)
    expect(
      wrapper
        .find('.side-column')
        .findComponent({ name: 'BudgetAnalytics' })
        .exists()
    ).toBe(true)
    // the analytics are a drawer behind the handle of the layout, at every
    // width: beside the table they took a third of it
    expect(wrapper.find('.side-handle').exists()).toBe(true)
    expect(wrapper.find('.budget').classes()).toContain('always-drawer')
  })

  // on a phone the version and a funnel take the first line, the views
  // unfold under them
  test('folds the header of a budget on a phone', async () => {
    const { wrapper } = await mountBudget([
      { id: 'budget-1', name: 'First', revision: 1 }
    ])

    const panel = wrapper.find('.filters-panel')
    expect(panel.classes()).toContain('phone-fold')
    expect(panel.find('.phone-toggle').exists()).toBe(true)
  })

  // Without a budget the header is a message and a button: an empty list
  // panel under it would take the page.
  test('shows the header in place of the list without a budget', async () => {
    const { wrapper } = await mountBudget()

    expect(wrapper.find('.filters-panel').exists()).toBe(false)
    expect(header(wrapper.find('.list-panel')).exists()).toBe(true)
    expect(list(wrapper).exists()).toBe(false)
  })

  test.each([
    ['new', { id: null }, 'createProductionBudgetEntry'],
    ['edited', { id: 'entry-1' }, 'updateProductionBudgetEntry']
  ])('saves the months the form gives for a %s entry', async (_, entry, action) => {
    const { dispatched, wrapper } = await mountBudget([
      { id: 'budget-1', name: 'First', revision: 1 }
    ])
    const months = { months_duration: 3, start_date: '2026-01-01' }

    wrapper
      .findComponent({ name: 'EditBudgetEntryModal' })
      .vm.$emit('confirm', { ...entry, ...months })
    await flushPromises()

    expect(dispatched(action)[0][1].budgetEntry).toMatchObject(months)
  })

  test('shows the last month of a production that ends early in it', async () => {
    const { wrapper } = await mountBudget(
      [{ id: 'budget-1', name: 'First', revision: 1 }],
      {
        actions: {
          loadLinkedHardwareItems: () => ({}),
          loadLinkedSoftwareLicenses: () => ({}),
          loadProductionBudgetEntries: () => [
            {
              id: 'entry-1',
              department_id: 'department-1',
              daily_salary: 300,
              months_duration: 4,
              start_date: '2026-09-01'
            }
          ]
        },
        getters: {
          currentProduction: {
            id: 'production-1',
            name: 'Production',
            start_date: '2026-09-15',
            end_date: '2026-12-10'
          }
        },
        stubs: { BudgetList: false, BudgetPersonRow: false }
      }
    )

    expect(wrapper.find('.card-total').text()).toBe('24,000')
    expect(wrapper.findAll('.input-editor')).toHaveLength(4)
  })

  describe('amount of a month, typed in the table', () => {
    const buildEntry = fields => ({
      id: 'entry-1',
      department_id: 'department-1',
      person_id: 'person-1',
      daily_salary: 300,
      months_duration: 2,
      start_date: '2026-01-01',
      exceptions: { '2026-01': 5000 },
      ...fields
    })

    const mountTable = (save, entry = buildEntry()) =>
      mountBudget(buildBudgets(), {
        actions: {
          loadLinkedHardwareItems: () => ({}),
          loadLinkedSoftwareLicenses: () => ({}),
          loadProductionBudgetEntries: () => [entry],
          updateProductionBudgetEntry: save
        },
        getters: {
          personMap: new Map([['person-1', { id: 'person-1', full_name: 'Ada' }]])
        },
        messages: {
          budget: { new_hiring: 'New hiring' },
          main: { cell_save_error: '"{name}" not saved.' }
        },
        stubs: { BudgetList: false, BudgetPersonRow: false }
      })

    const amounts = wrapper =>
      wrapper.findAll('.input-editor').map(({ element }) => element.value)
    const total = wrapper => wrapper.find('.card-total').text()
    const typeAmount = (wrapper, index, amount) =>
      wrapper.findAll('.input-editor')[index].setValue(amount)
    const message = wrapper => wrapper.findComponent(ErrorText)

    beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
    afterEach(() => vi.restoreAllMocks())

    test('stays once saved', async () => {
      const sent = []
      // A copy: the page goes on changing the entry it gives.
      const { wrapper } = await mountTable(({ budgetEntry }) => {
        sent.push({ ...budgetEntry.exceptions })
      })
      expect(amounts(wrapper)).toEqual(['5000', '6000'])

      await typeAmount(wrapper, 1, '7000')
      await flushPromises()

      expect(sent).toEqual([{ '2026-01': 5000, '2026-02': 7000 }])
      expect(amounts(wrapper)).toEqual(['5000', '7000'])
      expect(message(wrapper).exists()).toBe(false)
    })

    test.each([
      ['typed', 1, '7000', '12,000'],
      ['cleared', 0, '', '12,000']
    ])('goes back once Zou refuses a %s one', async (_, index, amount, typedTotal) => {
      const save = buildSave()
      const { wrapper } = await mountTable(save)
      await typeAmount(wrapper, index, amount)
      expect(total(wrapper)).toBe(typedTotal)

      const refusal = buildRefusal(500)
      save.reject(refusal)
      await flushPromises()

      expect(amounts(wrapper)).toEqual(['5000', '6000'])
      expect(total(wrapper)).toBe('11,000')
      expect(message(wrapper).props('text')).toBe('"Ada" not saved.')
      expect(console.error.mock.calls).toEqual([[refusal]])
    })

    test.each([
      ['reject', '6000'],
      ['resolve', '7000']
    ])('goes back to the last one Zou took, after a %s then a refusal', async (end, amount) => {
      const saves = [buildSave(), buildSave()]
      const { wrapper } = await mountTable(entry =>
        saves.find(save => save.mock.calls.length === 0)(entry)
      )
      await typeAmount(wrapper, 1, '7000')
      await typeAmount(wrapper, 1, '8000')

      saves[0][end](buildRefusal())
      await flushPromises()
      expect(amounts(wrapper)).toEqual(['5000', '8000'])
      saves[1].reject(buildRefusal())
      await flushPromises()

      expect(amounts(wrapper)).toEqual(['5000', amount])
    })

    test('names an entry without a person as its row does', async () => {
      const { wrapper } = await mountTable(
        () => Promise.reject(buildRefusal()),
        buildEntry({ person_id: null })
      )

      await typeAmount(wrapper, 1, '7000')
      await flushPromises()

      expect(message(wrapper).props('text')).toBe('"New hiring" not saved.')
    })

    test('does not take the person for deleted along with the entry', async () => {
      const { wrapper } = await mountTable(() =>
        Promise.reject(buildRefusal(404))
      )

      await typeAmount(wrapper, 1, '7000')
      await flushPromises()

      expect(message(wrapper).props('text')).toBe('"Ada" not saved.')
    })

    // A click from the cell on Add an entry saves the amount first.
    test('leaves the form of an entry out of its save', async () => {
      const save = buildSave()
      const { wrapper } = await mountTable(save)
      await typeAmount(wrapper, 1, '7000')
      await list(wrapper).vm.$emit('add-budget-entry')
      const form = wrapper.findComponent({ name: 'EditBudgetEntryModal' })
      expect(form.props()).toMatchObject({ active: true, isLoading: false })

      save.reject(buildRefusal())
      await flushPromises()

      expect(form.props()).toMatchObject({ active: true, isError: false })
    })

    test('drops its message once another budget is shown', async () => {
      const { wrapper } = await mountTable(() => Promise.reject(buildRefusal()))
      await typeAmount(wrapper, 1, '7000')
      await flushPromises()
      expect(message(wrapper).exists()).toBe(true)

      await header(wrapper).vm.$emit(
        'change-budget',
        header(wrapper).props('budgetOptions')[1].value
      )
      await flushPromises()

      expect(message(wrapper).exists()).toBe(false)
    })
  })

  describe('forms', () => {
    const newBudget = { id: 'budget-3', name: 'Third', revision: 3 }
    const renamedBudget = { id: 'budget-2', name: 'Renamed', currency: 'EUR' }
    const entry = { id: 'entry-1', department_id: 'department-1' }
    const editBudget = wrapper => header(wrapper).vm.$emit('edit-budget')
    const addBudget = wrapper => header(wrapper).vm.$emit('new-version')
    const otherEntry = { ...entry, id: 'entry-2' }
    // The list builds its rows again when any entry changes.
    const editEntry = wrapper =>
      list(wrapper).vm.$emit('edit-budget-entry', { ...entry })
    const editOtherEntry = wrapper =>
      list(wrapper).vm.$emit('edit-budget-entry', otherEntry)
    const addEntry = wrapper => list(wrapper).vm.$emit('add-budget-entry')

    beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
    afterEach(() => vi.restoreAllMocks())

    describe.each([
      {
        action: 'updateProductionBudget',
        name: 'EditBudgetModal',
        form: renamedBudget,
        open: editBudget,
        openAnother: addBudget
      },
      {
        action: 'createProductionBudget',
        name: 'EditBudgetModal',
        form: { id: null, name: 'Third' },
        open: addBudget,
        openAnother: editBudget
      },
      {
        action: 'updateProductionBudgetEntry',
        name: 'EditBudgetEntryModal',
        form: entry,
        open: editEntry,
        openAnother: editOtherEntry
      },
      {
        action: 'createProductionBudgetEntry',
        name: 'EditBudgetEntryModal',
        form: { ...entry, id: null },
        open: addEntry,
        openAnother: addEntry
      }
    ])('$action', ({ action, form, name, open, openAnother }) => {
      const saveForm = async () => {
        const save = buildSave()
        const { wrapper } = await mountBudget(buildBudgets(), {
          actions: { [action]: save }
        })
        const modal = wrapper.findComponent({ name })
        await open(wrapper)
        await modal.vm.$emit('confirm', form)
        return { modal, save, wrapper }
      }

      test('closes once saved', async () => {
        const { modal, save } = await saveForm()
        expect(modal.props()).toMatchObject({ active: true, isLoading: true })

        save.resolve(newBudget)
        await flushPromises()

        expect(modal.props()).toMatchObject({ active: false, isLoading: false })
      })

      test('shows a failure, until it opens again', async () => {
        const { modal, save, wrapper } = await saveForm()

        save.reject(new Error('refused'))
        await flushPromises()

        expect(modal.props()).toMatchObject({
          active: true,
          isError: true,
          isLoading: false
        })

        await modal.vm.$emit('cancel')
        await open(wrapper)

        expect(modal.props()).toMatchObject({ active: true, isError: false })
      })

      test.each([
        ['resolve', newBudget],
        ['reject', new Error('refused')]
      ])('stays open on another item after a late %s', async (end, answer) => {
        const { modal, save, wrapper } = await saveForm()
        await modal.vm.$emit('cancel')
        expect(modal.props('active')).toBe(false)
        await openAnother(wrapper)

        save[end](answer)
        await flushPromises()

        expect(modal.props()).toMatchObject({
          active: true,
          isError: false,
          isLoading: false
        })
      })
    })

    describe.each([
      {
        action: 'updateProductionBudget',
        name: 'EditBudgetModal',
        form: renamedBudget,
        open: editBudget
      },
      {
        action: 'updateProductionBudgetEntry',
        name: 'EditBudgetEntryModal',
        form: entry,
        open: editEntry
      }
    ])('$action, opened again before the answer', ({ action, form, name, open }) => {
      const saveAndReopen = async () => {
        const save = buildSave()
        const { wrapper } = await mountBudget(buildBudgets(), {
          actions: { [action]: save }
        })
        const modal = wrapper.findComponent({ name })
        await open(wrapper)
        await modal.vm.$emit('confirm', form)
        await modal.vm.$emit('cancel')
        await open(wrapper)
        return { modal, save }
      }

      // Left open on the former values, the form would undo the save.
      test('closes on a success', async () => {
        const { modal, save } = await saveAndReopen()

        save.resolve()
        await flushPromises()

        expect(modal.props('active')).toBe(false)
      })

      test('shows a failure', async () => {
        const { modal, save } = await saveAndReopen()

        save.reject(new Error('refused'))
        await flushPromises()

        expect(modal.props()).toMatchObject({ active: true, isError: true })
      })
    })

    test('gives a new name to the budget saved, not to the one shown since', async () => {
      const save = buildSave()
      const budgets = buildBudgets()
      const { wrapper } = await mountBudget(budgets, {
        actions: { updateProductionBudget: save }
      })
      const modal = wrapper.findComponent({ name: 'EditBudgetModal' })
      await editBudget(wrapper)
      await modal.vm.$emit('confirm', renamedBudget)
      await modal.vm.$emit('cancel')
      await header(wrapper).vm.$emit(
        'change-budget',
        header(wrapper).props('budgetOptions')[1].value
      )

      save.resolve()
      await flushPromises()

      expect(
        header(wrapper)
          .props('budgetOptions')
          .map(({ label }) => label)
      ).toEqual(['v2 - Renamed', 'v1 - First'])
    })

    test('saves the budget its form opened on, once a late new one is shown', async () => {
      const save = buildSave()
      const { dispatched, wrapper } = await mountBudget(buildBudgets(), {
        actions: { createProductionBudget: save }
      })
      const modal = wrapper.findComponent({ name: 'EditBudgetModal' })
      await addBudget(wrapper)
      await modal.vm.$emit('confirm', { id: null, name: 'Third' })
      await modal.vm.$emit('cancel')
      await editBudget(wrapper)
      save.resolve(newBudget)
      await flushPromises()
      expect(header(wrapper).props('budget').id).toBe('budget-3')

      await modal.vm.$emit('confirm', renamedBudget)

      expect(dispatched('updateProductionBudget')[0][1].budget).toEqual(
        renamedBudget
      )
    })

    test('opens on the name of the budget, not on a canceled one', async () => {
      const { wrapper } = await mountBudget(buildBudgets(), {
        stubs: { BaseModal: false, EditBudgetModal: false }
      })
      const modal = wrapper.findComponent({ name: 'EditBudgetModal' })
      const name = () => modal.findComponent({ name: 'TextField' })
      await editBudget(wrapper)
      expect(name().props('modelValue')).toBe('Second')

      await name().vm.$emit('update:modelValue', 'Canceled')
      await modal.vm.$emit('cancel')
      await editBudget(wrapper)

      expect(name().props('modelValue')).toBe('Second')
    })
  })
})
