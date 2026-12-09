import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import ProductionBrief from '@/components/pages/production/ProductionBrief.vue'

describe('ProductionBrief', () => {
  let editProduction, wrapper

  afterEach(() => {
    wrapper.unmount()
  })

  const mountBrief = ({ isManager = true } = {}) => {
    editProduction = vi.fn()
    const store = createStore({
      state: {
        production: { id: 'production-1', description: 'Old' }
      },
      getters: {
        currentProduction: state => state.production,
        isCurrentUserProductionManager: () => isManager
      },
      mutations: {
        showProduction: (state, production) => {
          state.production = production
        },
        updateProduction: (state, data) => {
          Object.assign(state.production, data)
        }
      },
      actions: { editProduction }
    })
    wrapper = mount(ProductionBrief, {
      attachTo: document.body,
      global: { plugins: [store] }
    })
    return store
  }

  const editBrief = async text => {
    mountBrief()
    await wrapper.find('.edit-button').trigger('click')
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

  // The Save button is disabled while the brief saves.
  test('sends nothing on Ctrl+Enter while the brief saves', async () => {
    const textarea = await editBrief('New brief')
    let finish
    editProduction.mockReturnValue(
      new Promise(resolve => {
        finish = resolve
      })
    )

    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })

    expect(wrapper.find('button.is-primary').element.disabled).toBe(true)
    expect(editProduction).toHaveBeenCalledTimes(1)
    finish()
    await flushPromises()
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  // The editor stays editable while the brief saves.
  test('keeps the text typed while the brief saves, to save it next', async () => {
    const textarea = await editBrief('First draft')
    let finish
    editProduction.mockReturnValue(
      new Promise(resolve => {
        finish = resolve
      })
    )
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await textarea.setValue('First draft, and more')

    finish()
    await flushPromises()

    expect(wrapper.find('textarea').element.value).toBe('First draft, and more')
    await wrapper.find('textarea').trigger('keydown', {
      key: 'Enter',
      ctrlKey: true
    })
    expect(editProduction.mock.calls.map(call => call[1].description)).toEqual([
      'First draft',
      'First draft, and more'
    ])
  })

  test('drops the error of a failed save once the next one succeeds', async () => {
    const textarea = await editBrief('First draft')
    editProduction.mockRejectedValueOnce(new Error('Server error'))
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await flushPromises()
    expect(wrapper.find('.error').exists()).toBe(true)
    let finish
    editProduction.mockReturnValueOnce(
      new Promise(resolve => {
        finish = resolve
      })
    )
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await textarea.setValue('First draft, and more')

    finish()
    await flushPromises()

    expect(wrapper.find('textarea').exists()).toBe(true)
    expect(wrapper.find('.error').exists()).toBe(false)
  })

  test('opens the editor from its Edit button', async () => {
    mountBrief()

    await wrapper.find('.edit-button').trigger('click')

    expect(wrapper.find('textarea').element.value).toBe('Old')
  })

  // The brief page is open to the whole team, its edit to the managers.
  test('offers no edit to a user who cannot edit the brief', async () => {
    mountBrief({ isManager: false })

    expect(wrapper.find('.edit-button').exists()).toBe(false)
  })

  // A double click selects a word to copy it, a double tap zooms on a phone.
  test('opens no editor on a double click on the brief', async () => {
    mountBrief()

    await wrapper.find('.box').trigger('dblclick')

    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  test('puts the caret in the editor when it opens', async () => {
    await editBrief('New brief')

    expect(document.activeElement).toBe(wrapper.find('textarea').element)
  })

  const pressEditor = detail => {
    const event = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      detail
    })
    wrapper.find('textarea').element.dispatchEvent(event)
    return event
  }

  // The editor takes the place of the Edit button.
  test('selects nothing on the second click of a double click on Edit', async () => {
    mountBrief()
    await wrapper.find('.edit-button').trigger('click')

    expect(pressEditor(2).defaultPrevented).toBe(true)
    expect(pressEditor(3).defaultPrevented).toBe(true)
  })

  test('selects nothing on a double click on Edit after an edit', async () => {
    await editBrief('New brief')
    pressEditor(1)
    await wrapper.find('.cancel-button').trigger('click')

    await wrapper.find('.edit-button').trigger('click')

    expect(pressEditor(2).defaultPrevented).toBe(true)
  })

  test('keeps a double click made in the editor', async () => {
    await editBrief('New brief')

    expect(pressEditor(1).defaultPrevented).toBe(false)
    expect(pressEditor(2).defaultPrevented).toBe(false)
  })

  // A mousedown sent by a script has no click count.
  test('keeps a press in the editor that carries no click count', async () => {
    await editBrief('New brief')

    expect(pressEditor(0).defaultPrevented).toBe(false)
  })

  test('drops an edit on Cancel, without saving it', async () => {
    await editBrief('New brief')

    await wrapper.find('.cancel-button').trigger('click')

    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(editProduction).not.toHaveBeenCalled()
    await wrapper.find('.edit-button').trigger('click')
    expect(wrapper.find('textarea').element.value).toBe('Old')
  })

  // The page stays mounted when the top bar switches the production.
  test('edits the brief of the production shown', async () => {
    const store = mountBrief()
    store.commit('showProduction', { id: 'production-2', description: 'Next' })
    await nextTick()

    await wrapper.find('.edit-button').trigger('click')

    expect(wrapper.find('textarea').element.value).toBe('Next')
  })

  // Its Save would write the brief of the previous production into this one.
  // The focus stays on the top bar.
  test('closes the editor when the top bar switches the production', async () => {
    const store = mountBrief()
    await wrapper.find('.edit-button').trigger('click')
    await wrapper.find('textarea').setValue('Brief of the first production')

    store.commit('showProduction', { id: 'production-2', description: 'Next' })
    await flushPromises()

    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(document.activeElement).not.toBe(
      wrapper.find('.edit-button').element
    )
  })

  test('closes the editor when the production changes, its brief unchanged', async () => {
    const store = mountBrief()
    await wrapper.find('.edit-button').trigger('click')

    store.commit('showProduction', { id: 'production-2', description: 'Old' })
    await flushPromises()

    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  // Like an update of another of its fields, from another user.
  test('keeps the editor open when the production shown is updated', async () => {
    const store = mountBrief()
    await wrapper.find('.edit-button').trigger('click')
    await wrapper.find('textarea').setValue('New brief')

    store.commit('updateProduction', { name: 'Renamed' })
    await flushPromises()

    expect(wrapper.find('textarea').element.value).toBe('New brief')
  })

  // A save still running when the top bar switches the production belongs to
  // the production left behind.
  const saveThenSwitch = async () => {
    const store = mountBrief()
    let answer
    editProduction.mockReturnValue(
      new Promise((resolve, reject) => {
        answer = { resolve, reject }
      })
    )
    await wrapper.find('.edit-button').trigger('click')
    const textarea = wrapper.find('textarea')
    await textarea.setValue('Brief of the first production')
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    store.commit('showProduction', { id: 'production-2', description: 'Next' })
    await flushPromises()
    return { answer, store }
  }

  test('keeps the editor of the next production when the save ends', async () => {
    const { answer } = await saveThenSwitch()
    await wrapper.find('.edit-button').trigger('click')
    await wrapper.find('textarea').setValue('Brief of the next production')

    expect(wrapper.find('button.is-primary').element.disabled).toBe(false)
    answer.resolve()
    await flushPromises()

    expect(wrapper.find('textarea').element.value).toBe(
      'Brief of the next production'
    )
  })

  test('keeps the save of the next production running when that save ends', async () => {
    const { answer } = await saveThenSwitch()
    await wrapper.find('.edit-button').trigger('click')
    const textarea = wrapper.find('textarea')
    await textarea.setValue('Brief of the next production')
    editProduction.mockReturnValue(new Promise(() => {}))
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })

    answer.resolve()
    await flushPromises()

    expect(wrapper.find('button.is-primary').element.disabled).toBe(true)
  })

  // Until it ends, the store holds the brief it replaces.
  test('waits for that save to edit its brief again', async () => {
    const { answer, store } = await saveThenSwitch()
    store.commit('showProduction', { id: 'production-1', description: 'Old' })
    await flushPromises()

    expect(wrapper.find('.edit-button').element.disabled).toBe(true)
    store.commit('updateProduction', {
      description: 'Brief of the first production'
    })
    answer.resolve()
    await flushPromises()

    expect(wrapper.find('.edit-button').element.disabled).toBe(false)
    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(document.activeElement).not.toBe(
      wrapper.find('.edit-button').element
    )
  })

  test('shows the failure of that save in no editor', async () => {
    const { answer } = await saveThenSwitch()
    await wrapper.find('.edit-button').trigger('click')

    answer.reject(new Error('Server error'))
    await flushPromises()

    expect(wrapper.find('textarea').exists()).toBe(true)
    expect(wrapper.find('.error').exists()).toBe(false)
  })

  test('leaves the focus on the top bar when that save ends', async () => {
    const { answer } = await saveThenSwitch()
    const topBarField = document.createElement('input')
    document.body.appendChild(topBarField)
    onTestFinished(() => topBarField.remove())
    topBarField.focus()

    answer.resolve()
    await flushPromises()

    expect(document.activeElement).toBe(topBarField)
  })

  test('keeps Cancel disabled while the brief saves', async () => {
    const textarea = await editBrief('New brief')
    let finish
    editProduction.mockReturnValue(
      new Promise(resolve => {
        finish = resolve
      })
    )

    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })

    expect(wrapper.find('.cancel-button').element.disabled).toBe(true)
    finish()
    await flushPromises()
  })

  test('clears a save error when the editor opens again', async () => {
    const textarea = await editBrief('New brief')
    editProduction.mockRejectedValue(new Error('Server error'))
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await flushPromises()
    expect(wrapper.find('.error').exists()).toBe(true)

    await wrapper.find('.cancel-button').trigger('click')
    await wrapper.find('.edit-button').trigger('click')

    expect(wrapper.find('.error').exists()).toBe(false)
  })

  test.each([
    ['Cancel', () => wrapper.find('.cancel-button').trigger('click')],
    [
      'a save',
      () =>
        wrapper.find('textarea').trigger('keydown', {
          key: 'Enter',
          ctrlKey: true
        })
    ],
    // Safari and Firefox on macOS give no focus to a clicked button.
    [
      'a click on Save that leaves the focus on the page',
      () => {
        document.activeElement.blur()
        return wrapper.find('button.is-primary').trigger('click')
      }
    ]
  ])('gives the focus back to the Edit button after %s', async (_, close) => {
    await editBrief('New brief')

    await close()
    await flushPromises()

    expect(document.activeElement).toBe(wrapper.find('.edit-button').element)
  })

  test('leaves the focus where it went while the brief saved', async () => {
    const textarea = await editBrief('New brief')
    let finish
    editProduction.mockReturnValue(
      new Promise(resolve => {
        finish = resolve
      })
    )
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    const searchField = document.createElement('input')
    document.body.appendChild(searchField)
    onTestFinished(() => searchField.remove())
    searchField.focus()

    finish()
    await flushPromises()

    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(document.activeElement).toBe(searchField)
  })

  test('keeps editing on Enter alone, which starts a new line', async () => {
    const textarea = await editBrief('New brief')

    await textarea.trigger('keydown', { key: 'Enter' })

    expect(editProduction).not.toHaveBeenCalled()
    expect(wrapper.find('textarea').exists()).toBe(true)
  })
})
