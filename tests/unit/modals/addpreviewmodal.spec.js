import { flushPromises, shallowMount } from '@vue/test-utils'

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
