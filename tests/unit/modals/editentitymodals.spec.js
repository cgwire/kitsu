import { nextTick } from 'vue'
import { createStore } from 'vuex'

import { shallowMountWithI18n } from '../fixtures/i18n'

import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import EditEditModal from '@/components/modals/EditEditModal.vue'
import EditEpisodeModal from '@/components/modals/EditEpisodeModal.vue'
import EditSequenceModal from '@/components/modals/EditSequenceModal.vue'
import EditShotModal from '@/components/modals/EditShotModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import MetadataField from '@/components/widgets/MetadataField.vue'
import TextareaField from '@/components/widgets/TextareaField.vue'
import TextField from '@/components/widgets/TextField.vue'

// The entities the store holds, by id, one map per type.
const entityMaps = {
  assetMap: new Map(),
  editMap: new Map(),
  episodeMap: new Map(),
  sequenceMap: new Map(),
  shotMap: new Map()
}

const column = fieldName => ({ id: `${fieldName}-id`, field_name: fieldName })

const noColumns = () => ({ asset: [], edit: [], episode: [], sequence: [], shot: [] })

// The columns of the production, one list per entity type.
const store = createStore({
  state: { assetTypeOptions: [], descriptors: noColumns() },
  mutations: {
    clearColumns: state => {
      state.descriptors = noColumns()
    },
    setAssetTypeOptions: (state, options) => {
      state.assetTypeOptions = options
    },
    setColumns: (state, { type, fieldNames }) => {
      state.descriptors[type] = fieldNames.map(column)
    },
    // The productions store changes the columns in place.
    renameColumn: (state, { type, fieldName, newFieldName }) => {
      state.descriptors[type].find(d => d.field_name === fieldName).field_name =
        newFieldName
    },
    deleteColumn: (state, { type, fieldName }) => {
      state.descriptors[type] = state.descriptors[type].filter(
        d => d.field_name !== fieldName
      )
    }
  },
  getters: {
    assetCreated: () => '',
    assetMap: () => entityMaps.assetMap,
    editMap: () => entityMaps.editMap,
    episodeMap: () => entityMaps.episodeMap,
    sequenceMap: () => entityMaps.sequenceMap,
    shotMap: () => entityMaps.shotMap,
    assetMetadataDescriptors: state => state.descriptors.asset,
    currentEpisode: () => null,
    currentProduction: () => ({ id: 'p1' }),
    editMetadataDescriptors: state => state.descriptors.edit,
    episodeMetadataDescriptors: state => state.descriptors.episode,
    episodes: () => [],
    isPaperProduction: () => false,
    isTVShow: () => false,
    openProductions: () => [{ id: 'p1' }],
    productionAssetTypeOptions: state => state.assetTypeOptions,
    sequenceMetadataDescriptors: state => state.descriptors.sequence,
    sequenceOptions: () => [],
    shotMetadataDescriptors: state => state.descriptors.shot
  }
})

const typeInColumn = async (wrapper, fieldName, value) => {
  wrapper
    .findAllComponents(MetadataField)
    .find(field => field.props('descriptor').field_name === fieldName)
    .vm.$emit('update:modelValue', value)
  await nextTick()
}

const typeInField = async (wrapper, label, value) => {
  wrapper
    .findAllComponents(TextField)
    .find(field => field.props('label') === label)
    .vm.$emit('update:modelValue', value)
  await nextTick()
}

// The asset modal sends a creation as confirm-and-stay.
const sentData = wrapper =>
  (wrapper.emitted('confirm') ?? wrapper.emitted('confirm-and-stay')).at(-1)[0]
    .data

const footerError = wrapper => wrapper.findComponent(ModalFooter).props('errorText')
const footerConfirm = wrapper => wrapper.findComponent(ModalFooter).vm.$emit('confirm')

