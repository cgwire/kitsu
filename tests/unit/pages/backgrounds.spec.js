import { flushPromises } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('@/store/api/backgrounds', () => ({
  default: { newBackground: vi.fn(), uploadBackgroundImage: vi.fn() }
}))

import backgroundApi from '@/store/api/backgrounds'
import backgroundsModule from '@/store/modules/backgrounds'

import BackgroundList from '@/components/lists/BackgroundList.vue'
import EditBackgroundModal from '@/components/modals/EditBackgroundModal.vue'
import Backgrounds from '@/components/pages/Backgrounds.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }]
})

const background = { id: 'bg-1', name: 'Studio sky' }

const FILE_ERROR = '"sky.hdr" could not be saved. Is it a valid HDRi file?'
const NAME_ERROR =
  'An error occurred while saving this background. Is this name already used by another background, maybe an archived one?'
const SAVE_ERROR = 'An error occurred while saving this background.'

const failingStore = error => {
  const store = createStore({
    getters: {
      archivedBackgrounds: () => [],
      backgrounds: () => [background]
    }
  })
  store.dispatch = vi.fn(action =>
    ['loadProductionLinks', 'loadProjectTemplates'].includes(action)
      ? Promise.resolve([])
      : Promise.reject(error)
  )
  return store
}

let wrapper = null

const mountPage = async store => {
  await router.push('/backgrounds')
  await router.isReady()
  wrapper = shallowMountWithI18n(Backgrounds, {
    global: { plugins: [store, router], stubs: { PanelLayout: false } }
  })
  await flushPromises()
}

const failSave = async (kind, error, store = failingStore(error)) => {
  await mountPage(store)
  if (kind === 'new') {
    wrapper.findComponent(ListPageHeader).vm.$emit('new-clicked')
  } else {
    wrapper.findComponent(BackgroundList).vm.$emit('edit-clicked', background)
  }
  await flushPromises()
  const file = new FormData()
  file.append('file', new File(['x'], 'sky.hdr'))
  const modal = wrapper.findComponent(EditBackgroundModal)

  modal.vm.$emit('confirm', {
    name: 'Sky',
    file: kind === 'new' ? file : null
  })
  await flushPromises()

  expect(console.error).toHaveBeenCalledWith(error)
  return modal
}

const failure = props => Object.assign(new Error('Request failed'), props)

describe('pages/Backgrounds', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
  })

  // Every failure showed the duplicate-name error, a refused file included.
  test.each([
    [
      'new',
      'a file Zou refuses',
      { status: 400, isUploadError: true },
      FILE_ERROR
    ],
    ['new', 'a name Zou refuses', { status: 400 }, NAME_ERROR],
    ['new', 'a server error', { status: 500 }, SAVE_ERROR],
    ['new', 'an upload cut short', { isUploadError: true }, SAVE_ERROR],
    ['edit', 'a name Zou refuses', { status: 400 }, NAME_ERROR],
    ['edit', 'a server error', { status: 502 }, SAVE_ERROR]
  ])('the %s form shows its own error for %s', async (kind, _, props, text) => {
    const modal = await failSave(kind, failure(props))

    expect(modal.props()).toMatchObject({ isError: true, errorText: text })
  })

  // The page tells a refused file from a refused name by the mark that the
  // store puts on a failed upload.
  test('names the file that the store could not upload', async () => {
    const refusal = failure({ status: 400 })
    backgroundApi.newBackground.mockResolvedValue({ id: 'bg-2', name: 'Sky' })
    backgroundApi.uploadBackgroundImage.mockRejectedValue(refusal)
    const store = createStore({ modules: { backgrounds: backgroundsModule } })

    const modal = await failSave('new', refusal, store)

    const upload = backgroundApi.uploadBackgroundImage
    expect(upload).toHaveBeenCalledExactlyOnceWith(
      { id: 'bg-2', name: 'Sky' },
      expect.any(FormData)
    )
    expect(upload.mock.calls[0][1].get('file').name).toBe('sky.hdr')
    expect(modal.props()).toMatchObject({
      isError: true,
      errorText: FILE_ERROR
    })
  })
})
