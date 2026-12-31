import { computed, ref } from 'vue'
import { useStore } from 'vuex'

import { logRequestFailure } from '@/lib/errors'
import { OPEN_STATUS_NAME } from '@/lib/productions'
import { sortByName } from '@/lib/sorting'

// A production with an empty selection of these uses the whole studio list.
const UNRESTRICTED_FIELDS = ['asset_types', 'task_statuses', 'task_types']

/*
 * The productions that use each item of a studio list, read from the given
 * field of the productions (task_types, status_automations...). Zou refuses to
 * delete an item a production uses, a closed one included.
 *
 * links maps the id of an item to its productions, { open, closed }. It is
 * null until a load succeeds, and has no entry for an item without production.
 */
export const useLinkedProductions = field => {
  const store = useStore()

  const productions = ref(null)

  const links = computed(() => {
    if (!productions.value) return null
    const linksById = new Map()
    sortByName([...productions.value]).forEach(production => {
      const isOpen = production.project_status_name === OPEN_STATUS_NAME
      production[field].forEach(id => {
        if (!linksById.has(id)) linksById.set(id, { open: [], closed: [] })
        linksById.get(id)[isOpen ? 'open' : 'closed'].push(production)
      })
    })
    return linksById
  })

  const nbUnrestricted = computed(() =>
    UNRESTRICTED_FIELDS.includes(field)
      ? (productions.value ?? []).filter(({ [field]: ids }) => !ids.length)
          .length
      : 0
  )

  const loadLinks = async () => {
    try {
      productions.value = await store.dispatch('loadProductionLinks')
    } catch (err) {
      logRequestFailure(err)
    }
  }

  return { links, loadLinks, nbUnrestricted }
}
