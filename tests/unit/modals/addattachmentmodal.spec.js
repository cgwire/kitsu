import { mount } from '@vue/test-utils'

vi.mock('@/composables/modal', () => ({ useModal: () => {} }))

import AddAttachmentModal from '@/components/modals/AddAttachmentModal.vue'

const stubs = {
  FileUploadZone: true,
  MediaRecorderPanel: {
    template: '<div class="panel-stub"></div>',
    emits: ['recorded', 'cancel']
  }
}

const mountModal = (props = {}) =>
  mount(AddAttachmentModal, {
    props: { active: true, ...props },
    global: { stubs }
  })

describe('modals/AddAttachmentModal', () => {
  beforeEach(() => {
    window.URL.createObjectURL = vi.fn(() => 'blob:fake')
  })

  // Zou takes an attachment of any format, and a drop already brings any.
  it('offers every file in its picker', () => {
    const wrapper = mount(AddAttachmentModal, {
      props: { active: true },
      global: { stubs: { ...stubs, FileUploadZone: false } }
    })
    const input = wrapper.find('input[type=file]')
    expect(input.exists()).toBe(true)
    expect(input.attributes('accept') ?? '').toBe('')
  })

  it('shows the two record buttons by default', () => {
    const wrapper = mountModal()
    expect(wrapper.find('.record-audio').exists()).toBe(true)
    expect(wrapper.find('.record-video').exists()).toBe(true)
  })

  it('hides record buttons when allowRecording is false', () => {
    const wrapper = mountModal({ allowRecording: false })
    expect(wrapper.find('.record-audio').exists()).toBe(false)
  })

  it('opens the panel and pushes a recorded file into the preview list', async () => {
    const wrapper = mountModal()
    await wrapper.find('.record-audio').trigger('click')
    const panel = wrapper.findComponent('.panel-stub')
    expect(panel.exists()).toBe(true)
    const file = new File(['x'], 'audio-note-1.webm', { type: 'audio/webm' })
    panel.vm.$emit('recorded', file)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('audio').exists()).toBe(true)
  })

  it('does not confirm without a file, even from the keyboard', async () => {
    const wrapper = mountModal()
    const confirm = wrapper.find('a.button.is-primary')

    await confirm.trigger('keydown', { key: 'Enter' })
    await confirm.trigger('click')

    expect(wrapper.emitted('confirm')).toBeUndefined()
    expect(confirm.attributes('aria-disabled')).toBe('true')
    expect(confirm.attributes('tabindex')).toBe('-1')
  })

  it('confirms a recorded file from the keyboard', async () => {
    const wrapper = mountModal()
    await wrapper.find('.record-audio').trigger('click')
    const file = new File(['x'], 'audio-note-1.webm', { type: 'audio/webm' })
    wrapper.findComponent('.panel-stub').vm.$emit('recorded', file)
    await wrapper.vm.$nextTick()

    await wrapper.find('a.button.is-primary').trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(wrapper.emitted('confirm')[0][0]).toHaveLength(1)
  })

  it('does not confirm again while loading', async () => {
    const wrapper = mountModal({ isLoading: true })
    await wrapper.find('.record-audio').trigger('click')
    const file = new File(['x'], 'audio-note-1.webm', { type: 'audio/webm' })
    wrapper.findComponent('.panel-stub').vm.$emit('recorded', file)
    await wrapper.vm.$nextTick()

    await wrapper.find('a.button.is-primary').trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  // The loading look only stops the mouse: Enter or Space on the button would
  // start a second extraction alongside the first one.
  it('does not take the snapshots again while they are being taken', async () => {
    const wrapper = mountModal({ isPicture: true })
    const [standard, withLabel] = wrapper.findAll('.snapshot-button')

    wrapper.vm.showAnnotationLoading('standard')
    await wrapper.vm.$nextTick()
    await standard.trigger('click')
    wrapper.vm.showAnnotationLoading('label')
    await wrapper.vm.$nextTick()
    await withLabel.trigger('click')

    expect(wrapper.emitted('add-snapshots')).toBeUndefined()
    expect(wrapper.emitted('add-snapshots-with-label')).toBeUndefined()

    wrapper.vm.hideAnnotationLoading()
    await wrapper.vm.$nextTick()
    await standard.trigger('click')

    expect(wrapper.emitted('add-snapshots')).toHaveLength(1)
  })

  it('prefixes the recorded file name with namePrefix', async () => {
    const wrapper = mountModal({ namePrefix: 'ep01-sh03-compositing' })
    await wrapper.find('.record-audio').trigger('click')
    const panel = wrapper.findComponent('.panel-stub')
    const file = new File(['x'], 'audio-note-1.wav', { type: 'audio/wav' })
    panel.vm.$emit('recorded', file)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('ep01-sh03-compositing-audio-note-1.wav')
  })
})
