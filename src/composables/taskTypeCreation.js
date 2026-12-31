import { reactive } from 'vue'
import { useStore } from 'vuex'

// The state of an EditTaskTypeModal that creates a task type. onCreated gets
// the task type once Zou has it and the form is closed, and the production of
// the confirmation: the top bar can open another one before Zou answers.
export const useTaskTypeCreation = onCreated => {
  const store = useStore()
  const creation = reactive({ isError: false, isLoading: false, isOpen: false })

  const openCreation = () => {
    creation.isError = false
    creation.isOpen = true
  }

  const confirmCreation = async form => {
    if (creation.isLoading) return
    creation.isError = false
    creation.isLoading = true
    const production = store.getters.currentProduction
    let taskType
    try {
      taskType = await store.dispatch('newTaskType', form)
      creation.isOpen = false
    } catch (err) {
      console.error(err)
      creation.isError = true
    } finally {
      creation.isLoading = false
    }
    if (taskType) await onCreated(taskType, production)
  }

  return { confirmCreation, creation, openCreation }
}
