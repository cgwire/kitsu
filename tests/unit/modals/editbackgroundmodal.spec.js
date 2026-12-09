import { flushPromises } from '@vue/test-utils'

import EditBackgroundModal from '@/components/modals/EditBackgroundModal.vue'
import FileUpload from '@/components/widgets/FileUpload.vue'
import TextField from '@/components/widgets/TextField.vue'

import { mountWithI18n } from '../fixtures/i18n'

const mountModal = () =>
  mountWithI18n(EditBackgroundModal, { props: { active: true } })

const selectFile = async (wrapper, name) => {
  const form = new FormData()
  form.append('file', new File(['x'], name))
  wrapper.findComponent(FileUpload).vm.$emit('fileselected', form)
  await flushPromises()
  return form
}

const confirm = wrapper =>
  wrapper.find('.modal-footer .is-primary').trigger('click')

describe('modals/EditBackgroundModal', () => {
  // Zou refuses any other file only once the background is created, and the
  // form then blamed its name.
  describe('file format', () => {
    it('names a file that is not an .hdr file', async () => {
      const wrapper = mountModal()

      await selectFile(wrapper, 'room.usdz')

      expect(wrapper.find('.file-error').text()).toBe(
        '"room.usdz" is not an HDRi file (.hdr).'
      )
    })

    it('does not send a file that is not an .hdr file', async () => {
      const wrapper = mountModal()
      await selectFile(wrapper, 'room.usdz')
      await wrapper.findComponent(TextField).find('input').setValue('Room')

      await confirm(wrapper)

      expect(wrapper.emitted('confirm')).toBeUndefined()
    })

    it('does not send the .hdr file a wrong file replaced', async () => {
      const wrapper = mountModal()
      await selectFile(wrapper, 'sky.hdr')
      await selectFile(wrapper, 'room.usdz')

      await confirm(wrapper)

      expect(wrapper.emitted('confirm')).toBeUndefined()
    })

    it('sends an .hdr file whatever the case of its extension', async () => {
      const wrapper = mountModal()
      const form = await selectFile(wrapper, 'SKY.HDR')

      await confirm(wrapper)

      expect(wrapper.find('.file-error').exists()).toBe(false)
      expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
        file: form,
        name: 'SKY'
      })
    })

    it('drops the error once an .hdr file replaces the wrong one', async () => {
      const wrapper = mountModal()
      await selectFile(wrapper, 'room.usdz')

      const form = await selectFile(wrapper, 'room.hdr')
      await confirm(wrapper)

      expect(wrapper.find('.file-error').exists()).toBe(false)
      expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
        file: form,
        name: 'room'
      })
    })

    it('opens again without the error of the last file', async () => {
      const wrapper = mountModal()
      await selectFile(wrapper, 'room.usdz')

      await wrapper.setProps({ active: false })
      await wrapper.setProps({ active: true })

      expect(wrapper.find('.file-error').exists()).toBe(false)
    })
  })

  // Zou refuses a name longer than its column, which the field keeps typed
  // names within.
  it('takes at most 40 characters of the file name as the name', async () => {
    const wrapper = mountModal()
    const name = 'Exterior forest clearing at dusk, low sun, v12'

    const form = await selectFile(wrapper, `${name}.hdr`)
    await confirm(wrapper)

    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      file: form,
      name: name.slice(0, 40)
    })
  })

  // The field trims only the names typed in it.
  it('drops a space the cut leaves at the end of the name', async () => {
    const wrapper = mountModal()

    await selectFile(wrapper, 'Exterior forest clearing at dusk, sunny sky.hdr')
    await confirm(wrapper)

    expect(wrapper.emitted('confirm')[0][0].name).toBe(
      'Exterior forest clearing at dusk, sunny'
    )
  })

  describe('confirm button', () => {
    const isDisabled = wrapper =>
      wrapper.find('.modal-footer .is-primary').attributes('aria-disabled') ===
      'true'

    const typeName = (wrapper, name) =>
      wrapper.findComponent(TextField).find('input').setValue(name)

    it('waits for an .hdr file and a name', async () => {
      const wrapper = mountModal()
      expect(isDisabled(wrapper)).toBe(true)

      await selectFile(wrapper, 'sky.hdr')
      expect(isDisabled(wrapper)).toBe(false)

      await typeName(wrapper, '')
      expect(isDisabled(wrapper)).toBe(true)
    })

    it('stays disabled with a name and no file', async () => {
      const wrapper = mountModal()

      await typeName(wrapper, 'Room')

      expect(isDisabled(wrapper)).toBe(true)
    })

    it('stays disabled while the file is refused', async () => {
      const wrapper = mountModal()
      await typeName(wrapper, 'Room')

      await selectFile(wrapper, 'room.usdz')

      expect(isDisabled(wrapper)).toBe(true)
    })

    it('waits only for a name when editing a background', async () => {
      const wrapper = mountWithI18n(EditBackgroundModal, {
        props: { active: false }
      })
      await wrapper.setProps({
        active: true,
        backgroundToEdit: { id: 'bg-1', name: 'Studio sky' }
      })
      expect(isDisabled(wrapper)).toBe(false)

      await typeName(wrapper, '')
      expect(isDisabled(wrapper)).toBe(true)
    })
  })

  // The button waits for the save to end, and Enter in a field sends too.
  it('sends nothing on Enter while the background saves', async () => {
    const wrapper = mountModal()
    await selectFile(wrapper, 'sky.hdr')
    const pressEnter = async () => {
      const input = wrapper.findComponent(TextField).find('input')
      await input.trigger('keydown', { key: 'Enter' })
      await input.trigger('keyup', { key: 'Enter' })
    }

    await wrapper.setProps({ isLoading: true })
    await pressEnter()
    expect(wrapper.emitted('confirm')).toBeUndefined()

    await wrapper.setProps({ isLoading: false })
    await pressEnter()
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  // The page tells a refused file and a refused name from other failures.
  it('shows the error the page gives', () => {
    const wrapper = mountWithI18n(EditBackgroundModal, {
      props: { active: true, isError: true, errorText: 'The save failed.' }
    })

    expect(wrapper.find('.modal-footer .error').text()).toBe('The save failed.')
  })
})