const modals = [
  {
    name: 'EditAssetModal',
    type: 'asset',
    mapGetter: 'assetMap',
    modal: EditAssetModal,
    entityProp: 'assetToEdit',
    errorText: wrapper => wrapper.find('p.error').text(),
    confirm: wrapper => wrapper.find('a.button.is-primary').trigger('click')
  },
  {
    name: 'EditEditModal',
    type: 'edit',
    mapGetter: 'editMap',
    modal: EditEditModal,
    entityProp: 'editToEdit',
    errorText: footerError,
    confirm: footerConfirm
  },
  {
    name: 'EditEpisodeModal',
    type: 'episode',
    mapGetter: 'episodeMap',
    modal: EditEpisodeModal,
    entityProp: 'episodeToEdit',
    errorText: footerError,
    confirm: footerConfirm
  },
  {
    name: 'EditSequenceModal',
    type: 'sequence',
    mapGetter: 'sequenceMap',
    modal: EditSequenceModal,
    entityProp: 'sequenceToEdit',
    errorText: footerError,
    confirm: footerConfirm
  },
  {
    name: 'EditShotModal',
    type: 'shot',
    mapGetter: 'shotMap',
    modal: EditShotModal,
    entityProp: 'shotToEdit',
    errorText: footerError,
    confirm: footerConfirm
  }
]

// The page tells the modal when the save failed on an entity deleted in the
// meantime, from another session for instance.
describe.each(modals)('modals/$name, failed save', ({ modal, entityProp, errorText }) => {
  test('tells a deleted entity from the other failures', async () => {
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: {
        active: true,
        isError: true,
        [entityProp]: { id: 'entity-1', name: 'Tree', data: {} }
      }
    })
    const otherFailure = errorText(wrapper)

    await wrapper.setProps({ isDeleted: true })

    expect(errorText(wrapper)).toBe(
      '"Tree" could not be saved: it was deleted in the meantime.'
    )
    expect(otherFailure).not.toBe(errorText(wrapper))
  })

  // The same modal creates the entities, which have no id yet, and a detail
  // page hands it null when its entity is gone.
  test.each([
    ['a creation', { name: '' }],
    ['no entity', null]
  ])('keeps its own message for %s', async (_, entity) => {
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, isError: true, [entityProp]: entity }
    })
    const otherFailure = errorText(wrapper)

    await wrapper.setProps({ isDeleted: true })

    expect(errorText(wrapper)).toBe(otherFailure)
  })
})

// Ctrl+Enter, or Cmd+Enter on a Mac, in the description sends the form.
describe.each(modals)('modals/$name, description shortcut', ({ modal, entityProp }) => {
  const mountWith = async (entity, stubs = {}) => {
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true, stubs },
      props: { active: true, [entityProp]: entity }
    })
    await nextTick()
    return wrapper
  }

  const sendKey = (wrapper, type, init) =>
    wrapper
      .findComponent(TextareaField)
      .vm.$emit(type, new KeyboardEvent(type, { key: 'Enter', ...init }))

  // Safari and Firefox fire no keyup for a key pressed while Cmd is held.
  const pressEnter = (wrapper, modifiers) => sendKey(wrapper, 'keydown', modifiers)

  const nameField = wrapper =>
    wrapper.findAllComponents(TextField).find(field => field.props('label') === 'Name')

  // The asset modal sends a creation as confirm-and-stay.
  const sentForms = wrapper => [
    ...(wrapper.emitted('confirm') ?? []),
    ...(wrapper.emitted('confirm-and-stay') ?? [])
  ]

  test.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
    ['Ctrl+Cmd', { ctrlKey: true, metaKey: true }]
  ])('sends the form once on %s+Enter', async (_, modifiers) => {
    const wrapper = await mountWith({ id: 'entity-1', name: 'Tree', data: {} })

    pressEnter(wrapper, modifiers)

    expect(sentForms(wrapper)).toHaveLength(1)
  })

  test('sends the form on Cmd+Enter in the text of its description', async () => {
    const wrapper = await mountWith(
      { id: 'entity-1', name: 'Tree', data: {} },
      { TextareaField: false }
    )

    await wrapper.find('textarea').trigger('keydown', { key: 'Enter', metaKey: true })

    expect(sentForms(wrapper)).toHaveLength(1)
  })

  // Chrome fires the keyup, after the repeats of a held key.
  test('sends the form once on a held Cmd+Enter and its release', async () => {
    const wrapper = await mountWith({ id: 'entity-1', name: 'Tree', data: {} })

    sendKey(wrapper, 'keydown', { metaKey: true })
    sendKey(wrapper, 'keydown', { metaKey: true, repeat: true })
    sendKey(wrapper, 'keyup', { metaKey: true })

    expect(sentForms(wrapper)).toHaveLength(1)
  })

  test('sends a creation once on Ctrl+Cmd+Enter', async () => {
    const wrapper = await mountWith({ name: '' })
    await typeInField(wrapper, 'Name', 'Bush')

    pressEnter(wrapper, { ctrlKey: true, metaKey: true })

    expect(sentForms(wrapper)).toHaveLength(1)
  })

  test('sends nothing on Enter alone', async () => {
    const wrapper = await mountWith({ id: 'entity-1', name: 'Tree', data: {} })

    pressEnter(wrapper, {})

    expect(sentForms(wrapper)).toHaveLength(0)
  })

  // The page saves the form meanwhile: a second press would send it again.
  test.each([
    ['Ctrl+Enter in the description', wrapper => pressEnter(wrapper, { ctrlKey: true })],
    ['Enter in the name', wrapper => nameField(wrapper).vm.$emit('enter')]
  ])('sends nothing on %s while the form saves', async (_, press) => {
    const wrapper = await mountWith({ id: 'entity-1', name: 'Tree', data: {} })
    await wrapper.setProps({ isLoading: true })

    press(wrapper)

    expect(sentForms(wrapper)).toHaveLength(0)
  })
})

