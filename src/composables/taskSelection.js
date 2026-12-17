import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStore } from 'vuex'

import { pauseEvent } from '@/composables/dom'
import { isBehindModal } from '@/composables/modal'
import { useTaskNavigation } from '@/composables/taskNavigation'
import { isCaretMoveOnMac } from '@/lib/keyboard'
import { range } from '@/lib/time'

/*
 * Row selection of the task lists. The fields typed in the rows change the
 * highlighted rows (selectionGrid) and the action panel changes the store
 * selection: every click and Alt+Arrow updates both alike.
 *
 * tasks: getter of the listed tasks.
 * body: template ref of the list body, which holds the row fields.
 * emit: emit of the list, for its task-selected event.
 * onSelect(task): optional, runs after each selection.
 */
export const useTaskListSelection = ({ tasks, body, emit, onSelect }) => {
  const store = useStore()

  // State
  // --------------------------------------------------------------------------
  const lastSelection = ref(null)
  const selectionGrid = ref({})
  let isUnmounted = false

  // Computed
  // --------------------------------------------------------------------------
  const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)

  // Functions
  // --------------------------------------------------------------------------
  const resetSelection = () => {
    selectionGrid.value = {}
    lastSelection.value = null
  }

  // A new sort, a search or a task update hands the list new rows, and the
  // store selection stays: its tasks still listed stay highlighted, and the
  // last row clicked keeps its task.
  const followTasks = (list, previousList) => {
    const lastTask = previousList?.[lastSelection.value]
    const selectedTasks = store.getters.selectedTasks
    selectionGrid.value = {}
    list.forEach(task => {
      if (selectedTasks.has(task.id)) selectionGrid.value[task.id] = true
    })
    const index = list.findIndex(task => task.id === lastTask?.id)
    lastSelection.value = index >= 0 ? index : null
  }

  // The store selection can lose tasks the list did not unselect, as through
  // the x of the task panel: their rows leave the grid, which the fields typed
  // in a row apply to.
  const dropUnselectedRows = () => {
    const selectedTasks = store.getters.selectedTasks
    Object.keys(selectionGrid.value).forEach(taskId => {
      if (!selectedTasks.has(taskId)) delete selectionGrid.value[taskId]
    })
  }

  const addRow = (index, task) => {
    store.dispatch('addSelectedTask', { task })
    emit('task-selected', task)
    selectionGrid.value[task.id] = true
    lastSelection.value = index
  }

  // The row of a task in the listed tasks, not a loop index of the caller: a
  // card grid restarts its index in each group. A task left out, the one of
  // a link its filters hide, has no row: a Shift+click then starts from the
  // first row.
  const findRow = task => {
    const index = tasks().findIndex(({ id }) => id === task.id)
    return index >= 0 ? index : null
  }

  const applySelection = (event, task) => {
    // The page a link of the row opens can replace the list, and clear the
    // selection, before the click reaches the row: a task selected then
    // would stay selected on that page, out of sight.
    if (isUnmounted) return
    const index = findRow(task)
    const isSelected = selectionGrid.value[task.id]
    const isManySelection = Object.keys(selectionGrid.value).length > 1
    if (!(event.ctrlKey || event.metaKey) && !event.shiftKey) {
      store.dispatch('clearSelectedTasks')
      resetSelection()
    }

    if (!event.shiftKey) {
      // A click on a row of a multi-selection selects it alone, a Ctrl+click
      // unselects it.
      if (isSelected && (!isManySelection || event.ctrlKey || event.metaKey)) {
        store.dispatch('removeSelectedTask', { task })
        delete selectionGrid.value[task.id]
      } else {
        addRow(index, task)
      }
    } else {
      // The range replaces the selection, and addSelectedTasks merges.
      store.dispatch('clearSelectedTasks')
      selectionGrid.value = {}
      const taskIndices =
        lastSelection.value > index
          ? range(index, lastSelection.value)
          : range(lastSelection.value, index)
      const selection = taskIndices.map(i => ({ task: tasks()[i] }))
      selection.forEach(entry => {
        selectionGrid.value[entry.task.id] = true
      })
      store.dispatch('addSelectedTasks', selection)
    }
    onSelect?.(task)
  }

  // To the row before or after the last one selected, wrapping at both ends.
  const moveSelection = isBackward => {
    const list = tasks()
    if (list.length === 0) return
    // With no row to go on from, forward reaches the first row, backward the
    // last.
    let index = lastSelection.value ?? -1
    if (isBackward) {
      index = index - 1 < 0 ? list.length - 1 : index - 1
    } else {
      index = index + 1 >= list.length ? 0 : index + 1
    }
    store.dispatch('clearSelectedTasks')
    resetSelection()
    addRow(index, list[index])
    onSelect?.(list[index])
  }

  const onKeyDown = event => {
    if (tasks().length > 0 && event.altKey) {
      if (![37, 38, 39, 40].includes(event.keyCode)) return
      // A field out of the list keeps the caret moves of macOS.
      if (isCaretMoveOnMac(event) && !body.value?.contains(event.target)) {
        return
      }
      // A modal may be asking about the selection, which stays as it is. The
      // key stays caught: Alt+Left would leave the page.
      if (isBehindModal(body.value)) {
        pauseEvent(event)
        return
      }
      // A field leaves with the selection of its row, and a field removed
      // while focused fires its change once the next row is selected: commit
      // first.
      if (
        event.target.nodeName === 'INPUT' &&
        body.value?.contains(event.target)
      ) {
        event.target.blur()
      }
      // Alt+Arrow selects the row alone, even the row it comes from in a list
      // of one task.
      moveSelection([37, 38].includes(event.keyCode))
      pauseEvent(event)
    }
  }

  useTaskNavigation({
    isGrid: false,
    move: direction => moveSelection(direction === 'up')
  })

  // Watchers
  // --------------------------------------------------------------------------
  watch(tasks, followTasks)

  watch(nbSelectedTasks, (count, previousCount) => {
    if (count === 0) {
      resetSelection()
    } else if (count < previousCount) {
      dropUnselectedRows()
    }
  })

  // Lifecycle
  // --------------------------------------------------------------------------
  onMounted(() => {
    window.addEventListener('keydown', onKeyDown, false)
  })

  onBeforeUnmount(() => {
    isUnmounted = true
    window.removeEventListener('keydown', onKeyDown)
  })

  return { applySelection, resetSelection, selectionGrid }
}
