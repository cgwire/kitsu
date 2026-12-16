import { mount } from '@vue/test-utils'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

import EditAvatarModal from '@/components/modals/EditAvatarModal.vue'

const mountModal = (props = {}) =>
  mount(EditAvatarModal, {
    props: {
      active: true,
      person: { id: 'person-1', name: 'Jane Doe', has_avatar: true },
      ...props
    },
    global: { stubs: { Spinner: true } }
  })

const pickFile = async (wrapper, file) => {
  const input = wrapper.find('.image-cropper input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file] })
  await input.trigger('change')
}

describe('modals/EditAvatarModal', () => {
  const picture = new File(['x'], 'wide.png', { type: 'image/png' })
  let wrapper

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:avatar')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    wrapper.unmount()
    delete URL.createObjectURL
    delete URL.revokeObjectURL
  })

  it('opens the picked file in the cropper instead of uploading it', async () => {
    wrapper = mountModal()

    await pickFile(wrapper, picture)

    expect(wrapper.emitted('update')).toBeUndefined()
    expect(wrapper.find('img.cropper-image').attributes('src')).toBe(
      'blob:avatar'
    )
  })

  it('sends the picture on save', async () => {
    wrapper = mountModal()
    await pickFile(wrapper, picture)

    await wrapper.find('.modal-footer .is-primary').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('update')).toHaveLength(1))

    // jsdom loads no image: the cropper falls back to the picked file.
    const [[form]] = wrapper.emitted('update')
    expect(form.get('file').name).toBe('wide.png')
  })

  it('removes the avatar', async () => {
    wrapper = mountModal()

    await wrapper.find('.remove-avatar').trigger('click')

    expect(wrapper.emitted('delete')).toHaveLength(1)
  })

  it('offers no removal to a person without avatar', () => {
    wrapper = mountModal({ person: { id: 'person-1', has_avatar: false } })

    expect(wrapper.find('.remove-avatar').exists()).toBe(false)
  })

  it('does not close while the avatar is saved', async () => {
    wrapper = mountModal({ isUpdating: true })

    await wrapper.find('.modal-footer .is-link').trigger('click')

    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('shows the given error', () => {
    wrapper = mountModal({ errorText: 'Avatar error', isError: true })

    expect(wrapper.find('.error').text()).toBe('Avatar error')
  })
})