// A detail page passes its entity again when it reads it again, as the copy
// held by the list its arrows walk.
describe.each(modals)('modals/$name, entity passed again', ({ modal, entityProp }) => {
  const mountWith = async entity => {
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: entity }
    })
    await nextTick()
    return wrapper
  }

  const nameValue = wrapper =>
    wrapper
      .findAllComponents(TextField)
      .find(field => field.props('label') === 'Name')
      .props('modelValue')

  test('keeps what was typed when the entity comes back as a copy', async () => {
    const wrapper = await mountWith({ id: 'entity-1', name: 'Tree', data: {} })
    await typeInField(wrapper, 'Name', 'Oak')

    await wrapper.setProps({ [entityProp]: { id: 'entity-1', name: 'Tree', data: {} } })

    expect(nameValue(wrapper)).toBe('Oak')
  })

  test('shows another entity in place of what was typed', async () => {
    const wrapper = await mountWith({ id: 'entity-1', name: 'Tree', data: {} })
    await typeInField(wrapper, 'Name', 'Oak')

    await wrapper.setProps({ [entityProp]: { id: 'entity-2', name: 'Bush', data: {} } })

    expect(nameValue(wrapper)).toBe('Bush')
  })

  // The asset form stays open after a creation, for the next one.
  test('empties a creation when the page passes a new one', async () => {
    const wrapper = await mountWith({ name: '' })
    await typeInField(wrapper, 'Name', 'Oak')

    await wrapper.setProps({ [entityProp]: { name: '' } })

    expect(nameValue(wrapper)).toBe('')
  })
})

// The asset form stays open after a creation, for the next asset: the page
// tells it when that creation still saves.
test('modals/EditAssetModal sends nothing on Enter while the last creation saves', async () => {
  const wrapper = shallowMountWithI18n(EditAssetModal, {
    global: { plugins: [store], renderStubDefaultSlot: true },
    props: { active: true, assetToEdit: { name: '' }, isLoadingStay: true }
  })
  await nextTick()
  await typeInField(wrapper, 'Name', 'Bush')

  wrapper
    .findAllComponents(TextField)
    .find(field => field.props('label') === 'Name')
    .vm.$emit('enter')

  expect(wrapper.emitted('confirm')).toBeUndefined()
  expect(wrapper.emitted('confirm-and-stay')).toBeUndefined()
})

// The page saves the form meanwhile. is-loading only keeps the mouse off the
// busy button: a held Enter repeats its keydown, and the other button stays
// clickable.
test.each([
  ['isLoading', 'click'],
  ['isLoading', 'keydown.enter'],
  ['isLoadingStay', 'click'],
  ['isLoadingStay', 'keydown.enter']
])('modals/EditAssetModal buttons send nothing with %s, on %s', async (flag, event) => {
  const wrapper = shallowMountWithI18n(EditAssetModal, {
    global: { plugins: [store], renderStubDefaultSlot: true },
    props: { active: true, assetToEdit: { name: '' }, [flag]: true }
  })
  await nextTick()
  await typeInField(wrapper, 'Name', 'Bush')
  const buttons = wrapper.findAll('a.button.is-primary')

  await Promise.all(buttons.map(button => button.trigger(event)))

  expect(buttons).toHaveLength(2)
  expect(wrapper.emitted('confirm')).toBeUndefined()
  expect(wrapper.emitted('confirm-and-stay')).toBeUndefined()
})

