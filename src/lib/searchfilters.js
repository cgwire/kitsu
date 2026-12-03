import { sortByName } from '@/lib/sorting'

// The saved searches, or filter groups, of a list in the lists of the user
// store, added there when missing. A page list holds that very array: a new
// load of the user store fills it, so both show the same rows.
export const getSavedList = (lists, listType, key) => {
  if (!lists) return []
  if (!lists[listType]) lists[listType] = {}
  if (!lists[listType][key]) lists[listType][key] = []
  return lists[listType][key]
}

// A new load of the list can bring a row before the answer to its creation.
export const addSavedRow = (list, row) => {
  if (!list.some(({ id }) => id === row.id)) {
    list.push(row)
    sortByName(list)
  }
}
