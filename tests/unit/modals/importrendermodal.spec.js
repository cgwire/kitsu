vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/productions/p1/shots', params: {} })
}))

import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {},
  missingWarn: false,
  fallbackWarn: false
})

const store = createStore({
  getters: {
    assetMetadataDescriptors: () => [],
    editMetadataDescriptors: () => [],
    episodeMetadataDescriptors: () => [],
    sequenceMetadataDescriptors: () => [{ name: 'Contractor' }],
    shotMetadataDescriptors: () => [],
    taskMetadataDescriptors: () => []
  }
})

// The customer file ended with a spreadsheet total row, and held a
// sequence placeholder line: both have no shot name.
const parsedCsv = () => [
  ['Sequence', 'Name', 'Frames'],
  ['0010', '00010', '198'],
  ['0040', '', ''],
  ['', '', ''],
  ['', '', '113443']
]

const mountModal = (props = {}) =>
  mount(ImportRenderModal, {
    props: {
      active: true,
      columns: ['Sequence', 'Name', 'Frames'],
      dataMatchers: ['Sequence', 'Name'],
      parsedCsv: parsedCsv(),
      ...props
    },
    global: { plugins: [store, i18n] }
  })

// Shows the parameters too, so the line numbers handed to $t are checked.
const $t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key)

const rows = wrapper => wrapper.findAll('tbody tr')
const isConfirmDisabled = wrapper =>
  wrapper.findComponent(ModalFooter).props('isDisabled')