// The pages listen to confirm only: a creation sent from the keyboard takes
// the way of the button. The asset form has a second button, to stay open
// for the next asset, which the keyboard takes.
describe.each(modals.filter(({ name }) => name !== 'EditAssetModal'))(
  'modals/$name, creation from the keyboard',
  ({ modal, entityProp }) => {
    test('sends a creation on Enter in its name as its button does', async () => {
      const wrapper = shallowMountWithI18n(modal, {
        global: { plugins: [store], renderStubDefaultSlot: true },
        props: { active: true, [entityProp]: { name: '' } }
      })
      await nextTick()
      await typeInField(wrapper, 'Name', 'Bush')

      wrapper
        .findAllComponents(TextField)
        .find(field => field.props('label') === 'Name')
        .vm.$emit('enter')

      expect(wrapper.emitted('confirm')).toHaveLength(1)
      expect(wrapper.emitted('confirm-and-stay')).toBeUndefined()
    })
  }
)

// Zou refuses an empty name on a creation and saves it on an edit: the form
// keeps it and asks for one, as the asset form does.
describe.each(
  modals.filter(({ name }) => name !== 'EditAssetModal')
)('modals/$name, empty name', ({ modal, entityProp }) => {
  let wrapper

  afterEach(() => wrapper.unmount())

  const nameInput = () => wrapper.find('input').element

  const clickButton = () => footerConfirm(wrapper)
  const pressEnter = () =>
    wrapper
      .findAllComponents(TextField)
      .find(field => field.props('label') === 'Name')
      .vm.$emit('enter')
  const creation = { name: '' }
  const edit = { id: 'entity-1', name: 'Tree', data: {} }

  test.each([
    ['its button', 'a creation', clickButton, creation],
    ['Enter in the name', 'a creation', pressEnter, creation],
    ['its button', 'an edit', clickButton, edit],
    ['Enter in the name', 'an edit', pressEnter, edit]
  ])('sends nothing on %s in %s and focuses the name', async (_, __, confirm, entity) => {
    wrapper = shallowMountWithI18n(modal, {
      attachTo: document.body,
      global: {
        plugins: [store],
        renderStubDefaultSlot: true,
        stubs: { TextField: false }
      },
      props: { active: true, [entityProp]: entity }
    })
    await nextTick()
    await wrapper.find('input').setValue('   ')
    nameInput().blur()

    confirm()

    expect(wrapper.emitted('confirm')).toBeUndefined()
    expect(document.activeElement).toBe(nameInput())
  })
})

