vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/productions/p1/shots', params: {} })
}))

import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import Combobox from '@/components/widgets/Combobox.vue'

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
    sequenceMetadataDescriptors: () => [
      { name: 'Contractor', field_name: 'contractor' }
    ],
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

  // Zou imports these lines in turn: it skips the next ones, or they overwrite
  // the first one.
  describe('entries on several lines', () => {
    const mountLines = (parsedCsv, props = {}) =>
      mount(ImportRenderModal, {
        props: {
          active: true,
          columns: ['Sequence', 'Name', 'Frames'],
          dataMatchers: ['Sequence', 'Name'],
          parsedCsv,
          ...props
        },
        global: { plugins: [store, i18n], mocks: { $t } }
      })
    const warning = wrapper => wrapper.find('.import-error.is-warning')
    const listed = wrapper =>
      wrapper
        .findAll('.duplicate-entries li')
        .map(item =>
          JSON.parse(item.text().replace('main.csv.duplicate_entry_lines ', ''))
        )

    // The user reads the lines of their own file, empty ones included.
    test('are named with their lines, and the import stays possible', () => {
      const wrapper = mountLines([
        ['Sequence', 'Name', 'Frames'],
        ['SQ01', 'SH01', '198'],
        [''],
        ['SQ01', 'SH02', '24'],
        ['SQ01', 'SH03', '12'],
        ['SQ01', 'SH02', '48'],
        ['SQ01', 'SH01', ''],
        ['SQ01', 'SH01', '99']
      ])

      expect(warning(wrapper).text()).toContain(
        'main.csv.duplicate_entries {"count":2}'
      )
      expect(listed(wrapper)).toEqual([
        { name: 'SQ01 / SH01', lines: '2, 7, 8' },
        { name: 'SQ01 / SH02', lines: '4, 6' }
      ])
      expect(isConfirmDisabled(wrapper)).toBe(false)
    })

    // The last two pairs read the same once joined, without or with a space.
    test('leave out the lines that differ by one of their columns', () => {
      const wrapper = mountLines([
        ['Sequence', 'Name'],
        ['SQ01', 'SH01'],
        ['SQ02', 'SH01'],
        ['1', '11'],
        ['11', '1'],
        ['SQ 1', '2'],
        ['SQ', '1 2']
      ])

      expect(warning(wrapper).exists()).toBe(false)
    })

    test('leave out the lines that name no entry', () => {
      const wrapper = mountLines([
        ['Sequence', 'Name', 'Frames'],
        ['0040', '', ''],
        ['0040', '', ''],
        ['', '', '113443'],
        ['', '', '113443'],
        ['Total'],
        ['Total']
      ])

      expect(warning(wrapper).exists()).toBe(false)
    })

    // Without its sequences, a file seems to hold the same shot many times.
    test('wait for the columns that name them', async () => {
      const wrapper = mountLines([
        ['Séquence', 'Name'],
        ['SQ01', 'SH01'],
        ['SQ02', 'SH01'],
        ['SQ01', 'SH01']
      ])
      expect(warning(wrapper).exists()).toBe(false)

      await wrapper.findAll('thead select')[0].setValue('Sequence')

      expect(listed(wrapper)).toEqual([
        { name: 'SQ01 / SH01', lines: '2, 4' }
      ])
    })

    // Zou then takes both lines for the same asset.
    test.each([
      [
        'a blank episode',
        ['Episode', 'Type', 'Name'],
        ['', 'Props', 'Gun'],
        ['', 'Props', 'Gun']
      ],
      [
        'a line that ends before its episode',
        ['Type', 'Name', 'Episode'],
        ['Props', 'Gun', ''],
        ['Props', 'Gun']
      ],
      [
        'no episode column',
        ['Type', 'Name'],
        ['Props', 'Gun'],
        ['Props', 'Gun']
      ]
    ])('include those with %s', (label, ...parsedCsv) => {
      const wrapper = mountLines(parsedCsv, {
        columns: ['Episode', 'Type', 'Name'],
        dataMatchers: ['Episode', 'Type', 'Name']
      })

      expect(listed(wrapper)).toEqual([{ name: 'Props / Gun', lines: '2, 3' }])
    })

    test('wait for the episode the page requires', () => {
      const wrapper = mountLines(
        [
          ['Sequence', 'Name'],
          ['SQ01', 'SH01'],
          ['SQ01', 'SH01']
        ],
        {
          columns: ['Episode', 'Sequence', 'Name'],
          dataMatchers: ['Episode', 'Sequence', 'Name'],
          requiredValues: ['Episode', 'Sequence', 'Name']
        }
      )

      expect(warning(wrapper).exists()).toBe(false)
    })

    test('are told apart by an optional matcher of the file', () => {
      const props = {
        columns: ['Parent', 'Entity'],
        dataMatchers: ['Entity'],
        optionalMatchers: ['Parent'],
        requiredValues: ['Entity']
      }
      const withParent = mountLines(
        [
          ['Entity', 'Parent'],
          ['SQ01', 'E01'],
          ['SQ01', 'E02'],
          ['SQ01', 'E01']
        ],
        props
      )
      const withoutParent = mountLines([['Entity'], ['SQ01'], ['SQ01']], props)

      expect(listed(withParent)).toEqual([
        { name: 'E01 / SQ01', lines: '2, 4' }
      ])
      expect(listed(withoutParent)).toEqual([{ name: 'SQ01', lines: '2, 3' }])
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

    // Zou refuses a file without the occurrences of a casting, a column that
    // names no entry.
    test('come with the other ones the page requires', () => {
      const wrapper = mountModal({
        columns: ['Sequence', 'Name', 'Frames', 'FPS'],
        parsedCsv: [['Sequence'], ['0010']],
        requiredColumns: ['Frames']
      })
      const headers = type =>
        wrapper.findAll(`th.${type}-header`).map(header => header.text())

      expect(headers('required')).toEqual(['Name', 'Frames'])
      expect(headers('optional')).toEqual(['FPS'])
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

  describe('columns to create', () => {
    const clientFile = () => [
      ['Name', 'Start TC', 'Contractor', 'Duration', 'Circle Take', 'Notes'],
      ['SH01', '09:39:30:04', 'Studio', '82', 'True', ''],
      ['SH02', '09:40:00:00', 'Studio', '40', 'False', '']
    ]
    const mountCreating = (props = {}, global = {}) =>
      mount(ImportRenderModal, {
        props: {
          active: true,
          canCreateColumns: true,
          columns: ['Name'],
          dataMatchers: ['Name'],
          entityType: 'Sequence',
          parsedCsv: clientFile(),
          ...props
        },
        global: { plugins: [store, i18n], ...global }
      })
    const listed = wrapper =>
      wrapper.findAll('.new-column').map(row => ({
        name: row.find('label').text(),
        type: row.findComponent(Combobox).exists()
          ? row.findComponent(Combobox).props('modelValue')
          : null,
        detail: row.find('.new-column-detail').text()
      }))
    const tick = (wrapper, name) =>
      wrapper
        .findAll('.new-column')
        .find(row => row.find('label').text() === name)
        .find('input[type="checkbox"]')
        .setValue(true)
    const columnStates = wrapper =>
      wrapper.findAll('colgroup col').map(col => col.classes().join(' '))
    const confirmedColumns = wrapper => {
      wrapper.findComponent(ModalFooter).vm.$emit('confirm')
      return wrapper.emitted('confirm').at(-1)[2]
    }

    test('show no list without the prop', () => {
      const wrapper = mountCreating({ canCreateColumns: false })

      expect(wrapper.find('.new-columns').exists()).toBe(false)
      expect(confirmedColumns(wrapper)).toEqual([])
    })

    test('list the columns the production lacks, with a sample and a type', () => {
      const wrapper = mountCreating({}, { mocks: { $t } })

      expect(wrapper.find('.new-columns-title').text()).toBe(
        'main.csv.new_columns {"count":4}'
      )
      expect(listed(wrapper)).toEqual([
        { name: 'Start TC', type: 'string', detail: '09:39:30:04' },
        { name: 'Duration', type: 'number', detail: '82' },
        { name: 'Circle Take', type: 'boolean', detail: 'True' },
        { name: 'Notes', type: 'string', detail: 'main.csv.empty_column' }
      ])
    })

    // The export writes the time spent, which Zou does not import, and Zou
    // reads In as the frame in.
    test('leave out the columns the page reserves', () => {
      const wrapper = mountCreating({
        parsedCsv: [
          ['Name', 'Time', 'In', 'Start TC'],
          ['SH01', '2', '1001', '09:39:30:04']
        ],
        reservedColumns: ['Time', 'In']
      })

      expect(listed(wrapper).map(column => column.name)).toEqual(['Start TC'])
    })

    // The page sends the file once the columns are created: a file picked
    // meanwhile would not be the one imported.
    test('turn the re-upload off while the import runs', async () => {
      const wrapper = mountCreating({ isLoading: true })
      const reupload = wrapper.find('.render-footer > button')

      expect(reupload.element.disabled).toBe(true)

      await wrapper.setProps({ isLoading: false })

      expect(reupload.element.disabled).toBe(false)
    })

    // The upload drops the Episode column of a film.
    test('leave out the Episode column and the columns matched or set to Choose', async () => {
      const wrapper = mountCreating({
        columns: ['Name', 'Frames'],
        parsedCsv: [
          ['Name', 'Episode', 'Duration', 'Tape', 'Clipname', ''],
          ['SH01', 'E01', '82', 'A001', 'A001C003', 'x']
        ]
      })

      await wrapper.findAll('thead select')[2].setValue('Frames')
      await wrapper.findAll('thead select')[3].setValue('main.csv.choose')

      expect(listed(wrapper).map(column => column.name)).toEqual(['Clipname'])
    })

    test('turn down the names Zou would refuse, with the reason', () => {
      const longName = 'A'.repeat(121)
      const wrapper = mountCreating({
        parsedCsv: [
          ['Name', 'frame-in', 'contractor!', 'Notes', 'notes', longName],
          ['SH01', '1001', 'Studio', 'a', 'b', 'c']
        ]
      })

      expect(listed(wrapper)).toEqual([
        {
          name: 'frame-in',
          type: null,
          detail: 'productions.metadata.built_in_name'
        },
        {
          name: 'contractor!',
          type: null,
          detail: 'productions.metadata.taken_name'
        },
        { name: 'Notes', type: 'string', detail: 'a' },
        { name: 'notes', type: null, detail: 'main.csv.duplicate_column' },
        { name: longName, type: null, detail: 'main.csv.long_column_name' }
      ])
      const checkboxes = wrapper.findAll('.new-column input[type="checkbox"]')
      expect(checkboxes.map(box => box.element.disabled)).toEqual([
        true,
        true,
        false,
        true,
        true
      ])
    })

    test('tick nothing by default', () => {
      const wrapper = mountCreating()

      expect(
        wrapper
          .findAll('.new-column input[type="checkbox"]')
          .map(box => box.element.checked)
      ).toEqual([false, false, false, false])
      expect(columnStates(wrapper)).toEqual([
        '',
        'ignored',
        '',
        'ignored',
        'ignored',
        'ignored'
      ])
    })

    test('mark a ticked column as one to create', async () => {
      const wrapper = mountCreating()

      await tick(wrapper, 'Duration')

      expect(columnStates(wrapper)).toEqual([
        '',
        'ignored',
        '',
        'to-create',
        'ignored',
        'ignored'
      ])
      expect(wrapper.find('.legend-term.to-create').exists()).toBe(true)
    })

    test('send the ticked columns with their types, in the order of the file', async () => {
      const wrapper = mountCreating()

      await tick(wrapper, 'Duration')
      await tick(wrapper, 'Start TC')
      await wrapper
        .findAll('.new-column')[0]
        .find('select')
        .setValue('productions.metadata.textarea')

      expect(confirmedColumns(wrapper)).toEqual([
        { name: 'Start TC', data_type: 'textarea', values: [] },
        { name: 'Duration', data_type: 'number', values: [] }
      ])
    })

    test('offer every type but the checklist', () => {
      const wrapper = mountCreating()

      const types = wrapper
        .find('.new-column')
        .findComponent(Combobox)
        .props('options')
        .map(option => option.value)
      expect(types).toEqual([
        'string',
        'textarea',
        'number',
        'boolean',
        'date',
        'url',
        'person',
        'list',
        'taglist'
      ])
    })

    // The tags are sorted, as the column modal sorts them.
    test('give a list or tags column the values of the file as choices', async () => {
      const wrapper = mountCreating({
        parsedCsv: [
          ['Name', 'Camera', 'Tags'],
          ['SH01', 'B', 'night, rain'],
          ['SH02', '', 'rain,day'],
          ['SH03', 'A', ''],
          ['SH04', 'B', 'night']
        ]
      })

      await tick(wrapper, 'Camera')
      await tick(wrapper, 'Tags')
      const rows = wrapper.findAll('.new-column')
      await rows[0].find('select').setValue('productions.metadata.choices')
      await rows[1].find('select').setValue('productions.metadata.tags')

      expect(confirmedColumns(wrapper)).toEqual([
        { name: 'Camera', data_type: 'list', values: ['B', 'A'] },
        { name: 'Tags', data_type: 'taglist', values: ['day', 'night', 'rain'] }
      ])
    })

    test('clear the ticks of the previous file', async () => {
      const wrapper = mountCreating()
      await tick(wrapper, 'Duration')

      await wrapper.setProps({ parsedCsv: clientFile() })

      expect(confirmedColumns(wrapper)).toEqual([])
      expect(columnStates(wrapper)).not.toContain('to-create')
    })

    test('filter the columns by name', async () => {
      const wrapper = mountCreating()

      await wrapper.find('.new-columns-filter').setValue('t')

      expect(listed(wrapper).map(column => column.name)).toEqual([
        'Start TC',
        'Duration',
        'Circle Take',
        'Notes'
      ])

      await wrapper.find('.new-columns-filter').setValue('TC')

      expect(listed(wrapper).map(column => column.name)).toEqual(['Start TC'])
    })

    // Once created, a column is imported as any other: a second try does
    // not create it again.
    test('import a column the production gets', async () => {
      const descriptors = createStore({
        state: { descriptors: [{ name: 'Contractor', field_name: 'contractor' }] },
        getters: { sequenceMetadataDescriptors: state => state.descriptors }
      })
      const wrapper = mountCreating({}, { plugins: [descriptors, i18n] })
      await tick(wrapper, 'Start TC')
      await tick(wrapper, 'Duration')

      descriptors.state.descriptors.push({
        name: 'Start TC',
        field_name: 'start_tc'
      })
      await nextTick()

      expect(listed(wrapper).map(column => column.name)).toEqual([
        'Duration',
        'Circle Take',
        'Notes'
      ])
      expect(columnStates(wrapper)[1]).toBe('')
      expect(confirmedColumns(wrapper)).toEqual([
        { name: 'Duration', data_type: 'number', values: [] }
      ])
    })

    test('name the column Kitsu could not create, with the reason', () => {
      const wrapper = mountCreating(
        {
          columnError: {
            name: 'Start TC',
            error: { body: { message: 'Metadata descriptor already exists.' } }
          }
        },
        { mocks: { $t } }
      )

      const error = wrapper.find('.import-error').text()
      expect(error).toContain('main.csv.create_column_error {"name":"Start TC"}')
      expect(error).toContain('productions.metadata.taken_name')
    })
  })

  // A file is picked again, pasted data are edited.
  describe('way back to the import', () => {
    const backButton = wrapper => wrapper.find('.render-footer > button')

    test('offer to upload the file again', () => {
      expect(backButton(mountModal()).text()).toBe('main.csv.preview_reupload')
    })

    test('offer to edit pasted data', async () => {
      const wrapper = mountModal({ isPasted: true })

      expect(backButton(wrapper).text()).toBe('main.csv.preview_edit_paste')

      await backButton(wrapper).trigger('click')

      expect(wrapper.emitted('reupload')).toHaveLength(1)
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
