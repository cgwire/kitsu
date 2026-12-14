import { flushPromises, shallowMount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import resizableColumn from '@/directives/resizable-column'

export const production = { id: 'production-1', production_type: 'short' }

export const descriptor = {
  id: 'descriptor-1',
  field_name: 'mood',
  name: 'Mood',
  data_type: 'string',
  departments: []
}

export const taskTypeId = 'task-type-1'

// A validation column only shows once one of its entities has a task.
export const filledColumns = { [taskTypeId]: true }

// jsdom lays nothing out: give the sticky headers the widths the offsets
// add up.
const HEADER_WIDTHS = {
  name: 200,
  'metadata-header-stub': 120,
  'validation-header-stub': 150
}

let headerWidths = HEADER_WIDTHS

export const stubHeaderWidths = () => {
  headerWidths = { ...HEADER_WIDTHS }
  return vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function () {
      const key = Object.keys(headerWidths).find(
        name =>
          this.tagName.toLowerCase() === name || this.classList.contains(name)
      )
      return { width: headerWidths[key] || 0 }
    })
}

export const setHeaderWidth = (header, width) => {
  headerWidths[header] = width
}

// jsdom has no ResizeObserver: record what the lists observe, and let a spec
// report a header resize the way the browser does.
export const stubResizeObserver = () => {
  const observers = []
  vi.stubGlobal('ResizeObserver', function (callback) {
    const targets = new Set()
    observers.push({ callback, targets })
    return {
      observe: target => targets.add(target),
      unobserve: target => targets.delete(target),
      disconnect: () => targets.clear()
    }
  })
  return target =>
    observers
      .filter(({ targets }) => targets.has(target))
      .forEach(({ callback }) => callback([{ target }]))
}

export const stickyLeft = (wrapper, stub) =>
  wrapper.find(`thead ${stub}`).attributes('left')

// A row with more or fewer cells than the header shifts the next cells under
// the wrong header.
export const columnCounts = wrapper => ({
  header: wrapper.find('thead tr').element.children.length,
  row: wrapper.find('tbody tr.datatable-row').element.children.length
})

// Columns the header of the first group takes, its last cell left out: that
// one fills whatever is left of the table.
export const groupHeaderSpan = wrapper =>
  [...wrapper.find('tbody tr.datatable-type-header').element.children]
    .slice(0, -1)
    .reduce((span, cell) => span + cell.colSpan, 1)

// Sticks the metadata descriptor and the task type for the production.
export const stickColumns = type => {
  localStorage.setItem(
    `stick-${type}s-${production.id}`,
    JSON.stringify({ [descriptor.id]: true, [taskTypeId]: true })
  )
}

export const allVisible = {
  isStatsVisible: true,
  isTaskListVisible: true,
  isTaskPanelVisible: true,
  isTaskTypeVisible: () => true
}

const neutralValue = name => {
  if (name.endsWith('Map') || name.startsWith('selected')) return new Map()
  if (name === 'clientAccess') return allVisible
  if (name.startsWith('is')) return false
  if (name.startsWith('displayed') || name.startsWith('nb')) return 0
  if (name.endsWith('SearchText')) return ''
  if (name.endsWith('SelectionGrid')) return new Set()
  if (name.endsWith('FilledColumns')) return {}
  if (name.startsWith('current')) return null
  return []
}

// The lists read dozens of getters, some under an alias: every getter gets a
// neutral value, so a spec only sets the ones its scenario depends on.
const buildStore = getters => ({
  getters: new Proxy(getters, {
    has: () => true,
    get: (target, name) =>
      typeof name !== 'string' || name in target
        ? target[name]
        : neutralValue(name)
  }),
  commit: vi.fn(),
  dispatch: vi.fn()
})

// Counts the updates of the real components, by name: a stub has no __name.
// The lists update once on their own right after the mount (sticky offsets):
// reset before the interaction to count.
export const countUpdates = () => {
  const counts = {}
  return {
    counts,
    reset: () => Object.keys(counts).forEach(name => delete counts[name]),
    mixin: {
      updated() {
        const name = this.$options.__name
        if (name) counts[name] = (counts[name] || 0) + 1
      }
    }
  }
}

// The store is both mocked for the Options API lists and provided for the
// script setup ones: useStore() injects it under the 'store' key.
export const mountEntityList = async (
  component,
  { getters, mixins, props, query, stubs }
) => {
  const store = buildStore(getters)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }]
  })
  if (query) await router.push({ path: '/', query })
  // The task links resolve named routes the test router does not know.
  router.resolve = () => ({ href: '' })
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en: {} },
    missingWarn: false,
    fallbackWarn: false
  })
  const wrapper = shallowMount(component, {
    global: {
      // No task in the rows: task links never resolve a route.
      mixins,
      mocks: { $router: {}, $store: store },
      plugins: [resizableColumn, router, i18n],
      provide: { store },
      stubs: { RouterLink: true, ...stubs }
    },
    props: {
      displaySettings: { showInfos: true },
      isError: false,
      isLoading: false,
      validationColumns: [taskTypeId],
      ...props
    }
  })
  await flushPromises()
  return wrapper
}

// A page calls its list through a template ref, which reaches only what the
// list exposes, where wrapper.vm reads its other setup bindings too: the list
// mounts under a parent holding that ref.
export const mountEntityListInPage = (list, options) =>
  mountEntityList(
    { components: { list }, template: '<list ref="list" />' },
    { ...options, stubs: { [list.__name]: false, ...options.stubs } }
  )