// Someone else deletes or renames a column while the form is open: the store
// changes the columns and the data of the entity in place, and the form keeps
// its copy.
describe.each(modals)('modals/$name, column changed while open', ({ modal, type, entityProp, confirm, mapGetter }) => {
  const setColumns = (...fieldNames) => store.commit('setColumns', { type, fieldNames })

  afterEach(() => {
    Object.values(entityMaps).forEach(map => map.clear())
    store.commit('clearColumns')
  })

  test('sends no key the entity lost meanwhile', async () => {
    setColumns('mood', 'notes', 'size')
    const entity = {
      id: 'entity-1',
      name: 'Tree',
      data: { mood: 'calm', notes: 'n', size: 'big' }
    }
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: entity }
    })
    await nextTick()
    // mood renamed to tone, and notes deleted, then created again
    setColumns('tone', 'notes', 'size')
    entity.data.tone = entity.data.mood
    delete entity.data.mood
    delete entity.data.notes

    await confirm(wrapper)

    const { data } = wrapper.emitted('confirm').at(-1)[0]
    expect(data).not.toHaveProperty('mood')
    expect(data).not.toHaveProperty('notes')
    expect(data).toMatchObject({ size: 'big' })
  })

  // A detail page hands over a copy of its entity, which keeps the data the
  // store replaced on a live update of that entity.
  test('checks the keys against the entity the store holds', async () => {
    setColumns('mood', 'notes')
    const stored = { id: 'entity-1', name: 'Tree', data: { mood: 'calm', notes: 'n' } }
    entityMaps[mapGetter].set(stored.id, stored)
    const copy = { ...stored, data: { ...stored.data } }
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: copy }
    })
    await nextTick()
    // notes deleted, then created again
    delete stored.data.notes

    await confirm(wrapper)

    const { data } = wrapper.emitted('confirm').at(-1)[0]
    expect(data).not.toHaveProperty('notes')
    expect(data).toMatchObject({ mood: 'calm' })
  })

  // A field empty at opening has no key in the entity data, or a key Zou
  // keeps with no value.
  test.each([
    ['no key', {}],
    ['a key with no value', { notes: null }]
  ])('sends a value typed into a field with %s at opening', async (_, data) => {
    setColumns('notes')
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: { id: 'entity-1', name: 'Tree', data } }
    })
    await nextTick()
    await typeInColumn(wrapper, 'notes', 'n')

    await confirm(wrapper)

    expect(sentData(wrapper)).toMatchObject({ notes: 'n' })
  })

  // Zou moves no null value on a rename: the entity keeps the old key.
  test.each([
    ['no key', {}],
    ['a key with no value', { look: null, notes: null }]
  ])('sends no value typed into a field with %s at opening, for a column deleted or renamed meanwhile', async (_, data) => {
    setColumns('look', 'notes', 'mood')
    const entity = { id: 'entity-1', name: 'Tree', data }
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: entity }
    })
    await nextTick()
    await typeInColumn(wrapper, 'look', 'warm')
    await typeInColumn(wrapper, 'notes', 'n')
    await typeInColumn(wrapper, 'mood', 'calm')
    // look renamed to style, and notes deleted
    store.commit('renameColumn', { type, fieldName: 'look', newFieldName: 'style' })
    store.commit('deleteColumn', { type, fieldName: 'notes' })
    delete entity.data.notes
    await nextTick()

    await confirm(wrapper)

    const sent = sentData(wrapper)
    expect(sent).not.toHaveProperty('look')
    expect(sent).not.toHaveProperty('notes')
    expect(sent).toMatchObject({ mood: 'calm' })
  })

  // The same modal creates the entities: the page hands it the next one.
  test('sends the values typed for a creation after an edit', async () => {
    setColumns('notes')
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: {
        active: true,
        [entityProp]: { id: 'entity-1', name: 'Tree', data: { notes: 'old' } }
      }
    })
    await nextTick()
    await wrapper.setProps({ [entityProp]: { name: '' } })
    await typeInField(wrapper, 'Name', 'Bush')
    await typeInColumn(wrapper, 'notes', 'new')

    await confirm(wrapper)

    expect(sentData(wrapper)).toMatchObject({ notes: 'new' })
  })
})

// A column named "Constructor" has the field name of a property every object
// inherits.
describe.each(modals)('modals/$name, Constructor column', ({ modal, type, entityProp, confirm }) => {
  afterEach(() => {
    Object.values(entityMaps).forEach(map => map.clear())
    store.commit('clearColumns')
  })

  const mountWith = async data => {
    store.commit('setColumns', { type, fieldNames: ['constructor'] })
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: { id: 'entity-1', name: 'Tree', data } }
    })
    await nextTick()
    return wrapper
  }

  const fieldValue = wrapper =>
    wrapper
      .findAllComponents(MetadataField)
      .find(field => field.props('descriptor').field_name === 'constructor')
      .props('modelValue')

  test('opens an empty field for an entity without a value, and sends none', async () => {
    const wrapper = await mountWith({})

    expect(fieldValue(wrapper)).toBe('')
    await confirm(wrapper)
    expect(Object.keys(sentData(wrapper))).not.toContain('constructor')
  })

  // The comboboxes show the value the modal hands them back.
  test.each(['constructor', 'notes'])('shows the value typed into an empty %s field', async fieldName => {
    store.commit('setColumns', { type, fieldNames: [fieldName] })
    const wrapper = shallowMountWithI18n(modal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, [entityProp]: { id: 'entity-1', name: 'Tree', data: {} } }
    })
    await nextTick()

    await typeInColumn(wrapper, fieldName, 'Unit 2')

    expect(
      wrapper
        .findAllComponents(MetadataField)
        .find(field => field.props('descriptor').field_name === fieldName)
        .props('modelValue')
    ).toBe('Unit 2')
  })

  test('opens the field with the value of the entity, and sends the one typed', async () => {
    const wrapper = await mountWith({ constructor: 'Unit 1' })

    expect(fieldValue(wrapper)).toBe('Unit 1')
    await typeInColumn(wrapper, 'constructor', 'Unit 2')
    await confirm(wrapper)
    expect(Object.entries(sentData(wrapper))).toContainEqual(['constructor', 'Unit 2'])
  })
})

