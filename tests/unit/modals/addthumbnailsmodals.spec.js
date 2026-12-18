import { CheckIcon } from '@lucide/vue'
import { shallowMount } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import { createStore } from 'vuex'

// Load @/store first (via @/lib/auth) to avoid a circular-import race when
// AddThumbnailsModal transitively imports assets/shots store modules.
import '@/lib/auth'
import assetStore from '@/store/modules/assets'
import shotStore from '@/store/modules/shots'
import { shallowMountWithI18n } from '../fixtures/i18n'

import AddThumbnailsModal from '@/components/modals/AddThumbnailsModal.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import Spinner from '@/components/widgets/Spinner.vue'

const task = { id: 'task-1' }
const asset = {
  id: 'asset-1',
  name: 'Bob',
  asset_type_name: 'Characters',
  validations: new Map([
    ['task-type-1', 'task-1'],
    ['task-type-2', 'task-3']
  ])
}
const otherAsset = {
  id: 'asset-3',
  name: 'Alice',
  asset_type_name: 'Characters',
  validations: new Map([['task-type-1', 'task-2']])
}
const assetWithoutTask = {
  id: 'asset-2',
  name: 'Chair',
  asset_type_name: 'Props',
  validations: new Map()
}

const makeForm = (name, type = 'video/mp4') => {
  const form = new FormData()
  form.append('file', new File(['x'], name, { type }))
  return form
}

describe('AddThumbnailsModal', () => {
  let isLoading, modal, modalRef, wrapper

  beforeEach(() => {
    assetStore.cache.assets = [asset, otherAsset, assetWithoutTask]
    const store = createStore({
      getters: {
        assetValidationColumns: () => ['task-type-1', 'task-type-2'],
        taskMap: () =>
          new Map([
            ['task-1', task],
            ['task-2', { id: 'task-2' }],
            ['task-3', { id: 'task-3' }]
          ]),
        taskTypeMap: () =>
          new Map([
            ['task-type-1', { id: 'task-type-1', name: 'Modeling' }],
            ['task-type-2', { id: 'task-type-2', name: 'Shading' }]
          ])
      }
    })
    // Mounted through a template ref, like the entities mixin reaches it: a
    // <script setup> component only shows what it passes to defineExpose.
    modalRef = ref(null)
    isLoading = ref(false)
    const Host = {
      setup: () => () =>
        h(AddThumbnailsModal, {
          ref: modalRef,
          entityType: 'Asset',
          isLoading: isLoading.value,
          parent: 'assets'
        })
    }
    wrapper = shallowMount(Host, {
      global: {
        plugins: [store],
        stubs: {
          AddThumbnailsModal: false,
          BaseModal: { template: '<div><slot /></div>' },
          FileUpload: {
            name: 'FileUpload',
            template: '<div></div>',
            methods: { reset() {} }
          }
        }
      }
    })
    modal = wrapper.findComponent(AddThumbnailsModal)
  })

  afterEach(() => {
    assetStore.cache.assets = []
  })

  const selectFiles = async forms => {
    wrapper.findComponent({ name: 'FileUpload' }).vm.$emit('fileselected', forms)
    await nextTick()
  }

  const confirm = () => {
    wrapper.findComponent({ name: 'ModalFooter' }).vm.$emit('confirm')
    return modal.emitted('confirm').at(-1)[0]
  }

  it('confirms the files named after an asset, with the task to upload to', async () => {
    const matching = makeForm('Characters_Bob.mp4')
    const withoutTask = makeForm('Props_Chair.mp4')
    const unknown = makeForm('Props_Table.mp4')
    await selectFiles([matching, withoutTask, unknown])

    expect(
      wrapper.findAll('.invalid-files li').map(item => item.text())
    ).toEqual(['Props_Chair.mp4', 'Props_Table.mp4'])
    wrapper.findComponent({ name: 'ModalFooter' }).vm.$emit('confirm')

    const [confirmed] = modal.emitted('confirm')[0]
    expect(confirmed).toEqual([matching])
    expect(confirmed[0].task).toBe(task)
  })

  // The entities mixin drives the upload progress through the modal ref.
  it('exposes the upload progress markers to the parent', async () => {
    await selectFiles([makeForm('Characters_Bob.mp4')])
    expect(wrapper.findComponent(Spinner).exists()).toBe(false)
    expect(wrapper.findComponent(CheckIcon).exists()).toBe(false)

    modalRef.value.markLoading('asset-1')
    await nextTick()
    expect(wrapper.findComponent(Spinner).exists()).toBe(true)
    expect(wrapper.findComponent(CheckIcon).exists()).toBe(false)

    modalRef.value.markUploaded('asset-1')
    await nextTick()
    expect(wrapper.findComponent(CheckIcon).exists()).toBe(true)
  })

  // A failed upload stops the loading on the file it was sending.
  it('drops the upload marker once the loading stops', async () => {
    await selectFiles([makeForm('Characters_Bob.mp4')])
    isLoading.value = true
    modalRef.value.markLoading('asset-1')
    await nextTick()
    expect(wrapper.findComponent(Spinner).exists()).toBe(true)

    isLoading.value = false
    await nextTick()
    expect(wrapper.findComponent(Spinner).exists()).toBe(false)
  })

  // Confirming again after a failed upload must not upload a file twice.
  it('confirms again only the files not uploaded yet', async () => {
    const uploadedForm = makeForm('Characters_Bob.mp4')
    const leftForm = makeForm('Characters_Alice.mp4')
    await selectFiles([uploadedForm, leftForm])
    modalRef.value.markUploaded('asset-1')

    expect(confirm()).toEqual([leftForm])
  })

  it('confirms every file again for another task type', async () => {
    const form = makeForm('Characters_Bob.mp4')
    await selectFiles([form])
    modalRef.value.markUploaded('asset-1')

    await wrapper
      .findComponent(ComboboxTaskType)
      .vm.$emit('update:modelValue', 'task-type-2')

    expect(confirm()).toEqual([form])
    expect(form.task).toEqual({ id: 'task-3' })
  })
})

