import { mount } from '@vue/test-utils'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

import EditAvatarModal from '@/components/modals/EditAvatarModal.vue'

const mountModal = () =>
  mount(EditAvatarModal, {
    props: { active: true, person: { id: 'person-1', name: 'Jane Doe' } },
    global: { stubs: { PeopleAvatar: true, Spinner: true } }
  })

const pickFile = async (wrapper, file) => {
  const input = wrapper.find('input.hidden[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file] })
  await input.trigger('change')
}

const buttonLabels = wrapper =>
  wrapper.findAll('.flexrow.right button').map(button => button.text())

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
    expect(wrapper.find('people-avatar-stub').exists()).toBe(false)
    expect(buttonLabels(wrapper)).toEqual([
      'main.save_picture',
      'main.cancel'
    ])
  })

  it('uploads the cropped picture on save', async () => {
    wrapper = mountModal()
    await pickFile(wrapper, picture)

    await wrapper.find('.flexrow.right button.is-primary').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('update')).toHaveLength(1))

    const [[form]] = wrapper.emitted('update')
    expect(form.get('file').name).toBe('wide.png')
  })

  it('goes back to the current avatar on cancel', async () => {
    wrapper = mountModal()
    await pickFile(wrapper, picture)

    await wrapper.findAll('.flexrow.right button')[1].trigger('click')

    expect(wrapper.find('people-avatar-stub').exists()).toBe(true)
    expect(wrapper.emitted('update')).toBeUndefined()
  })
})
