import { flushPromises, shallowMount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import FileUploadZone from '@/components/widgets/FileUploadZone.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

const mountModal = (props = {}) =>
  shallowMount(AddPreviewModal, { props: { active: true, ...props } })

const selectFile = async wrapper => {
  const form = new FormData()
  form.append('file', new File(['x'], 'concept.png', { type: 'image/png' }))
  wrapper.findComponent(FileUploadZone).vm.$emit('fileselected', [form])
  await flushPromises()
  return form
}

describe('modals/AddPreviewModal', () => {
  beforeEach(() => {
    window.URL.createObjectURL = vi.fn(() => 'blob:fake')
  })

  it('does not confirm while no file is selected', async () => {
    const wrapper = mountModal()

    await wrapper.find('a.button').trigger('click')
    await wrapper.find('a.button').trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('takes the confirm out of the tab order while no file is selected', async () => {
    const wrapper = mountModal()
    const confirm = wrapper.find('a.button')

    expect(confirm.attributes('aria-disabled')).toBe('true')
    expect(confirm.attributes('tabindex')).toBe('-1')

    await selectFile(wrapper)

    expect(confirm.attributes('aria-disabled')).toBe('false')
    expect(confirm.attributes('tabindex')).toBe('0')
  })

  it('confirms with the selected files', async () => {
    const wrapper = mountModal()
    const form = await selectFile(wrapper)

    await wrapper.find('a.button').trigger('click')

    expect(wrapper.emitted('confirm')[0]).toEqual([[form]])
  })

  it('does not confirm again while the files upload', async () => {
    const wrapper = mountModal()
    await selectFile(wrapper)
    await wrapper.setProps({ isLoading: true })

    await wrapper.find('a.button').trigger('keydown', { key: 'Enter' })
    await wrapper.find('a.button').trigger('keydown', { key: ' ' })

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('translates the title of the selected files', async () => {
    const wrapper = mountModal()
    await selectFile(wrapper)

    expect(wrapper.find('h3').text()).toBe('comments.selected_files')
  })

  // Zou names no file in its refusal: the page hands the name over.
  it('names the file Zou cannot read as a picture', () => {
    const wrapper = shallowMountWithI18n(AddPreviewModal, {
      props: { active: true, unreadablePictureName: 'sh010-alt.png' }
    })

    expect(wrapper.find('.error').text()).toBe(
      '"sh010-alt.png" could not be read as a picture.'
    )
  })

  // A drop or a paste skips the filter of the picker, and Zou refuses such a
  // file only once the revision entry is out.
  describe('file of a format Zou does not take', () => {
    const fileForm = name => {
      const form = new FormData()
      form.append('file', new File(['x'], name))
      return form
    }

    const unsupportedError = name =>
      `"${name}" cannot be added: its file format is not supported.`

    const pick = async (wrapper, forms) => {
      wrapper.findComponent(FileUploadZone).vm.$emit('fileselected', forms)
      await flushPromises()
    }

    const selectedNames = wrapper =>
      wrapper
        .findAll('.preview-name')
        .map(p => p.text().replace(/x$/, '').trim())

    const errorTexts = wrapper => wrapper.findAll('.error').map(e => e.text())

    it('keeps it out of the selection and names it', async () => {
      const wrapper = shallowMountWithI18n(AddPreviewModal, {
        props: { active: true }
      })

      await pick(wrapper, [fileForm('sh010.PNG'), fileForm('SWT.tpl.7z')])

      expect(selectedNames(wrapper)).toEqual(['sh010.PNG'])
      const [forms] = wrapper.emitted('fileselected').at(-1)
      expect(forms.map(form => form.get('file').name)).toEqual(['sh010.PNG'])
      expect(errorTexts(wrapper)).toEqual([unsupportedError('SWT.tpl.7z')])
    })

    // The concept picker offers pictures only: a drop of a PSD, which Zou
    // takes, made a concept before, and still does.
    it('keeps the files Zou takes beyond the formats of its picker', async () => {
      const wrapper = shallowMountWithI18n(AddPreviewModal, {
        props: { active: true, isConcept: true, extensions: '.png,.jpg' }
      })

      await pick(wrapper, [fileForm('layout.psd'), fileForm('refs.7z')])

      expect(selectedNames(wrapper)).toEqual(['layout.psd'])
      expect(errorTexts(wrapper)).toEqual([unsupportedError('refs.7z')])
    })

    it('keeps the file picked before when it takes one file', async () => {
      const wrapper = shallowMountWithI18n(AddPreviewModal, {
        props: { active: true, isMultiple: false }
      })

      await pick(wrapper, fileForm('sh010.png'))
      await pick(wrapper, fileForm('notes.txt'))
      await wrapper.find('a.button').trigger('click')

      const [forms] = wrapper.emitted('confirm')[0]
      expect(forms.map(form => form.get('file').name)).toEqual(['sh010.png'])
      expect(errorTexts(wrapper)).toEqual([unsupportedError('notes.txt')])
    })

    it('names only the files of the last pick', async () => {
      const wrapper = shallowMountWithI18n(AddPreviewModal, {
        props: { active: true }
      })

      await pick(wrapper, [fileForm('a.7z')])
      expect(errorTexts(wrapper)).toEqual([unsupportedError('a.7z')])
      await pick(wrapper, [fileForm('sh010.png')])

      expect(errorTexts(wrapper)).toEqual([])
    })

    // Opening empties the zone, which the default stub cannot do.
    it('forgets the refused files when it opens again', async () => {
      const ZoneStub = defineComponent({
        emits: ['fileselected'],
        setup: (props, { expose }) => {
          expose({ reset: () => {} })
          return () => h('div')
        }
      })
      const wrapper = shallowMountWithI18n(AddPreviewModal, {
        props: { active: true },
        global: { stubs: { FileUploadZone: ZoneStub } }
      })

      wrapper.findComponent(ZoneStub).vm.$emit('fileselected', [
        fileForm('a.7z')
      ])
      await flushPromises()
      expect(errorTexts(wrapper)).toEqual([unsupportedError('a.7z')])
      await wrapper.setProps({ active: false })
      await wrapper.setProps({ active: true })

      expect(errorTexts(wrapper)).toEqual([])
    })
  })

  // Zou refuses a second file in a revision of some productions.
  describe('for one file', () => {
    const pictureForm = name => {
      const form = new FormData()
      form.append('file', new File(['x'], name, { type: 'image/png' }))
      return form
    }

    // The picker hands over the file alone, not in a list.
    it('confirms with the last file picked', async () => {
      const wrapper = mountModal({ isMultiple: false })
      const zone = wrapper.findComponent(FileUploadZone)

      zone.vm.$emit('fileselected', pictureForm('sh010.png'))
      zone.vm.$emit('fileselected', pictureForm('sh010-v2.png'))
      await flushPromises()
      await wrapper.find('a.button').trigger('click')

      const [forms] = wrapper.emitted('confirm')[0]
      expect(forms.map(form => form.get('file').name)).toEqual([
        'sh010-v2.png'
      ])
    })
  })

  // The extra preview modal is the only place showing its uploads.
  describe('upload progress', () => {
    const uploadProgress = { 'concept.png': 40 }

    it('shows the progress of each file while it uploads', async () => {
      const wrapper = mountModal({ uploadProgress })
      await selectFile(wrapper)
      await wrapper.setProps({ isLoading: true })

      expect(wrapper.find('.progress').attributes('style')).toContain(
        'width: 40%'
      )
    })

    it('shows no progress before the upload starts', async () => {
      const wrapper = mountModal({ uploadProgress })
      await selectFile(wrapper)

      expect(wrapper.find('.progress').exists()).toBe(false)
    })
  })
})
