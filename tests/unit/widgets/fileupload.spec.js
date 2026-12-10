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

  // A drop skips the picker, which offers only the files the input accepts.
  test('keeps the first dropped file that a single input accepts', async () => {
    const wrapper = mountUpload({ accept: '.hdr' })
    const files = [
      new File([''], 'sky.png'),
      new File([''], 'sky.hdr'),
      new File([''], 'room.hdr')
    ]

    await wrapper.trigger('drop', { dataTransfer: { files } })

    const [[formData]] = wrapper.emitted('fileselected')
    expect(formData.get('file').name).toBe('sky.hdr')
    expect(wrapper.find('.file-upload-status').text()).toBe('sky.hdr')
  })

  // The form, or Zou, then says why it refuses the file.
  test('keeps the first dropped file when a single input accepts none', async () => {
    const wrapper = mountUpload({ accept: '.hdr' })
    const files = [new File([''], 'sky.png'), new File([''], 'sky.jpg')]

    await wrapper.trigger('drop', { dataTransfer: { files } })

    const [[formData]] = wrapper.emitted('fileselected')
    expect(formData.get('file').name).toBe('sky.png')
  })

  // The picker fires no change when it chooses the file the input holds: a
  // file chosen before a drop or a paste could not be chosen again.
  test.each([
    [
      'dropped',
      (wrapper, files) => wrapper.trigger('drop', { dataTransfer: { files } })
    ],
    ['pasted', (wrapper, files) => wrapper.vm.filesChange(files)]
  ])('empties the file input for files %s', async (_, addFiles) => {
    const wrapper = mountUpload({ accept: '.hdr' })
    await chooseFiles(wrapper, [new File([''], 'a.hdr')])
    const input = wrapper.find('input[type="file"]').element
    const setValue = vi.spyOn(input, 'value', 'set')

    await addFiles(wrapper, [new File([''], 'b.hdr')])

    expect(setValue).toHaveBeenCalledWith('')
    expect(wrapper.find('.file-upload-status').text()).toBe('b.hdr')
  })

  // Once emptied, a multiple input would add the file it held a second time if
  // the user chose it again.
  test('leaves the file input as it is for a file chosen in its picker', async () => {
    const wrapper = mountUpload({ multiple: true })
    const input = wrapper.find('input[type="file"]').element
    const setValue = vi.spyOn(input, 'value', 'set')

    await chooseFiles(wrapper, [new File([''], 'a.png')])

    expect(wrapper.emitted('fileselected')).toHaveLength(1)
    expect(setValue).not.toHaveBeenCalled()
  })

  // A paste of text brings no file: it must not empty the input either.
  test('leaves the file input as it is for a paste without any file', async () => {
    const wrapper = mountUpload({ multiple: true })
    await chooseFiles(wrapper, [new File([''], 'a.png')])
    const input = wrapper.find('input[type="file"]').element
    const setValue = vi.spyOn(input, 'value', 'set')

    wrapper.vm.filesChange([])

    expect(setValue).not.toHaveBeenCalled()
    expect(wrapper.emitted('fileselected')).toHaveLength(1)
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