describe('AddThumbnailsModal, shots of a TV show', () => {
  const shot = {
    id: 'shot-1',
    name: 'SH01',
    sequence_name: 'SQ01',
    episode_name: 'E01',
    validations: new Map([['task-type-1', 'task-1']])
  }
  const otherEpisodeShot = { ...shot, id: 'shot-2', episode_name: 'E02' }

  afterEach(() => {
    shotStore.cache.shots = []
  })

  it('matches the files on the episode, sequence and shot names', async () => {
    shotStore.cache.shots = [shot, otherEpisodeShot]
    const store = createStore({
      getters: {
        shotValidationColumns: () => ['task-type-1'],
        taskMap: () => new Map([['task-1', task]]),
        taskTypeMap: () =>
          new Map([['task-type-1', { id: 'task-type-1', name: 'Anim' }]])
      }
    })
    const wrapper = shallowMount(AddThumbnailsModal, {
      props: { entityType: 'Shot', parent: 'shots_tvshow' },
      global: {
        plugins: [store],
        stubs: {
          BaseModal: { template: '<div><slot /></div>' },
          FileUpload: {
            name: 'FileUpload',
            template: '<div></div>',
            methods: { reset() {} }
          }
        }
      }
    })
    const matching = makeForm('E02_SQ01_SH01.mp4')
    wrapper
      .findComponent({ name: 'FileUpload' })
      .vm.$emit('fileselected', [matching, makeForm('SQ01_SH01.mp4')])
    await nextTick()
    wrapper.findComponent({ name: 'ModalFooter' }).vm.$emit('confirm')

    const [confirmed] = wrapper.emitted('confirm')[0]
    expect(confirmed).toEqual([matching])
    expect(confirmed[0].asset.id).toBe('shot-2')
  })
})

