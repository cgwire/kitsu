import { flushPromises, mount } from '@vue/test-utils'

import ComboboxModel from '@/components/widgets/ComboboxModel.vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

const models = [
  { id: 'action-1', name: 'Archive' },
  { id: 'action-2', name: 'Create folders' }
]

const mountCombobox = async modelValue => {
  const wrapper = mount(ComboboxModel, { props: { models, modelValue } })
  await flushPromises()
  return wrapper
}

const optionLabels = wrapper =>
  wrapper.findAll('option').map(option => option.text())

const selectedLabel = wrapper => {
  const { selectedOptions } = wrapper.find('select').element
  return selectedOptions[0].textContent.trim()
}

describe('ComboboxModel', () => {
  test('shows the chosen model, without an empty option', async () => {
    const wrapper = await mountCombobox(models[1])

    expect(optionLabels(wrapper)).toEqual(['Archive', 'Create folders'])
    expect(selectedLabel(wrapper)).toBe('Create folders')
  })

  test('keeps showing the chosen model when the list is renewed', async () => {
    const wrapper = await mountCombobox(models[0])
    await wrapper.find('select').setValue('Create folders')
    const [[chosen]] = wrapper.emitted('update:model-value')

    await wrapper.setProps({ models: [...models], modelValue: chosen })

    expect(optionLabels(wrapper)).toEqual(['Archive', 'Create folders'])
    expect(selectedLabel(wrapper)).toBe('Create folders')
  })

  test('follows the models when the chosen one leaves the list', async () => {
    const wrapper = await mountCombobox(models[1])

    await wrapper.setProps({ models: [models[0]], modelValue: models[0] })

    expect(optionLabels(wrapper)).toEqual(['Archive'])
    expect(selectedLabel(wrapper)).toBe('Archive')
  })

  test('falls back on the first model', async () => {
    const wrapper = await mountCombobox({})

    expect(selectedLabel(wrapper)).toBe('Archive')
  })
})
