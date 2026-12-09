import { mount } from '@vue/test-utils'
import { h } from 'vue'

import i18n, { loadLocaleMessages } from '@/lib/i18n'

import { mountWithI18n } from '../fixtures/i18n'

import FileUpload from '@/components/widgets/FileUpload.vue'

describe('FileUpload', () => {
  const mountUpload = (props = {}) =>
    mount(FileUpload, { props: { label: 'Browse', ...props } })

  // jsdom builds no FileList: the input reads a plain array.
  const chooseFiles = (wrapper, files) => {
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: files
    })
    return input.trigger('change')
  }

  afterEach(() => {
    i18n.global.locale.value = 'en'
  })

  test('selects the dropped file', async () => {
    const wrapper = mountUpload()
    const file = new File(['Type,Name'], 'import.csv')

    await wrapper.trigger('drop', { dataTransfer: { files: [file] } })

    const [[formData]] = wrapper.emitted('fileselected')
    expect(formData.get('file').name).toBe('import.csv')
  })

  // A drop skips the picker, which gives a single input one file: the label
  // named the last file of the drop and the first one was sent.
  test('keeps the first file of a drop on a single input', async () => {
    const wrapper = mountUpload()
    const files = [new File([''], 'room.usdz'), new File([''], 'sky.hdr')]

    await wrapper.trigger('drop', { dataTransfer: { files } })

    const [[formData]] = wrapper.emitted('fileselected')
    expect(formData.get('file').name).toBe('room.usdz')
    expect(wrapper.find('.file-upload-status').text()).toBe('room.usdz')
  })

  test('sends every file of a drop on a multiple input', async () => {
    const wrapper = mountUpload({ multiple: true })
    const files = [new File([''], 'a.png'), new File([''], 'b.png')]

    await wrapper.trigger('drop', { dataTransfer: { files } })

    const [[forms]] = wrapper.emitted('fileselected')
    expect(forms.map(form => form.get('file').name)).toEqual([
      'a.png',
      'b.png'
    ])
  })

  // A drop of text or of a link holds no file.
  test('ignores a drop without any file', async () => {
    const wrapper = mountUpload()

    await wrapper.trigger('drop', { dataTransfer: { files: [] } })

    expect(wrapper.emitted('fileselected')).toBeUndefined()
  })

  // Chromium before 150 empties the input when its picker is cancelled,
  // then fires a change without any file.
  test('keeps the chosen file when the file picker is cancelled', async () => {
    const wrapper = mountUpload()

    await chooseFiles(wrapper, [new File([''], 'sky.hdr')])
    await chooseFiles(wrapper, [])

    expect(wrapper.emitted('fileselected')).toHaveLength(1)
    expect(wrapper.find('.file-upload-status').text()).toBe('sky.hdr')
  })

  test('keeps the files of a multiple input when the picker is cancelled', async () => {
    const wrapper = mountUpload({ multiple: true })
    const files = [new File([''], 'a.png'), new File([''], 'b.png')]

    await chooseFiles(wrapper, files)
    await chooseFiles(wrapper, [])

    expect(wrapper.emitted('fileselected')).toHaveLength(1)
    expect(wrapper.find('.file-upload-status').text()).toBe(
      'main.files_selected'
    )
  })

  // Korean puts the count after the noun, with a counter.
  test('lets the language place the number of selected files', async () => {
    await loadLocaleMessages('ko')
    i18n.global.locale.value = 'ko'
    const wrapper = mountWithI18n({
      render: () => h(FileUpload, { label: 'Browse', multiple: true })
    })
    const files = [new File([''], 'a.png'), new File([''], 'b.png')]

    await wrapper.trigger('drop', { dataTransfer: { files } })

    expect(wrapper.find('.file-upload-status').text()).toBe('파일 2개 선택됨')
  })
})
