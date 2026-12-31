import { computed, ref } from 'vue'
import { useStore } from 'vuex'

import { logRequestFailure } from '@/lib/errors'
import { OPEN_STATUS_NAME } from '@/lib/productions'
import { sortByName } from '@/lib/sorting'

// A production with an empty selection of these uses the whole studio list.
const UNRESTRICTED_FIELDS = ['asset_types', 'task_statuses', 'task_types']

/*
 * The productions and the production templates that use each item of a studio
 * list, read from the given field of both (task_types, status_automations...).
 * Zou refuses to delete an item that one of them uses, a closed production
 * included.
 *
 * links maps the id of an item to { open, closed, templates }. It is null
 * until a load succeeds, and has no entry for an item that nothing uses.
 */
export const useLinkedProductions = field => {
  const store = useStore()

  const productions = ref(null)
  const templates = ref([])

  const links = computed(() => {
    if (!productions.value) return null
    const linksById = new Map()
    const addLinks = (entry, group) =>
      entry[field].forEach(id => {
        if (!linksById.has(id)) {
          linksById.set(id, { open: [], closed: [], templates: [] })
        }
        linksById.get(id)[group].push(entry)
      })
    sortByName([...productions.value]).forEach(production => {
      const isOpen = production.project_status_name === OPEN_STATUS_NAME
      addLinks(production, isOpen ? 'open' : 'closed')
    })
    sortByName([...templates.value]).forEach(template =>
      addLinks(template, 'templates')
    )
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
      // Both or none: one alone would show a used item as unused.
      const [loadedProductions, loadedTemplates] = await Promise.all([
        store.dispatch('loadProductionLinks'),
        store.dispatch('loadProjectTemplates')
      ])
      productions.value = loadedProductions
      templates.value = loadedTemplates
    } catch (err) {
      logRequestFailure(err)
    }
  }

  return { links, loadLinks, nbUnrestricted }
}