// The resolution field writes in the data, where no column holds it. The
// shot modal keeps it out of the data.
describe.each(modals.filter(({ name }) => name !== 'EditShotModal'))(
  'modals/$name, resolution',
  ({ modal, entityProp, confirm }) => {
    test('sends a resolution typed for an entity without one', async () => {
      const wrapper = shallowMountWithI18n(modal, {
        global: { plugins: [store], renderStubDefaultSlot: true },
        props: { active: true, [entityProp]: { id: 'entity-1', name: 'Tree', data: {} } }
      })
      await nextTick()
      await typeInField(wrapper, 'Resolution', '4K')

      await confirm(wrapper)

      expect(sentData(wrapper)).toMatchObject({ resolution: '4K' })
    })
  }
)

// A production that lists its asset types offers only those in the form. An
// asset can still have another type: one taken out of the list since, or one
// a script gave it.
describe('modals/EditAssetModal, asset type', () => {
  const offered = [
    { label: 'Character', value: 'type-character' },
    { label: 'Prop', value: 'type-prop' }
  ]
  const crate = {
    id: 'asset-1',
    name: 'Crate',
    asset_type_id: 'type-environment',
    asset_type_name: 'Environment',
    data: {}
  }

  const typeField = wrapper =>
    wrapper.findAllComponents(Combobox).find(field => field.props('label') === 'Type')

  const mountWith = async asset => {
    const wrapper = shallowMountWithI18n(EditAssetModal, {
      global: { plugins: [store], renderStubDefaultSlot: true },
      props: { active: true, assetToEdit: asset }
    })
    await nextTick()
    return wrapper
  }

  const sentType = async wrapper => {
    await wrapper.find('a.button.is-primary').trigger('click')
    return (wrapper.emitted('confirm') ?? wrapper.emitted('confirm-and-stay')).at(-1)[0]
      .entity_type_id
  }

  beforeEach(() => store.commit('setAssetTypeOptions', offered))
  afterEach(() => store.commit('setAssetTypeOptions', []))

  test('opens on the type of an asset the production does not offer, and sends it', async () => {
    const wrapper = await mountWith(crate)

    expect(typeField(wrapper).props('modelValue')).toBe('type-environment')
    expect(typeField(wrapper).props('options')).toEqual([
      ...offered,
      { label: 'Environment', value: 'type-environment' }
    ])
    expect(await sentType(wrapper)).toBe('type-environment')
  })

  test('sends an offered type picked for such an asset', async () => {
    const wrapper = await mountWith(crate)

    typeField(wrapper).vm.$emit('update:modelValue', 'type-prop')
    await nextTick()

    expect(await sentType(wrapper)).toBe('type-prop')
  })

  test('offers only the production types for an asset of an offered type', async () => {
    const wrapper = await mountWith({
      id: 'asset-2',
      name: 'Barrel',
      asset_type_id: 'type-prop',
      asset_type_name: 'Prop',
      data: {}
    })

    expect(typeField(wrapper).props('options')).toEqual(offered)
    expect(typeField(wrapper).props('modelValue')).toBe('type-prop')
  })

  // The page opens its creations in the modal of its edits.
  test('opens a creation made after such an edit on an offered type', async () => {
    const wrapper = await mountWith(crate)

    await wrapper.setProps({ assetToEdit: { name: '' } })

    expect(typeField(wrapper).props('options')).toEqual(offered)
    expect(typeField(wrapper).props('modelValue')).toBe('type-character')
  })

  test('opens a creation made after another one on the type it used', async () => {
    const wrapper = await mountWith({ name: '' })
    typeField(wrapper).vm.$emit('update:modelValue', 'type-prop')
    await nextTick()

    await wrapper.setProps({ assetToEdit: { name: '' } })

    expect(typeField(wrapper).props('modelValue')).toBe('type-prop')
  })
})