// A drop brings files of any format, unlike the picker: Zou would refuse
// some, and turn the others (a PDF, an archive) into an empty thumbnail.
describe('AddThumbnailsModal, file of another format', () => {
  let store, wrapper

  const mountModal = (stubs = {}) =>
    shallowMountWithI18n(AddThumbnailsModal, {
      props: { entityType: 'Asset', parent: 'assets' },
      global: {
        plugins: [store],
        stubs: {
          BaseModal: { template: '<div><slot /></div>' },
          FileUpload: {
            name: 'FileUpload',
            template: '<div></div>',
            methods: { reset() {} }
          },
          ...stubs
        }
      }
    })

  beforeEach(() => {
    assetStore.cache.assets = [asset, otherAsset]
    store = createStore({
      getters: {
        assetValidationColumns: () => ['task-type-1'],
        taskMap: () =>
          new Map([
            ['task-1', task],
            ['task-2', { id: 'task-2' }]
          ]),
        taskTypeMap: () =>
          new Map([['task-type-1', { id: 'task-type-1', name: 'Modeling' }]])
      }
    })
    wrapper = mountModal()
  })

  afterEach(() => {
    assetStore.cache.assets = []
  })

  const selectFiles = async forms => {
    wrapper.findComponent({ name: 'FileUpload' }).vm.$emit('fileselected', forms)
    await nextTick()
  }

  const unsupportedError = name =>
    `"${name}" cannot be added: its file format is not supported.`

  const errorTexts = () => wrapper.findAll('.error').map(error => error.text())

  it('keeps it out of the selection and names it', async () => {
    const pdfForm = makeForm('Characters_Bob.pdf', 'application/pdf')
    const movieForm = makeForm('Characters_Alice.MOV', 'video/quicktime')
    await selectFiles([pdfForm, movieForm])

    expect(errorTexts()).toEqual([unsupportedError('Characters_Bob.pdf')])
    expect(wrapper.find('.invalid-files').exists()).toBe(false)
    wrapper.findComponent({ name: 'ModalFooter' }).vm.$emit('confirm')
    expect(wrapper.emitted('confirm')[0][0]).toEqual([movieForm])
  })

  it('names a refused file in its error only', async () => {
    wrapper = mountModal({ FileUpload: false })
    const pdf = new File(['x'], 'Characters_Bob.pdf', {
      type: 'application/pdf'
    })
    await wrapper
      .find('.dropbox')
      .trigger('drop', { dataTransfer: { files: [pdf] } })

    expect(errorTexts()).toEqual([unsupportedError('Characters_Bob.pdf')])
    expect(wrapper.text().match(/Characters_Bob\.pdf/g)).toHaveLength(1)
  })

  it('takes every picture and movie Zou makes a thumbnail of', async () => {
    const movieForm = makeForm('Characters_Bob.webm', 'video/webm')
    const pictureForm = makeForm('Characters_Alice.jpe', '')
    await selectFiles([movieForm, pictureForm])

    expect(errorTexts()).toEqual([])
    expect(
      wrapper.findComponent({ name: 'FileUpload' }).attributes('accept')
    ).toContain('.webm')
    wrapper.findComponent({ name: 'ModalFooter' }).vm.$emit('confirm')
    expect(wrapper.emitted('confirm')[0][0]).toEqual([movieForm, pictureForm])
  })

  it('names only the files of the last pick', async () => {
    await selectFiles([makeForm('Characters_Bob.pdf', 'application/pdf')])
    expect(errorTexts()).toEqual([unsupportedError('Characters_Bob.pdf')])

    await selectFiles([makeForm('Characters_Alice.mov', 'video/quicktime')])
    expect(errorTexts()).toEqual([])
  })

  it('forgets the refused files when it opens again', async () => {
    await selectFiles([makeForm('Characters_Bob.7z', '')])
    expect(errorTexts()).toEqual([unsupportedError('Characters_Bob.7z')])

    await wrapper.setProps({ active: true })
    expect(errorTexts()).toEqual([])
  })
})
