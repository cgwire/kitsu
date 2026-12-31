import { mount } from '@vue/test-utils'
import { createStore } from 'vuex'

import SetFramesFromTaskTypePreviewsModal from '@/components/modals/SetFramesFromTaskTypePreviewsModal.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'

describe('SetFramesFromTaskTypePreviewsModal', () => {
  const pickThenShow = async production => {
    const store = createStore({
      state: { production: { id: 'production-1' } },
      mutations: {
        setProduction: (state, value) => {
          state.production = value
        }
      },
      getters: {
        currentProduction: state => state.production,
        productionShotTaskTypes: () => [{ id: 'animation', name: 'Animation' }]
      }
    })
    const wrapper = mount(SetFramesFromTaskTypePreviewsModal, {
      props: { active: true },
      global: {
        plugins: [store],
        mocks: { $t: key => key },
        stubs: { ComboboxTaskType: true }
      }
    })
    await wrapper
      .findComponent(ComboboxTaskType)
      .vm.$emit('update:modelValue', 'animation')
    store.commit('setProduction', production)
    await wrapper.vm.$nextTick()
    await wrapper.find('.is-primary').trigger('click')
    return wrapper.emitted('confirm')
  }

  // A failure keeps the modal open past a switch: its button would run the
  // type picked before on the production opened meanwhile.
  test('forgets the task type when another production opens', async () => {
    expect(await pickThenShow({ id: 'production-2' })).toBe(undefined)
  })

  test('keeps the task type when the production is refreshed', async () => {
    expect(await pickThenShow({ id: 'production-1' })).toEqual([['animation']])
  })
})
