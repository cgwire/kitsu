import EditLabelModal from '@/components/modals/EditLabelModal.vue'

import { mountWithI18n } from '../fixtures/i18n'

describe('EditLabelModal', () => {
  const openModal = async props => {
    const wrapper = mountWithI18n(EditLabelModal, {
      props: { active: false, label: 'animate' }
    })
    await wrapper.setProps({ active: true, ...props })
    return wrapper
  }

  test('says that Zou refused the label', async () => {
    const wrapper = await openModal()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    await wrapper.setProps({ isError: true })

    expect(wrapper.find('[role="alert"]').text()).toBe(
      'Error while saving casting'
    )
  })

  // The page keeps the form mounted: a choice that was not saved must not
  // come back, on this asset or on the next one.
  test('opens on the label of the asset after a canceled choice', async () => {
    const wrapper = await openModal()
    const select = wrapper.find('select')
    await select.setValue('fixed')

    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })

    expect(select.element.value).toBe('animate')
  })

  test('keeps the choice after a refusal, to send it again', async () => {
    const wrapper = await openModal()
    await wrapper.find('select').setValue('fixed')

    await wrapper.setProps({ isLoading: true })
    await wrapper.setProps({ isLoading: false, isError: true })
    await wrapper.find('.modal-footer .is-primary').trigger('click')

    expect(wrapper.emitted('confirm')).toEqual([[{ label: 'fixed' }]])
  })
})
