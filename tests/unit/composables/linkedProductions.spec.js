// @vitest-environment node

import { effectScope } from 'vue'

const { dispatch } = vi.hoisted(() => ({ dispatch: vi.fn() }))

vi.mock('vuex', async importOriginal => ({
  ...(await importOriginal()),
  useStore: () => ({ dispatch })
}))

import { useLinkedProductions } from '@/composables/linkedProductions'
import { markRequestFailure } from '@/lib/errors'

const production = (id, name, status, taskTypes) => ({
  id,
  name,
  project_status_name: status,
  task_types: taskTypes
})

const productions = [
  production('p3', 'Zebra', 'Open', ['layout']),
  production('p1', 'Alpha', 'Open', ['layout', 'fx']),
  production('p2', 'Old show', 'Closed', ['layout', 'comp']),
  production('p4', 'Free show', 'Open', [])
]

const templates = [
  { id: 't2', name: 'Series', task_types: ['layout', 'rough'] },
  { id: 't1', name: 'Feature', task_types: ['layout'] },
  { id: 't3', name: 'Blank', task_types: [] }
]

const answerWith = answers =>
  dispatch.mockImplementation(action => Promise.resolve(answers[action]))

describe('useLinkedProductions', () => {
  let scope

  const run = (field = 'task_types') =>
    scope.run(() => useLinkedProductions(field))

  beforeEach(() => {
    scope = effectScope()
    dispatch.mockReset()
    answerWith({
      loadProductionLinks: productions,
      loadProjectTemplates: templates
    })
  })

  afterEach(() => {
    scope.stop()
  })

  it('knows no link before the productions are loaded', () => {
    const { links } = run()

    expect(links.value).toBeNull()
  })

  it('lists the productions of each item by name, the closed ones apart', async () => {
    const { links, loadLinks } = run()

    await loadLinks()

    const names = id => ({
      open: links.value.get(id).open.map(({ name }) => name),
      closed: links.value.get(id).closed.map(({ name }) => name)
    })
    expect(dispatch).toHaveBeenCalledWith('loadProductionLinks')
    expect(names('layout')).toEqual({
      open: ['Alpha', 'Zebra'],
      closed: ['Old show']
    })
    expect(names('fx')).toEqual({ open: ['Alpha'], closed: [] })
    expect(names('comp')).toEqual({ open: [], closed: ['Old show'] })
    expect(links.value.has('unknown')).toBe(false)
  })

  // Zou refuses to delete an item a production template uses.
  it('lists the production templates of each item by name', async () => {
    const { links, loadLinks } = run()

    await loadLinks()

    const names = id => links.value.get(id).templates.map(({ name }) => name)
    expect(names('layout')).toEqual(['Feature', 'Series'])
    expect(names('fx')).toEqual([])
    expect(links.value.get('rough')).toEqual({
      open: [],
      closed: [],
      templates: [templates[0]]
    })
  })

  // Without the templates, an item they use would read as unused.
  it('knows no link when the templates fail to load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockReturnValue()
    const error = new Error('Internal Server Error')
    markRequestFailure(error)
    dispatch.mockImplementation(action =>
      action === 'loadProjectTemplates'
        ? Promise.reject(error)
        : Promise.resolve(productions)
    )
    const { links, loadLinks } = run()

    await loadLinks()

    expect(links.value).toBeNull()
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(error)
    consoleError.mockRestore()
  })

  // As the user context, which lists no other production.
  it('counts as open the productions of the Open status only', async () => {
    answerWith({
      loadProductionLinks: [
        production('p1', 'Alpha', 'Open', ['layout']),
        production('p2', 'Beta', 'Active', ['layout'])
      ],
      loadProjectTemplates: []
    })
    const { links, loadLinks } = run()

    await loadLinks()

    const { open, closed } = links.value.get('layout')
    expect(open.map(({ name }) => name)).toEqual(['Alpha'])
    expect(closed.map(({ name }) => name)).toEqual(['Beta'])
  })

  // An empty list of task types, statuses, or asset types means all of them.
  it('counts the productions that use the whole list', async () => {
    const { loadLinks, nbUnrestricted } = run()

    await loadLinks()

    expect(nbUnrestricted.value).toBe(1)
  })

  it('counts none for a list whose empty selection means nothing', async () => {
    answerWith({
      loadProductionLinks: [{ ...productions[0], status_automations: [] }],
      loadProjectTemplates: []
    })
    const { loadLinks, nbUnrestricted } = run('status_automations')

    await loadLinks()

    expect(nbUnrestricted.value).toBe(0)
  })

  it('keeps the known links when a later load fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockReturnValue()
    const { links, loadLinks } = run()
    await loadLinks()
    const error = new Error('Internal Server Error')
    markRequestFailure(error)
    dispatch.mockRejectedValue(error)

    await loadLinks()

    expect(links.value.get('fx').open).toHaveLength(1)
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(error)
    consoleError.mockRestore()
  })
})
