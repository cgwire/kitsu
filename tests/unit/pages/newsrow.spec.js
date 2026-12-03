import { shallowMount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@/composables/time', () => ({
  useTime: () => ({ formatTime: () => '' })
}))

import NewsRow from '@/components/pages/news/NewsRow.vue'
import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const taskType = { id: 'task-type-1', name: 'Animation', for_entity: 'Shot' }

const news = {
  id: 'news-1',
  author_id: 'person-1',
  created_at: '2026-09-21T10:00:00',
  episode_id: 'episode-1',
  project_id: 'production-1',
  task_id: 'task-1',
  task_status_id: 'task-status-1',
  task_type_id: taskType.id
}

// jsdom has no IntersectionObserver: the test tells the row when it shows.
let showRow = null
beforeEach(() => {
  showRow = null
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback) {
        showRow = isIntersecting => callback([{ isIntersecting }])
      }
      observe() {}
      disconnect() {}
    }
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const mountRow = (
  taskTypeMap,
  { previewMode = 'comments', row = news, statusMap = new Map() } = {}
) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }]
  })
  const store = createStore({
    getters: {
      personMap: () => new Map(),
      previewFileStatusMap: () => statusMap,
      productionMap: () => new Map(),
      taskStatusMap: () => new Map(),
      taskTypeMap: () => taskTypeMap
    }
  })
  return shallowMount(NewsRow, {
    global: { plugins: [router, store] },
    props: { canvasId: 'canvas-1', news: row, previewMode }
  })
}

describe('NewsRow', () => {
  test('passes the task type scoped to the episode when it is known', () => {
    const wrapper = mountRow(new Map([[taskType.id, taskType]]))

    expect(wrapper.findComponent(TaskTypeName).props('taskType')).toEqual({
      ...taskType,
      episode_id: 'episode-1'
    })
  })

  // A task type created after the tab loaded is absent from the map: the
  // tag must not receive a partial object the widget would turn into a
  // broken link.
  test('passes null when the task type is unknown', () => {
    const wrapper = mountRow(new Map())

    expect(wrapper.findComponent(TaskTypeName).props('taskType')).toBeNull()
  })

  // Zou builds a picture in a job: a news read while it was processing must
  // not undo the ready status the registry got since.
  test('passes the player the statuses the registry knows', async () => {
    const previewFile = { id: 'preview-1', extension: 'png', status: '' }
    const wrapper = mountRow(new Map(), {
      previewMode: 'previews',
      row: {
        ...news,
        preview_file_id: 'preview-1',
        preview_files: [{ ...previewFile, status: 'processing' }]
      },
      statusMap: new Map([['preview-1', 'ready']])
    })
    showRow(true)
    await wrapper.vm.$nextTick()

    expect(wrapper.findComponent(PreviewPlayer).props('previews')).toEqual([
      { ...previewFile, status: 'ready' }
    ])
  })

  // A feed of videos loading at once starves the other requests: only the
  // rows on screen hold a player.
  test('mounts the player only while the row is on screen', async () => {
    const wrapper = mountRow(new Map(), {
      previewMode: 'previews',
      row: { ...news, preview_file_id: 'preview-1', preview_files: [] }
    })
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)

    showRow(true)
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)

    showRow(false)
    await wrapper.vm.$nextTick()
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
  })
})
