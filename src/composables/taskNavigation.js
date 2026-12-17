import { onBeforeUnmount, onMounted, shallowRef } from 'vue'

// The arrows of the task panel walk the list beside it, as Alt and the arrow
// keys do. The list on the page registers itself:
// - move(direction): 'up', 'down', 'left' or 'right'
// - isGrid: whether it has tasks on the left and on the right too
export const taskNavigation = shallowRef(null)

export const useTaskNavigation = navigation => {
  onMounted(() => {
    taskNavigation.value = navigation
  })

  onBeforeUnmount(() => {
    // The list of the next page may be there already.
    if (taskNavigation.value === navigation) taskNavigation.value = null
  })
}
