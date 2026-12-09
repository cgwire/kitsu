import { onMounted, ref } from 'vue'

/*
 * The header columns of the table a skeleton stands for: most lists keep
 * their header on screen while their rows load. A column has the width of
 * its header cell and the shape that cell names in data-skeleton, if any:
 * the stylesheet of ListLoadingSkeleton lists them. Empty when no header is
 * in view (cards of a phone, table not rendered while loading).
 */
export const useHeaderColumns = root => {
  const columns = ref([])

  onMounted(() => {
    // TableInfo, the parent of the skeleton, sits next to the table or next
    // to its wrapper.
    const row = root.value?.parentElement?.parentElement?.querySelector(
      ':scope > table > thead tr, :scope > .datatable-wrapper > table > thead tr'
    )
    columns.value = [...(row?.children || [])]
      .map(cell => ({ shape: cell.dataset.skeleton, width: cell.offsetWidth }))
      .filter(column => column.width)
  })

  return columns
}