describe('ImportRenderModal', () => {
  describe('metadata columns', () => {
    const mountWithColumn = props =>
      mount(ImportRenderModal, {
        props: {
          active: true,
          columns: ['Name'],
          dataMatchers: ['Name'],
          parsedCsv: [
            ['Name', 'Contractor'],
            ['SQ01', 'Studio']
          ],
          ...props
        },
        global: { plugins: [store, i18n] }
      })
    const contractorColumn = wrapper => wrapper.findAll('colgroup col')[1]

    // The route of the sequences of a TV show holds "episodes" too.
    test('come from the entity type the page gives', () => {
      const wrapper = mountWithColumn({ entityType: 'Sequence' })

      expect(contractorColumn(wrapper).classes()).not.toContain('ignored')
    })

    test('come from the route without an entity type', () => {
      const wrapper = mountWithColumn()

      expect(contractorColumn(wrapper).classes()).toContain('ignored')
    })
  })

  describe('required values', () => {
    test('flags the lines missing a required value and blocks the import', () => {
      const wrapper = mountModal({ requiredValues: ['Sequence', 'Name'] })

      const flagged = rows(wrapper).map(row => row.classes('incomplete'))
      expect(flagged).toEqual([false, true, false, true])
      expect(wrapper.text()).toContain('main.csv.missing_values')
      expect(isConfirmDisabled(wrapper)).toBe(true)
    })

    test('lets the import through when every line has its values', () => {
      const wrapper = mountModal({
        parsedCsv: parsedCsv().slice(0, 2),
        requiredValues: ['Sequence', 'Name']
      })

      expect(wrapper.find('tr.incomplete').exists()).toBe(false)
      expect(wrapper.text()).not.toContain('main.csv.missing_values')
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })

    // The user fixes their own file: lines are counted as in it, empty
    // ones included.
    test('gives the line numbers of the file', () => {
      const wrapper = mount(ImportRenderModal, {
        props: {
          active: true,
          columns: ['Sequence', 'Name', 'Frames'],
          dataMatchers: ['Sequence', 'Name'],
          requiredValues: ['Sequence', 'Name'],
          parsedCsv: [
            ['Sequence', 'Name', 'Frames'],
            ['0010', '00010', '198'],
            [''],
            ['0040', '', ''],
            ['', '', '113443']
          ]
        },
        global: { plugins: [store, i18n], mocks: { $t } }
      })

      const flagged = rows(wrapper).map(row => row.classes('incomplete'))
      expect(flagged).toEqual([false, true, true])
      expect(wrapper.text()).toContain('"count":2')
      expect(wrapper.text()).toContain('"lines":"4, 5"')
    })

    // A line without separator is uploaded too, and Zou rejects it.
    test('flags a line holding a single cell', () => {
      const wrapper = mountModal({
        parsedCsv: [['Sequence', 'Name'], ['SQ01', 'SH01'], ['Total']],
        requiredValues: ['Sequence', 'Name']
      })

      const flagged = rows(wrapper).map(row => row.classes('incomplete'))
      expect(flagged).toEqual([false, true])
      expect(isConfirmDisabled(wrapper)).toBe(true)
    })

    test('checks nothing when the import requires no value', () => {
      const wrapper = mountModal()

      expect(wrapper.find('tr.incomplete').exists()).toBe(false)
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })
  })

  describe('missing required columns', () => {
    const withoutName = () => [
      ['Sequence', 'Frames'],
      ['0010', '198']
    ]

    test('let the import through by default', () => {
      const wrapper = mountModal({ parsedCsv: withoutName() })

      expect(wrapper.find('th.required-header').text()).toBe('Name')
      expect(wrapper.text()).not.toContain('main.csv.missing_columns')
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })

    test('block the import when the page asks for it', () => {
      const wrapper = mountModal({
        blockMissingColumns: true,
        parsedCsv: withoutName()
      })

      expect(isConfirmDisabled(wrapper)).toBe(true)
    })

    test('name the missing columns that block the import', () => {
      const wrapper = mount(ImportRenderModal, {
        props: {
          active: true,
          blockMissingColumns: true,
          columns: ['Sequence', 'Name', 'Frames'],
          dataMatchers: ['Sequence', 'Name'],
          parsedCsv: [['Frames'], ['198']]
        },
        global: { plugins: [store, i18n], mocks: { $t } }
      })

      expect(wrapper.find('.import-error').text()).toBe(
        'main.csv.missing_columns {"columns":"Sequence, Name","count":2}'
      )
    })

    test('block nothing once every required column is there', () => {
      const wrapper = mountModal({
        blockMissingColumns: true,
        parsedCsv: parsedCsv().slice(0, 2)
      })

      expect(wrapper.text()).not.toContain('main.csv.missing_columns')
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })
  })

  // A page leaves a column unmatched on purpose: under the menu that can
  // match it, the column keeps the name it has in the file.
  describe('file headers', () => {
    const headerTexts = wrapper =>
      wrapper
        .findAll('thead th')
        .filter(th => th.find('.render-select').exists())
        .map(th => th.element.lastChild.textContent.trim())

    test('name a column the page left unmatched', () => {
      const wrapper = mountModal({
        parsedCsv: [
          ['Sequence', 'Name', 'main.csv.unknown'],
          ['0010', '00010', '198']
        ],
        fileHeaders: ['Séquence', 'Nom', 'Images']
      })

      expect(headerTexts(wrapper)).toEqual(['Sequence', 'Name', 'Images'])
    })

    test('call an unmatched column unknown without them', () => {
      const wrapper = mountModal({
        parsedCsv: [
          ['Sequence', 'Name', 'main.csv.unknown'],
          ['0010', '00010', '198']
        ]
      })

      expect(headerTexts(wrapper)).toEqual([
        'Sequence',
        'Name',
        'main.csv.unknown'
      ])
    })

    const mountWithRealDate = () =>
      mountModal({
        columns: ['Sequence', 'Name', 'WIP date'],
        parsedCsv: [
          ['Sequence', 'Name', 'main.csv.unknown'],
          ['0010', '00010', '2024-01-05']
        ],
        fileHeaders: ['Séquence', 'Nom', 'Date de WIP']
      })
    const pickColumn = (wrapper, index, label) =>
      wrapper.findAll('thead select')[index].setValue(label)
    const confirmedHeaders = wrapper => {
      wrapper.findComponent(ModalFooter).vm.$emit('confirm')
      return wrapper.emitted('confirm').at(-1)[0][0]
    }

    // The menu tells where the column goes, the header where it comes from.
    test('send a picked column under the name Zou reads', async () => {
      const wrapper = mountWithRealDate()

      await pickColumn(wrapper, 2, 'WIP date')

      expect(headerTexts(wrapper)).toEqual(['Sequence', 'Name', 'Date de WIP'])
      expect(confirmedHeaders(wrapper)).toEqual([
        'Sequence',
        'Name',
        'WIP date'
      ])
    })

    test('name the column of the file again once set back to Choose', async () => {
      const wrapper = mountWithRealDate()

      await pickColumn(wrapper, 2, 'WIP date')
      await pickColumn(wrapper, 2, 'main.csv.choose')

      expect(headerTexts(wrapper)).toEqual(['Sequence', 'Name', 'Date de WIP'])
      expect(confirmedHeaders(wrapper)).toEqual([
        'Sequence',
        'Name',
        'main.csv.unknown'
      ])
    })

    test('name a column set to Choose as the page sent it without them', async () => {
      const wrapper = mountModal({
        parsedCsv: [
          ['Sequence', 'Name', 'Frames', 'Cut File Name'],
          ['0010', '00010', '198', 'pull_054.tsv']
        ]
      })

      await pickColumn(wrapper, 2, 'main.csv.choose')
      await pickColumn(wrapper, 3, 'main.csv.choose')

      expect(headerTexts(wrapper)).toEqual([
        'Sequence',
        'Name',
        'Frames',
        'Cut File Name'
      ])
      expect(confirmedHeaders(wrapper)).toEqual([
        'Sequence',
        'Name',
        'main.csv.unknown',
        'main.csv.unknown'
      ])
    })

    test('name a picked column as the page sent it without them', async () => {
      const wrapper = mountModal({
        parsedCsv: [
          ['Sequence', 'Name', 'Duration'],
          ['0010', '00010', '82']
        ]
      })

      await pickColumn(wrapper, 2, 'Frames')

      expect(headerTexts(wrapper)).toEqual(['Sequence', 'Name', 'Duration'])
      expect(confirmedHeaders(wrapper)).toEqual(['Sequence', 'Name', 'Frames'])
    })

    test('leave a column without header blank once set to Choose', async () => {
      const wrapper = mountModal({
        parsedCsv: [
          ['Sequence', 'Name', ''],
          ['0010', '00010', 'pull_054.tsv']
        ]
      })

      await pickColumn(wrapper, 2, 'main.csv.choose')

      expect(headerTexts(wrapper)).toEqual(['Sequence', 'Name', '-'])
    })

    // Most pages mount the preview before their first file, then keep it
    // mounted between two files.
    test('name the columns of each new file without them', async () => {
      const wrapper = mountModal({ parsedCsv: [] })

      await wrapper.setProps({
        parsedCsv: [
          ['Sequence', 'Name', 'Frames'],
          ['0010', '00010', '198']
        ]
      })
      await wrapper.setProps({
        parsedCsv: [
          ['Sequence', 'Name', 'Cut Id'],
          ['0010', '00010', 'b4406379']
        ]
      })
      await pickColumn(wrapper, 2, 'main.csv.choose')

      expect(headerTexts(wrapper)).toEqual(['Sequence', 'Name', 'Cut Id'])
    })
  })

  describe('existing entries', () => {
    test('match the right line after an empty one', () => {
      const wrapper = mountModal({
        parsedCsv: [['Sequence', 'Name'], ['SQ01', 'SH01'], [''], ['SQ01', 'SH02']],
        database: { SQ01SH02: true }
      })

      const disabled = rows(wrapper).map(row => row.classes('disabled'))
      expect(disabled).toEqual([false, true])
    })
  })

  describe('upload errors', () => {
    // Kitsu uploads the lines without the empty ones: Zou counts the lines
    // of that file.
    test('highlights the line Zou rejected, with its number in the file', () => {
      const importError = Object.assign(new Error('Bad Request'), {
        isTimeout: false,
        status: 400,
        response: { body: { message: 'Name cannot be empty', line_number: 3 } }
      })
      const wrapper = mount(ImportRenderModal, {
        props: {
          active: true,
          columns: ['Sequence', 'Name'],
          dataMatchers: ['Sequence', 'Name'],
          importError,
          isError: true,
          parsedCsv: [
            ['Sequence', 'Name'],
            ['SQ01', 'SH01'],
            [''],
            ['SQ02', ''],
            ['SQ03', 'SH03']
          ]
        },
        global: { plugins: [store, i18n], mocks: { $t } }
      })

      const highlighted = rows(wrapper).map(row => row.classes('error-row'))
      expect(highlighted).toEqual([false, true, false])
      expect(wrapper.text()).toContain('main.csv.error_line {"line":4}')
    })

    // Zou numbers the physical lines of the upload: a quoted cell holding
    // line breaks spans several, the rejected line comes further down.
    test('finds the rejected line after a cell holding line breaks', () => {
      const importError = Object.assign(new Error('Bad Request'), {
        isTimeout: false,
        status: 400,
        response: { body: { message: 'Name cannot be empty', line_number: 6 } }
      })
      const wrapper = mount(ImportRenderModal, {
        props: {
          active: true,
          columns: ['Sequence', 'Name', 'Description'],
          dataMatchers: ['Sequence', 'Name'],
          importError,
          isError: true,
          parsedCsv: [
            ['Sequence', 'Name', 'Description'],
            ['SQ01', 'SH01', 'Wide shot\r\nthen a pan\nto the left\rand back'],
            ['SQ02', '', 'Rejected'],
            ['SQ03', 'SH03', '']
          ]
        },
        global: { plugins: [store, i18n], mocks: { $t } }
      })

      const highlighted = rows(wrapper).map(row => row.classes('error-row'))
      expect(highlighted).toEqual([false, true, false])
      expect(wrapper.text()).toContain('main.csv.error_line {"line":3}')
    })

    // Most pages keep the last error in their props until the next upload:
    // the preview of a file sent again must not highlight its line.
    test('forgets the rejected line once the error is dismissed', async () => {
      const importError = Object.assign(new Error('Bad Request'), {
        isTimeout: false,
        status: 400,
        response: { body: { message: 'Name cannot be empty', line_number: 3 } }
      })
      const wrapper = mountModal({ importError, isError: true })
      expect(rows(wrapper).map(row => row.classes('error-row'))).toContain(true)

      await wrapper.setProps({ isError: false })

      expect(
        rows(wrapper).map(row => row.classes('error-row'))
      ).not.toContain(true)
    })

    test('a timed out import says it continues in the background', () => {
      const importError = Object.assign(new Error('Response timeout'), {
        isTimeout: true
      })
      const wrapper = mountModal({ importError, isError: true })

      expect(wrapper.text()).toContain('main.csv.error_timeout')
      expect(wrapper.text()).toContain('main.csv.error_timeout_hint')
      expect(wrapper.text()).not.toContain('main.csv.error_upload')
      // Importing again right away would race the running import.
      expect(isConfirmDisabled(wrapper)).toBe(true)
    })

    test('a rejected import keeps the upload error', () => {
      const importError = Object.assign(new Error('Bad Request'), {
        isTimeout: false,
        status: 400,
        response: { body: { message: 'Name cannot be empty', line_number: 3 } }
      })
      const wrapper = mountModal({ importError, isError: true })

      expect(wrapper.text()).toContain('main.csv.error_upload')
      expect(wrapper.text()).toContain('Name cannot be empty')
      expect(wrapper.text()).not.toContain('main.csv.error_timeout')
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })
  })

  describe('imported rows', () => {
    const mountImported = props =>
      mount(ImportRenderModal, {
        props: {
          active: true,
          columns: ['Sequence', 'Name', 'Frames'],
          dataMatchers: ['Sequence', 'Name'],
          parsedCsv: parsedCsv().slice(0, 2),
          ...props
        },
        global: { plugins: [store, i18n], mocks: { $t } }
      })

    test('show nothing by default', () => {
      const wrapper = mountImported()

      expect(wrapper.find('.import-success').exists()).toBe(false)
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })

    test('confirm the import with its row count', () => {
      const wrapper = mountImported({ importedRows: 2 })

      expect(wrapper.find('.import-success').text()).toBe(
        'main.csv.import_success {"count":2}'
      )
      // Confirming again would import the same rows a second time.
      expect(isConfirmDisabled(wrapper)).toBe(true)
    })
  })
})
