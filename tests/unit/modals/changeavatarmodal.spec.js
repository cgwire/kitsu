import { mount } from '@vue/test-utils'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

import ChangeAvatarModal from '@/components/modals/ChangeAvatarModal.vue'

const mountModal = (props = {}) =>
  mount(ChangeAvatarModal, { props: { active: true, ...props } })

const paste = files => {
  const event = new Event('paste')
  event.clipboardData = { files }
  window.dispatchEvent(event)
}

describe('modals/ChangeAvatarModal', () => {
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

  describe('paste', () => {
    const picture = new File(['x'], 'image.png', { type: 'image/png' })

    it('takes the picture of the clipboard', async () => {
      wrapper = mountModal()

      paste([picture])
      await wrapper.vm.$nextTick()

      const [[form]] = wrapper.emitted('fileselected')
      expect(form.get('file').name).toBe('image.png')
      expect(wrapper.find('img.cropper-image').attributes('src')).toBe(
        'blob:avatar'
      )
    })

    it('leaves a clipboard without a picture alone', async () => {
      wrapper = mountModal()

      paste([])
      paste([new File(['x'], 'notes.txt', { type: 'text/plain' })])
      await wrapper.vm.$nextTick()

      expect(wrapper.emitted('fileselected')).toBeUndefined()
    })

    it('takes nothing while it is closed, or once it is gone', async () => {
      wrapper = mountModal({ active: false })

      paste([picture])
      await wrapper.setProps({ active: true })
      wrapper.unmount()
      paste([picture])

      expect(wrapper.emitted('fileselected')).toBeUndefined()
    })
  })
})
