import { shallowMount } from '@vue/test-utils'
import { markRaw } from 'vue'
import { createStore } from 'vuex'

import { ASSET_DRAG_TYPE } from '@/lib/casting'

import ShotLine from '@/components/pages/breakdown/ShotLine.vue'

import { useNumberField } from '../../../fixtures/number-input'

const link = assetId => ({ id: `link-${assetId}`, asset_id: assetId })
const assets = new Map([
  ['asset-1', { id: 'asset-1', project_id: 'p1', ready_for: 'animation' }],
  ['asset-2', { id: 'asset-2', project_id: 'p1', ready_for: 'layout' }],
  ['asset-3', { id: 'asset-3', project_id: 'p1', ready_for: null }]
])
const priorities = { layout: 1, animation: 2 }

const mountLine = (props, getters = {}) => {
  const store = createStore({
    getters: {
      assetMap: () => assets,
      castingByType: () => ({
        'shot-b': [[link('asset-1'), link('asset-2')], [link('asset-3')]]
      }),
      currentProduction: () => ({ id: 'p1' }),
      getTaskTypePriority: () => taskTypeId => priorities[taskTypeId],
      isCurrentUserProductionManager: () => true,
      isCurrentUserProductionSupervisor: () => false,
      isFrameIn: () => false,
      isFrameOut: () => false,
      isFrames: () => false,
      isShowInfosBreakdown: () => false,
      user: () => ({ departments: [] }),
      ...getters
    }
  })
  return shallowMount(ShotLine, {
    props: { entity: { id: 'shot-b', data: {} }, name: 'SH02', ...props },
    global: {
      plugins: [store],
      // Keys with their parameters: the counts show in the text.
      mocks: {
        $t: (key, params) =>
          params ? `${key} ${JSON.stringify(params)}` : key
      }
    }
  })
}

describe('ShotLine, copy of the casting', () => {
  test('asks to copy its casting without selecting the line', async () => {
    const wrapper = mountLine()

    await wrapper.find('.copy-casting').trigger('click')

    expect(wrapper.emitted('copy-casting')).toEqual([['shot-b']])
    expect(wrapper.emitted('click')).toBeUndefined()
  })

  // Nothing can be pasted in read-only mode.
  test('has no copy in read-only mode', () => {
    const wrapper = mountLine({ readOnly: true })

    expect(wrapper.find('.copy-casting').exists()).toBe(false)
  })
})

describe('ShotLine, ready assets', () => {
  test('counts the cast assets ready for the chosen step', () => {
    const wrapper = mountLine({ readyTaskTypeId: 'animation' })

    expect(wrapper.find('.ready-assets').text()).toBe(
      'breakdown.nb_ready {"ready":1,"total":3}'
    )
    expect(wrapper.find('.ready-assets').classes()).not.toContain('is-ready')
  })

  test('counts the assets delivered for a later step as ready', () => {
    const wrapper = mountLine({
      entity: { id: 'shot-b', data: {} },
      readyTaskTypeId: 'layout'
    })

    // asset-3 is delivered for nothing: two out of three.
    expect(wrapper.find('.ready-assets').text()).toBe(
      'breakdown.nb_ready {"ready":2,"total":3}'
    )
  })

  test('shows nothing without a chosen step or without casting', () => {
    expect(mountLine().find('.ready-assets').exists()).toBe(false)
    expect(
      mountLine({
        entity: { id: 'shot-z', data: {} },
        readyTaskTypeId: 'layout'
      })
        .find('.ready-assets')
        .exists()
    ).toBe(false)
  })
})

describe('ShotLine, asset drop', () => {
  const dragged = assetId => ({
    dataTransfer: { types: [ASSET_DRAG_TYPE], getData: () => assetId }
  })

  test('asks to cast the asset dropped on it', async () => {
    const wrapper = mountLine()

    await wrapper.find('.shot').trigger('drop', dragged('asset-9'))

    expect(wrapper.emitted('drop-asset')).toEqual([['shot-b', 'asset-9']])
  })

  test('shows it as the target while an asset hovers it', async () => {
    const wrapper = mountLine()
    const line = wrapper.find('.shot')

    await line.trigger('dragenter', dragged('asset-9'))
    expect(line.classes()).toContain('is-drop-target')
    // Moving over a child of the line is not leaving it.
    await line.trigger('dragleave', { relatedTarget: line.element.firstChild })
    expect(line.classes()).toContain('is-drop-target')
    await line.trigger('dragleave', { relatedTarget: document.body })
    expect(line.classes()).not.toContain('is-drop-target')
  })

  test('accepts assets only: a dragged file or text is left to the browser', async () => {
    const wrapper = mountLine()
    const event = { dataTransfer: { types: ['Files'], getData: () => '' } }

    await wrapper.find('.shot').trigger('drop', event)

    expect(wrapper.emitted('drop-asset')).toBeUndefined()
  })

  test('accepts nothing in read-only mode', async () => {
    const wrapper = mountLine({ readOnly: true })

    await wrapper.find('.shot').trigger('drop', dragged('asset-9'))

    expect(wrapper.emitted('drop-asset')).toBeUndefined()
  })
})

