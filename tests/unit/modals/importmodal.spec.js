import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'

import ImportModal from '@/components/modals/ImportModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {},
  missingWarn: false,
  fallbackWarn: false
})

const mountModal = ({ props = {}, reset = vi.fn(), attachTo } = {}) =>
  mount(ImportModal, {
    attachTo,
    props: { active: true, ...props },
    global: {
      plugins: [i18n],
      stubs: {
        FileUploadZone: {
          name: 'FileUploadZone',
          template: '<div />',
          methods: { reset }
        }
      }
    }
  })

describe('ImportModal', () => {
  // The browser fires no change event for the file its picker still holds:
  // after a file that could not be read, picking it again did nothing.
  test('clears the picker once a file is picked', async () => {
    const reset = vi.fn()
    const wrapper = mountModal({ reset })
    const formData = new FormData()

    await wrapper
      .findComponent({ name: 'FileUploadZone' })
      .vm.$emit('fileselected', formData)

    expect(reset).toHaveBeenCalledOnce()
    expect(wrapper.emitted('confirm')).toEqual([[formData, 'file']])
  })

  test('says that the file could not be read', () => {
    const wrapper = mountModal({ props: { isError: true } })

    expect(wrapper.findComponent(ModalFooter).props()).toMatchObject({
      isError: true,
      errorText: 'main.csv.error_read'
    })
  })

  // Picked again, an empty file fails the same way: asking for it again led
  // nowhere.
  test.each([
    ['could not be read', ['Name;Type'], 'main.csv.error_read'],
    ['is empty', [], 'main.csv.error_empty']
  ])('says that a picked file %s', async (name, content, errorText) => {
    const wrapper = mountModal()
    const formData = new FormData()
    formData.append('file', new File(content, 'import.csv'))

    await wrapper
      .findComponent({ name: 'FileUploadZone' })
      .vm.$emit('fileselected', formData)
    await wrapper.setProps({ isError: true })

    expect(wrapper.findComponent(ModalFooter).props('errorText')).toBe(
      errorText
    )
  })

  // Read again, the picked file fails the same way: only another pick can
  // work.
  test('disables the preview of a file that could not be read', async () => {
    const wrapper = mountModal()
    const formData = new FormData()
    formData.append('file', new File(['Name;Type'], 'import.csv'))
    const footer = () => wrapper.findComponent(ModalFooter)

    await wrapper
      .findComponent({ name: 'FileUploadZone' })
      .vm.$emit('fileselected', formData)
    await wrapper.setProps({ isError: true })
    expect(footer().props('isDisabled')).toBe(true)

    await wrapper.findAll('.tabs a')[1].trigger('click')
    await wrapper.find('textarea').setValue('Name;Type')
    expect(footer().props('isDisabled')).toBe(false)
  })

  // Opened to paste data, the tab leaves no step before typing.
  test.each([
    ['a click', tab => tab.trigger('click')],
    ['the Enter key', tab => tab.trigger('keydown', { key: 'Enter' })]
  ])('focuses the paste area once its tab opens by %s', async (name, open) => {
    const wrapper = mountModal({ attachTo: document.body })

    await open(wrapper.findAll('.tabs a')[1])
    await flushPromises()

    expect(document.activeElement).toBe(wrapper.find('textarea').element)
    wrapper.unmount()
  })

  // Enter alone goes to a new line of the data.
  test.each([['ctrlKey'], ['metaKey']])(
    'previews the pasted data on Enter with %s',
    async modifier => {
      const wrapper = mountModal()
      await wrapper.findAll('.tabs a')[1].trigger('click')
      const pasteArea = wrapper.find('textarea')

      await pasteArea.trigger('keydown', { key: 'Enter' })
      expect(wrapper.emitted('confirm')).toBeUndefined()

      await pasteArea.setValue('Name;Type')
      await pasteArea.trigger('keydown', { key: 'Enter', [modifier]: true })
      expect(wrapper.emitted('confirm')).toEqual([['Name;Type', 'text']])
    }
  )

  test('previews nothing from an empty paste area or while loading', async () => {
    const wrapper = mountModal()
    await wrapper.findAll('.tabs a')[1].trigger('click')
    const pasteArea = wrapper.find('textarea')

    await pasteArea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await pasteArea.setValue('Name;Type')
    await wrapper.setProps({ isLoading: true })
    await pasteArea.trigger('keydown', { key: 'Enter', ctrlKey: true })

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  // Back from their preview, pasted data are edited, not pasted again.
  describe('opened on pasted data', () => {
    const shown = wrapper => ({
      tab: wrapper.find('.tabs li.is-active').text(),
      data: wrapper.find('textarea').element.value,
      isFocused:
        document.activeElement === wrapper.find('textarea').element
    })

    test('shows them in their tab, ready to edit', async () => {
      const wrapper = mountModal({
        props: { pastedData: 'Name;Type' },
        attachTo: document.body
      })
      await flushPromises()

      expect(shown(wrapper)).toEqual({
        tab: 'main.csv.tab_paste_code',
        data: 'Name;Type',
        isFocused: true
      })
      wrapper.unmount()
    })

    test('shows them again each time it opens, until they are gone', async () => {
      const wrapper = mountModal({
        props: { active: false },
        attachTo: document.body
      })

      await wrapper.setProps({ pastedData: 'Name;Type', active: true })
      await flushPromises()

      expect(shown(wrapper)).toEqual({
        tab: 'main.csv.tab_paste_code',
        data: 'Name;Type',
        isFocused: true
      })

      await wrapper.setProps({ active: false })
      wrapper.vm.reset()
      await wrapper.setProps({ active: true })
      await flushPromises()

      expect(shown(wrapper).data).toBe('Name;Type')

      await wrapper.setProps({ active: false, pastedData: '' })
      await wrapper.setProps({ active: true })

      expect(shown(wrapper)).toMatchObject({
        tab: 'main.csv.tab_select_file',
        data: ''
      })
      wrapper.unmount()
    })
  })
})
