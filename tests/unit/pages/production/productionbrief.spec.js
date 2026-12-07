import { mount } from '@vue/test-utils'
import { createStore } from 'vuex'

import ProductionBrief from '@/components/pages/production/ProductionBrief.vue'

describe('ProductionBrief', () => {
  let editProduction, wrapper

  afterEach(() => {
    wrapper.unmount()
  })

  const editBrief = async text => {
    editProduction = vi.fn()
    const store = createStore({
      getters: {
        currentProduction: () => ({ id: 'production-1', description: 'Old' }),
        isCurrentUserProductionManager: () => true
      },
      actions: { editProduction }
    })
    wrapper = mount(ProductionBrief, {
      attachTo: document.body,
      global: { plugins: [store] }
    })
    await wrapper.find('.box').trigger('dblclick')
    const textarea = wrapper.find('textarea')
    await textarea.setValue(text)
    return textarea
  }

  // Read on keydown: Safari and Firefox on macOS fire no keyup for a key
  // pressed while Cmd is held. Once with both keys held.
  test.each([
    ['Ctrl+Enter', { ctrlKey: true }],
    ['Cmd+Enter', { metaKey: true }],
    ['Ctrl+Cmd+Enter', { ctrlKey: true, metaKey: true }]
  ])('saves the brief on %s', async (_, modifiers) => {
    const textarea = await editBrief('New brief')

    await textarea.trigger('keydown', { key: 'Enter', ...modifiers })

    expect(editProduction).toHaveBeenCalledTimes(1)
    expect(editProduction.mock.calls[0][1]).toEqual({
      id: 'production-1',
      description: 'New brief'
    })
  })

  test('keeps editing on Enter alone, which starts a new line', async () => {
    const textarea = await editBrief('New brief')

    await textarea.trigger('keydown', { key: 'Enter' })

    expect(editProduction).not.toHaveBeenCalled()
    expect(wrapper.find('textarea').exists()).toBe(true)
  })
})