describe('ShotLine, number cells', () => {
  // The breakdown saves each key into the shot of the line without rendering
  // it again: a click on the line, which selects it, does.
  const mountNumberLine = props =>
    mountLine(
      {
        entity: markRaw({ id: 'shot-b', nb_frames: null, data: {} }),
        metadataDisplayHeaders: { frames: true, frameIn: true, frameOut: true },
        onFieldChanged: ({ entry, fieldName, value }) => {
          entry[fieldName] = value
        },
        onMetadataChanged: ({ entry, descriptor, value }) => {
          entry.data[descriptor.field_name] = value
        },
        ...props
      },
      {
        isFrameIn: () => true,
        isFrameOut: () => true,
        isFrames: () => true,
        isShowInfosBreakdown: () => true,
        selectedAssets: () => new Map(),
        selectedEdits: () => new Map(),
        selectedShots: () => new Map()
      }
    )

  const savedValues = (wrapper, event = 'metadata-changed') =>
    wrapper.emitted(event).map(([{ value }]) => value)

  // Written back from the number saved, "12.0" turned into "12": typing
  // 12.05 with a click in between saved 125.
  test('keeps the zero typed after the decimal point of a frame in', async () => {
    const wrapper = mountNumberLine()
    const field = useNumberField(
      wrapper.findAll('.frames-column input')[1].element
    )
    await field.type('12.0')

    await wrapper.setProps({ selection: new Set(['shot-b']) })

    expect(await field.type('5')).toEqual(['12.05'])
    expect(savedValues(wrapper)).toEqual([1, 12, 12])
  })

  // Sent as typed, "12." saved no frame count.
  test('saves no frame count for an entry that is no whole number', async () => {
    const wrapper = mountNumberLine()
    const field = useNumberField(
      wrapper.findAll('.frames-column input')[0].element
    )

    expect(await field.type('12.5')).toEqual(['1', '12', '12.', '12.5'])
    expect(savedValues(wrapper, 'field-changed')).toEqual([1, 12])
  })

  test('saves no frame count for an emptied field', async () => {
    const wrapper = mountNumberLine()
    const field = useNumberField(
      wrapper.findAll('.frames-column input')[0].element
    )
    await field.type('12')

    await field.clear()

    expect(savedValues(wrapper, 'field-changed')).toEqual([1, 12, null])
  })

  describe('metadata columns', () => {
    const descriptor = (field_name, data_type) => ({
      id: field_name,
      field_name,
      data_type,
      choices: [],
      departments: []
    })
    const mountColumnsLine = () =>
      mountNumberLine({
        metadataDescriptors: [
          descriptor('drawings', 'number'),
          descriptor('brief', 'string')
        ]
      })

    // Read as a number from a text field, each key saved no value.
    test('saves the number typed in a number column', async () => {
      const wrapper = mountColumnsLine()
      const field = useNumberField(
        wrapper.findAll('.metadata-descriptor input')[0].element
      )

      expect(await field.type('2.05')).toEqual(['2', '2.', '2.0', '2.05'])
      expect(savedValues(wrapper)).toEqual([2, 2, 2.05])
    })

    test('saves the text typed in a text column', async () => {
      const wrapper = mountColumnsLine()

      await wrapper.findAll('.metadata-descriptor input')[1].setValue('Run')

      expect(savedValues(wrapper)).toEqual(['Run'])
    })

    // A column named "Constructor" has the field name of a property every
    // object inherits.
    test('titles a Constructor cell with the value of the shot only', () => {
      const titleOf = data =>
        mountNumberLine({
          entity: markRaw({ id: 'shot-b', nb_frames: null, data }),
          metadataDescriptors: [descriptor('constructor', 'string')]
        })
          .find('.metadata-descriptor')
          .attributes('title')

      expect(titleOf({})).toBeUndefined()
      expect(titleOf({ constructor: 'Unit 2' })).toBe('Unit 2')
    })

    // A value removed from the choices of a column stays on the shots that
    // hold it: a user who cannot edit the column reads the cell as text.
    test('leaves the tags no longer among the choices out of a read-only cell', () => {
      const wrapper = mountLine(
        {
          entity: markRaw({
            id: 'shot-b',
            nb_frames: null,
            data: { tags: 'REUT PARTIAL,REUT' }
          }),
          metadataDescriptors: [
            { ...descriptor('tags', 'taglist'), choices: ['REUT'] }
          ]
        },
        {
          isCurrentUserProductionManager: () => false,
          isShowInfosBreakdown: () => true
        }
      )
      const cell = wrapper.find('.metadata-descriptor')

      expect(cell.find('select').exists()).toBe(false)
      expect(cell.text()).toBe('REUT')
      expect(cell.attributes('title')).toBe('REUT')
    })
  })
})
