vi.mock('@/store', () => ({ default: {} }))

import { flushPromises, shallowMount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import { mountWithI18n } from '../fixtures/i18n'
import { markRequestFailure } from '@/lib/errors'
import sequenceStore from '@/store/modules/sequences'
import shotStore from '@/store/modules/shots'

import ManageShotsModal from '@/components/modals/ManageShotsModal.vue'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {},
  missingWarn: false,
  fallbackWarn: false
})

const buildStore = ({ episodes = [], sequences = [], isTVShow = true }) =>
  createStore({
    getters: {
      currentProduction: () => ({ id: 'production-1' }),
      episodes: () => episodes,
      displayedSequences: () => sequences,
      isTVShow: () => isTVShow
    }
  })

describe('ManageShotsModal', () => {
  let errors

  // The opening watcher runs outside of any caller, so a failure there is
  // swallowed by Vue and only shows up in the console. Collect it instead.
  const open = async options => {
    errors = []
    const wrapper = shallowMount(ManageShotsModal, {
      props: { active: false },
      global: {
        plugins: [buildStore(options), i18n],
        config: { errorHandler: error => errors.push(error) }
      }
    })
    await wrapper.setProps({ active: true })
    return wrapper
  }

  beforeEach(() => {
    push.mockClear()
  })

  test('opening on a TV show without any episode does not fail', async () => {
    await open({ isTVShow: true, episodes: [] })
    expect(errors).toEqual([])
    expect(push).not.toHaveBeenCalled()
  })

  test('opening on a TV show selects the first episode', async () => {
    await open({ isTVShow: true, episodes: [{ id: 'episode-1' }] })
    expect(errors).toEqual([])
    expect(push).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { production_id: 'production-1', episode_id: 'episode-1' }
      })
    )
  })

  test('opening on a production without any sequence does not fail', async () => {
    await open({ isTVShow: false, sequences: [] })
    expect(errors).toEqual([])
  })
})

describe('ManageShotsModal bulk creation', () => {
  const sequences = [
    { id: 'sequence-1', name: 'SQ01' },
    { id: 'sequence-2', name: 'SQ02' }
  ]
  const bulkCreateShots = vi.fn()
  const newShot = vi.fn()
  let createdShots
  let wrapper

  const buildShot = (name, sequenceId = 'sequence-1') => ({
    id: `${sequenceId}-${name}`,
    name,
    sequence_id: sequenceId
  })

  const openBulk = async shots => {
    shotStore.cache.shots = shots
    const store = createStore({
      getters: {
        currentProduction: () => ({ id: 'production-1' }),
        episodes: () => [],
        displayedSequences: () => sequences,
        isTVShow: () => false
      },
      actions: {
        bulkCreateShots: (_, payload) => bulkCreateShots(payload),
        newShot: (_, shot) => newShot(shot),
        loadShots: () => {
          shotStore.cache.shots = [...shotStore.cache.shots, ...createdShots]
        }
      }
    })
    wrapper = mountWithI18n(ManageShotsModal, {
      attachTo: document.body,
      props: { active: false },
      global: { plugins: [store] }
    })
    await wrapper.setProps({ active: true })
    // The opening focuses the sequence field after a delay
    vi.runOnlyPendingTimers()
    await wrapper.findAll('.tab-button')[1].trigger('click')
  }

  const bulkInputs = () => wrapper.findAll('.bulk-fields input')
  const previewNames = () =>
    wrapper.findAll('.bulk-list .entity-line').map(line => line.text())
  const selectSecondSequence = () =>
    wrapper.findAll('.entity-line')[1].trigger('click')

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    bulkCreateShots.mockReset()
    newShot.mockReset()
    newShot.mockImplementation(shot => {
      const created = buildShot(shot.name)
      shotStore.cache.shots = [...shotStore.cache.shots, created]
      return created
    })
    createdShots = []
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
    shotStore.cache.shots = []
  })

  test('starts an empty sequence at the first shot, ten shots by one', async () => {
    await openBulk([])
    const [start, count, step] = bulkInputs()
    expect(start.element.value).toBe('SH01')
    expect(count.element.value).toBe('10')
    expect(step.element.value).toBe('1')
    expect(previewNames()).toEqual([
      'SH01',
      'SH02',
      'SH03',
      'SH04',
      'SH05',
      'SH06',
      'SH07',
      'SH08',
      'SH09',
      'SH10'
    ])
  })

  test('starts after the last numbered shot of the sequence', async () => {
    await openBulk([
      buildShot('SH01'),
      buildShot('SH02'),
      buildShot('SH02A'),
      buildShot('SH40', 'sequence-2')
    ])
    expect(bulkInputs()[0].element.value).toBe('SH03')
  })

  test('follows the step and the sequence while the start is untouched', async () => {
    await openBulk([buildShot('SH03', 'sequence-2')])
    const [start, , step] = bulkInputs()
    await step.setValue(10)
    expect(start.element.value).toBe('SH10')
    expect(previewNames().slice(0, 3)).toEqual(['SH10', 'SH20', 'SH30'])

    await selectSecondSequence()
    expect(start.element.value).toBe('SH13')
  })

  test('keeps a start typed by the user', async () => {
    await openBulk([buildShot('SH03', 'sequence-2')])
    const [start, , step] = bulkInputs()
    await start.setValue('SQ01_SH0100')
    await step.setValue(10)
    await selectSecondSequence()
    expect(start.element.value).toBe('SQ01_SH0100')
  })

  test('refills an emptied start from the sequence picked next', async () => {
    await openBulk([buildShot('SH03', 'sequence-2')])
    const [start] = bulkInputs()
    await start.setValue('')
    await selectSecondSequence()
    expect(start.element.value).toBe('SH04')
  })

  test('refills an emptied start in a sequence with the same suggestion', async () => {
    await openBulk([])
    const [start] = bulkInputs()
    await start.setValue('')
    await selectSecondSequence()
    expect(start.element.value).toBe('SH01')
  })

  test('says what to fill in while a field is empty', async () => {
    const hint =
      'Fill in the start, count, and step fields to see the shots to create.'
    await openBulk([])
    const [start, count, step] = bulkInputs()
    const preview = wrapper.find('.bulk-list')
    expect(preview.text()).not.toContain(hint)

    await start.setValue('')
    expect(preview.text()).toBe(hint)

    await start.setValue('SH01')
    await count.setValue('')
    expect(preview.text()).toBe(hint)

    // The field turns red on its own
    await count.setValue(0)
    expect(preview.text()).toBe('')
    await count.setValue(10)
    await step.setValue(1.5)
    expect(preview.text()).toBe('')
    await step.setValue('')
    expect(preview.text()).toBe(hint)

    await step.setValue(1)
    await start.setValue('Intro')
    expect(preview.text()).toBe('')
    expect(wrapper.find('.bulk-fields .error').text()).toBe(
      'Start name must end with a number.'
    )
    await count.setValue('')
    expect(preview.text()).toBe('')
  })

  test('focuses the shot field of the tab picked', async () => {
    await openBulk([])
    const start = bulkInputs()[0].element
    expect(document.activeElement).toBe(start)
    expect([start.selectionStart, start.selectionEnd]).toEqual([0, 4])

    await wrapper.findAll('.tab-button')[0].trigger('click')
    expect(document.activeElement).toBe(
      wrapper.find('input[placeholder="SH01"]').element
    )
  })

  test.each([
    ['Start', 0],
    ['Count', 1],
    ['Step', 2]
  ])('generates the shots on Enter in the %s field', async (_, index) => {
    await openBulk([])
    await bulkInputs()[1].setValue(2)
    const field = bulkInputs()[index]
    await field.trigger('keydown', { key: 'Enter' })
    await field.trigger('keyup', { key: 'Enter' })
    await flushPromises()
    expect(bulkCreateShots).toHaveBeenCalledWith(
      expect.objectContaining({ shotNames: ['SH01', 'SH02'] })
    )
  })

  // A button acts on the keydown of Enter: its keyup comes up in the field the
  // tab focuses.
  test('the Enter that picks the Single tab does not add a shot', async () => {
    await openBulk([])
    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await singleTab.trigger('click')
    await wrapper.find('input[placeholder="SH01"]').setValue('SH05')
    await bulkTab.trigger('click')

    await singleTab.trigger('keydown', { key: 'Enter' })
    await singleTab.trigger('click')
    const shotField = wrapper.find('input[placeholder="SH01"]')
    expect(document.activeElement).toBe(shotField.element)
    await shotField.trigger('keydown', { key: 'Enter', repeat: true })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(newShot).not.toHaveBeenCalled()

    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(newShot).toHaveBeenCalledTimes(1)
  })

  test('the Enter that picks the Single tab does not add a shot after an earlier one', async () => {
    await openBulk([])
    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await singleTab.trigger('click')
    const shotField = wrapper.find('input[placeholder="SH01"]')
    await shotField.setValue('SH05')
    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(newShot).toHaveBeenCalledTimes(1)

    await bulkTab.trigger('click')
    await singleTab.trigger('keydown', { key: 'Enter' })
    await singleTab.trigger('click')
    await wrapper
      .find('input[placeholder="SH01"]')
      .trigger('keyup', { key: 'Enter' })
    expect(newShot).toHaveBeenCalledTimes(1)
  })

  test('the Enter that picks the Bulk tab does not generate shots', async () => {
    await openBulk([])
    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await singleTab.trigger('click')

    await bulkTab.trigger('keydown', { key: 'Enter' })
    await bulkTab.trigger('click')
    const start = bulkInputs()[0]
    expect(document.activeElement).toBe(start.element)
    await start.trigger('keyup', { key: 'Enter' })
    await flushPromises()
    expect(bulkCreateShots).not.toHaveBeenCalled()

    await start.trigger('keydown', { key: 'Enter' })
    await start.trigger('keyup', { key: 'Enter' })
    await flushPromises()
    expect(bulkCreateShots).toHaveBeenCalledTimes(1)
  })

  test.each([
    ['Chrome', { isComposing: true }],
    ['Safari', { keyCode: 229 }]
  ])(
    'the Enter that confirms an IME word does not add a shot (%s)',
    async (_, composition) => {
      await openBulk([])
      await wrapper.findAll('.tab-button')[0].trigger('click')
      const shotField = wrapper.find('input[placeholder="SH01"]')
      await shotField.setValue('SH05')
      await shotField.trigger('keydown', { key: 'Enter', ...composition })
      await shotField.trigger('keyup', { key: 'Enter' })
      expect(newShot).not.toHaveBeenCalled()
    }
  )

  test('starts after the last shot of the sequence once generated', async () => {
    await openBulk([buildShot('SH01'), buildShot('SH02'), buildShot('SH10')])
    const [start, count] = bulkInputs()
    await start.setValue('SH03')
    await count.setValue(2)
    createdShots = [buildShot('SH03'), buildShot('SH04')]
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await flushPromises()
    expect(bulkCreateShots).toHaveBeenCalledWith(
      expect.objectContaining({ shotNames: ['SH03', 'SH04'] })
    )
    expect(start.element.value).toBe('SH11')

    await selectSecondSequence()
    expect(start.element.value).toBe('SH01')
  })

  test('moves the start by the step once generated', async () => {
    await openBulk([buildShot('SH10'), buildShot('SH50')])
    const [start, count, step] = bulkInputs()
    await step.setValue(10)
    await start.setValue('SH20')
    await count.setValue(2)
    createdShots = [buildShot('SH20'), buildShot('SH30')]
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await flushPromises()
    expect(start.element.value).toBe('SH60')
  })

  test.each([
    [1, '1 shot created: SH01.'],
    [2, '2 shots created: SH01 to SH02.']
  ])('says which shots were created (%i)', async (number, message) => {
    await openBulk([])
    const status = wrapper.find('.bulk-fields + [role="status"]')
    expect(status.text()).toBe('')
    await bulkInputs()[1].setValue(number)
    createdShots = [buildShot('SH01'), buildShot('SH02')].slice(0, number)
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await flushPromises()
    expect(status.text()).toBe(message)

    await selectSecondSequence()
    expect(status.text()).toBe('')
  })

  test('clears the message of a creation when the next one starts', async () => {
    await openBulk([])
    await bulkInputs()[1].setValue(2)
    createdShots = [buildShot('SH01'), buildShot('SH02')]
    const generateButton = wrapper.find('.bulk-fields ~ .field .button')
    await generateButton.trigger('click')
    await flushPromises()
    bulkCreateShots.mockReturnValue(new Promise(() => {}))
    await generateButton.trigger('click')
    expect(wrapper.find('[role="status"]').text()).toBe('')
  })

  test('generates nothing over 500 shots', async () => {
    await openBulk([])
    const [, count] = bulkInputs()
    await count.setValue(500)
    expect(previewNames()).toHaveLength(500)

    await count.setValue(501)
    expect(previewNames()).toEqual([])
    expect(wrapper.find('.bulk-list').text()).toBe('')
    expect(
      wrapper.find('.bulk-fields ~ .field .button').attributes('disabled')
    ).toBeDefined()
    await count.trigger('keydown', { key: 'Enter' })
    await count.trigger('keyup', { key: 'Enter' })
    await flushPromises()
    expect(bulkCreateShots).not.toHaveBeenCalled()
  })

  test('follows a sequence picked while the shots are being created', async () => {
    let finishCreation
    bulkCreateShots.mockReturnValue(
      new Promise(resolve => {
        finishCreation = resolve
      })
    )
    await openBulk([buildShot('SH03', 'sequence-2')])
    const [start, count] = bulkInputs()
    await count.setValue(2)
    createdShots = [buildShot('SH01'), buildShot('SH02')]
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await selectSecondSequence()
    finishCreation()
    await flushPromises()
    expect(start.element.value).toBe('SH04')
    expect(wrapper.find('[role="status"]').text()).toBe('')
  })

  test('keeps a start typed while the shots are being created', async () => {
    let finishCreation
    bulkCreateShots.mockReturnValue(
      new Promise(resolve => {
        finishCreation = resolve
      })
    )
    await openBulk([])
    const [start, count] = bulkInputs()
    await count.setValue(2)
    createdShots = [buildShot('SH01'), buildShot('SH02')]
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await start.setValue('SH50')
    await count.setValue(5)
    finishCreation()
    await flushPromises()
    expect(start.element.value).toBe('SH50')
    expect(wrapper.find('[role="status"]').text()).toBe(
      '2 shots created: SH01 to SH02.'
    )
  })

  test('starts after a shot added on the Single tab since', async () => {
    await openBulk([])
    const [start, count] = bulkInputs()
    await count.setValue(2)
    createdShots = [buildShot('SH01'), buildShot('SH02')]
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await flushPromises()
    expect(start.element.value).toBe('SH03')

    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await singleTab.trigger('click')
    const shotField = wrapper.find('input[placeholder="SH01"]')
    await shotField.setValue('SH03')
    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(newShot).toHaveBeenCalledTimes(1)
    await bulkTab.trigger('click')
    expect(bulkInputs()[0].element.value).toBe('SH04')
  })

  test('starts after the shots left when the modal opens again', async () => {
    await openBulk([])
    const [, count] = bulkInputs()
    await count.setValue(2)
    createdShots = [buildShot('SH01'), buildShot('SH02')]
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await flushPromises()
    const status = wrapper.find('[role="status"]')
    expect(status.text()).toBe('2 shots created: SH01 to SH02.')

    await wrapper.setProps({ active: false })
    shotStore.cache.shots = []
    await wrapper.setProps({ active: true })
    expect(bulkInputs()[0].element.value).toBe('SH01')
    expect(status.text()).toBe('')
  })

  test('keeps the sequence picked when the modal opens again', async () => {
    await openBulk([])
    await selectSecondSequence()
    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })
    expect(
      wrapper.findAll('.entity-line.selected').map(line => line.text())
    ).toEqual(['SQ02'])
  })

  test('keeps the start when the creation fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    bulkCreateShots.mockRejectedValue(new Error('Server error'))
    await openBulk([])
    const [start] = bulkInputs()
    await start.setValue('SH20')
    await wrapper.find('.bulk-fields ~ .field .button').trigger('click')
    await flushPromises()
    expect(consoleError).toHaveBeenCalledWith(new Error('Server error'))
    expect(start.element.value).toBe('SH20')
    expect(wrapper.find('.bulk-fields .error').text()).toBe(
      'The bulk creation failed. Please try again.'
    )
    expect(wrapper.find('[role="status"]').text()).toBe('')
  })
})

describe('ManageShotsModal on a TV show', () => {
  const episodes = [
    { id: 'episode-1', name: 'E01' },
    { id: 'episode-2', name: 'E02' }
  ]
  // The shape of the sequences loaded with their tasks: no parent_id
  const sequencesOf = {
    'episode-1': [
      { id: 'sequence-1', name: 'SQ01', episode_id: 'episode-1' },
      { id: 'sequence-2', name: 'SQ02', episode_id: 'episode-1' }
    ],
    'episode-2': [{ id: 'sequence-3', name: 'SQ10', episode_id: 'episode-2' }]
  }
  const bulkCreateShots = vi.fn()
  const newEpisode = vi.fn()
  const newSequence = vi.fn()
  const newShot = vi.fn()
  let store
  let wrapper

  const buildShot = (name, sequenceId) => ({
    id: `${sequenceId}-${name}`,
    name,
    sequence_id: sequenceId
  })

  // The store stands for the shot page, which loads an episode once the route
  // moves to it: its sequences first, then its shots.
  const buildStore = (currentEpisodeId, episodeList) =>
    createStore({
      state: {
        currentEpisodeId,
        episodes: episodeList,
        displayedEpisodes: episodeList,
        sequences: sequencesOf[currentEpisodeId],
        isShotsLoading: false,
        isTVShow: true
      },
      getters: {
        currentProduction: () => ({ id: 'production-1' }),
        currentEpisode: state =>
          state.episodes.find(episode => episode.id === state.currentEpisodeId),
        // The list of the Episodes page, which its search narrows
        displayedEpisodes: state => state.displayedEpisodes,
        episodes: state => state.episodes,
        displayedSequences: state => state.sequences,
        isShotsLoading: state => state.isShotsLoading,
        isTVShow: state => state.isTVShow
      },
      mutations: {
        setEpisodes: (state, episodeList) => {
          state.episodes = episodeList
          state.displayedEpisodes = episodeList
        },
        searchEpisodes: (state, name) => {
          state.displayedEpisodes = state.episodes.filter(
            episode => episode.name === name
          )
        },
        // A switch to another production empties the episodes, and leaves the
        // search result of the Episodes page as it was
        clearEpisodes: state => {
          state.episodes = []
        },
        // The page stays mounted when the production changes
        switchToFilm: state => {
          state.isTVShow = false
          state.episodes = []
          state.currentEpisodeId = null
          state.sequences = [{ id: 'sequence-9', name: 'SQ90' }]
        },
        startLoading: (state, episodeId) => {
          state.currentEpisodeId = episodeId
          state.isShotsLoading = true
        },
        setSequences: (state, episodeId) => {
          state.sequences = [...sequencesOf[episodeId]]
        },
        addSequence: (state, sequence) => {
          state.sequences = [...state.sequences, sequence]
        },
        updateSequence: (state, sequence) => {
          state.sequences = state.sequences.map(other =>
            other.id === sequence.id ? { ...other, ...sequence } : other
          )
        },
        endLoading: state => {
          state.isShotsLoading = false
        }
      },
      actions: {
        bulkCreateShots: (_, payload) => bulkCreateShots(payload),
        loadShots: () => {},
        newEpisode: (_, episode) => newEpisode(episode),
        newSequence: (_, sequence) => newSequence(sequence),
        newShot: (_, shot) => newShot(shot)
      }
    })

  const open = async (currentEpisodeId, shots, episodeList = episodes) => {
    shotStore.cache.shots = shots
    store = buildStore(currentEpisodeId, episodeList)
    wrapper = mountWithI18n(ManageShotsModal, {
      attachTo: document.body,
      props: { active: false },
      global: { plugins: [store] }
    })
    await wrapper.setProps({ active: true })
    // The opening focuses the episode field after a delay
    vi.runOnlyPendingTimers()
  }

  const loadEpisode = async (episodeId, shots) => {
    store.commit('startLoading', episodeId)
    store.commit('setSequences', episodeId)
    await flushPromises()
    shotStore.cache.shots = shots
    store.commit('endLoading')
    await flushPromises()
  }

  const lines = columnIndex =>
    wrapper
      .findAll('.shot-column')
      [columnIndex].findAll('.list .entity-line')
      .map(line => (line.classes('selected') ? '*' : '') + line.text())
  const pickEpisode = name =>
    wrapper
      .findAll('.shot-column')[0]
      .findAll('.entity-line')
      .find(line => line.text() === name)
      .trigger('click')
  const generateButton = () => wrapper.find('.bulk-fields ~ .field .button')

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    bulkCreateShots.mockReset()
    newEpisode.mockReset()
    newSequence.mockReset()
    newShot.mockReset()
    push.mockClear()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
    sequenceStore.cache.sequences = []
    shotStore.cache.shots = []
  })

  test('opens on the episode of the page', async () => {
    await open('episode-2', [buildShot('SH50', 'sequence-3')])
    expect(push).not.toHaveBeenCalled()
    expect(lines(0)).toEqual(['E01', '*E02'])
    expect(lines(1)).toEqual(['*SQ10'])
    await wrapper.findAll('.tab-button')[1].trigger('click')
    expect(wrapper.find('.bulk-fields input').element.value).toBe('SH51')
  })

  test('opens on the episode of the page once the episodes load', async () => {
    await open('episode-2', [buildShot('SH50', 'sequence-3')], [])
    expect(lines(0)).toEqual([])
    store.commit('setEpisodes', episodes)
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
    expect(lines(0)).toEqual(['E01', '*E02'])
    expect(lines(1)).toEqual(['*SQ10'])
    expect(lines(2)).toEqual(['SH50'])
  })

  test('adds a sequence to no episode once the page moves to a film', async () => {
    await open('episode-2', [])
    await wrapper.setProps({ active: false })
    store.commit('switchToFilm')
    await wrapper.setProps({ active: true })
    vi.runOnlyPendingTimers()
    const sequenceColumn = wrapper.findAll('.shot-column')[0]
    await sequenceColumn.find('input').setValue('SQ91')
    await sequenceColumn.find('.button').trigger('click')
    expect(newSequence).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'SQ91', episode_id: null })
    )
  })

  test('adds no sequence on a TV show without episodes yet', async () => {
    await open('episode-2', [])
    await wrapper.setProps({ active: false })
    // The page stays mounted when the production changes
    store.commit('setEpisodes', [])
    await wrapper.setProps({ active: true })
    vi.runOnlyPendingTimers()
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ01')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()
  })

  test('shows the shots created since the last opening', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-1')])
    await wrapper.setProps({ active: false })
    shotStore.cache.shots = [
      buildShot('SH01', 'sequence-1'),
      buildShot('SH02', 'sequence-1')
    ]
    await wrapper.setProps({ active: true })
    expect(lines(2)).toEqual(['SH01', 'SH02'])
  })

  // The page of the other production would open on an episode it lacks.
  test('stays on the production opened while an episode is created', async () => {
    await open('episode-1', [])
    newEpisode.mockImplementation(async () => {
      store.commit('setEpisodes', [{ id: 'episode-9', name: 'E90' }])
      return { id: 'episode-3', name: 'E03' }
    })
    const episodeColumn = wrapper.findAll('.shot-column')[0]
    await episodeColumn.find('input').setValue('E03')
    await episodeColumn.find('.button').trigger('click')
    await flushPromises()

    expect(newEpisode).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
  })

  test('creates nothing while the episode picked loads', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-1')])
    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await bulkTab.trigger('click')
    await pickEpisode('E02')
    expect(push).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { production_id: 'production-1', episode_id: 'episode-2' }
      })
    )
    expect(lines(1)).toEqual([])
    expect(generateButton().attributes('disabled')).toBeDefined()

    store.commit('startLoading', 'episode-2')
    store.commit('setSequences', 'episode-2')
    await flushPromises()
    expect(lines(1)).toEqual(['*SQ10'])
    expect(generateButton().attributes('disabled')).toBeDefined()
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()
    await singleTab.trigger('click')
    const shotField = wrapper.find('input[placeholder="SH01"]')
    await shotField.setValue('SH60')
    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(newShot).not.toHaveBeenCalled()
  })

  test('keeps the sequence picked when the sequences reload', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-2')])
    await wrapper
      .findAll('.shot-column')[1]
      .findAll('.entity-line')[1]
      .trigger('click')
    // A reload empties the shots before it loads them again
    shotStore.cache.shots = []
    store.commit('setSequences', 'episode-1')
    await flushPromises()
    expect(lines(1)).toEqual(['SQ01', '*SQ02'])
    expect(lines(2)).toEqual(['SH01'])
  })

  test('selects a sequence added from the modal', async () => {
    await open('episode-1', [])
    newSequence.mockImplementation(sequence => {
      const created = {
        id: 'sequence-4',
        name: sequence.name,
        parent_id: sequence.episode_id,
        episode_id: sequence.episode_id
      }
      store.commit('addSequence', created)
      return created
    })
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    await sequenceColumn.find('.button').trigger('click')
    await flushPromises()
    expect(lines(1)).toEqual(['SQ01', 'SQ02', '*SQ20'])
  })

  test('selects another sequence when the one picked moves away', async () => {
    await open('episode-1', [])
    await wrapper
      .findAll('.shot-column')[1]
      .findAll('.entity-line')[1]
      .trigger('click')
    // A sequence refreshed after a move carries both fields
    store.commit('updateSequence', {
      id: 'sequence-2',
      parent_id: 'episode-2',
      episode_id: 'episode-2'
    })
    await flushPromises()
    expect(lines(1)).toEqual(['*SQ01'])
  })

  test('follows the page back to the previous episode', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-1')])
    await pickEpisode('E02')
    await loadEpisode('episode-2', [buildShot('SH50', 'sequence-3')])
    expect(lines(1)).toEqual(['*SQ10'])
    await loadEpisode('episode-1', [buildShot('SH01', 'sequence-1')])
    expect(push).toHaveBeenCalledTimes(1)
    expect(lines(0)).toEqual(['*E01', 'E02'])
    expect(lines(1)).toEqual(['*SQ01', 'SQ02'])
    expect(lines(2)).toEqual(['SH01'])
  })

  test('moves the page back to an episode picked again before it moved', async () => {
    await open('episode-1', [])
    await pickEpisode('E02')
    await pickEpisode('E01')
    expect(push).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: { production_id: 'production-1', episode_id: 'episode-1' }
      })
    )
    expect(lines(1)).toEqual(['*SQ01', 'SQ02'])
  })

  test('keeps the sequence picked when the modal opens again', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-2')])
    await wrapper
      .findAll('.shot-column')[1]
      .findAll('.entity-line')[1]
      .trigger('click')
    await wrapper.setProps({ active: false })
    shotStore.cache.shots = [
      buildShot('SH01', 'sequence-2'),
      buildShot('SH02', 'sequence-2')
    ]
    await wrapper.setProps({ active: true })
    expect(lines(1)).toEqual(['SQ01', '*SQ02'])
    expect(lines(2)).toEqual(['SH01', 'SH02'])
  })

  test('checks a new sequence name against the episode picked', async () => {
    await open('episode-1', [])
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ01')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()

    await pickEpisode('E02')
    expect(
      sequenceColumn.find('.button').attributes('disabled')
    ).toBeUndefined()
  })

  test('checks a new sequence name against the sequences a search hides', async () => {
    await open('episode-1', [])
    // The search of the Sequences page leaves SQ03 out of the list
    sequenceStore.cache.sequences = [
      ...sequencesOf['episode-1'],
      { id: 'sequence-5', name: 'SQ03', episode_id: 'episode-1' },
      ...sequencesOf['episode-2']
    ]
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ03')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()

    await sequenceColumn.find('input').setValue('SQ10')
    expect(
      sequenceColumn.find('.button').attributes('disabled')
    ).toBeUndefined()
  })

  test('checks a new sequence name against a sequence just created', async () => {
    await open('episode-1', [])
    // A creation reply carries a parent_id and no episode_id
    store.commit('addSequence', {
      id: 'sequence-4',
      name: 'SQ20',
      parent_id: 'episode-1'
    })
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()
  })

  test('checks a new sequence name of a film against the sequences a search hides', async () => {
    await open('episode-1', [])
    store.commit('switchToFilm')
    await flushPromises()
    // Zou gives the sequences of a film the episode_id "None"
    sequenceStore.cache.sequences = [
      { id: 'sequence-9', name: 'SQ90', episode_id: 'None' },
      { id: 'sequence-8', name: 'SQ91', episode_id: 'None' }
    ]
    // A film has no episode column
    const sequenceColumn = wrapper.findAll('.shot-column')[0]
    await sequenceColumn.find('input').setValue('SQ91')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()

    await sequenceColumn.find('input').setValue('SQ92')
    expect(
      sequenceColumn.find('.button').attributes('disabled')
    ).toBeUndefined()
  })

  test('picks an episode added from the modal', async () => {
    await open('episode-1', [])
    newEpisode.mockImplementation(episode => {
      const created = { id: 'episode-3', name: episode.name }
      store.commit('setEpisodes', [...episodes, created])
      return Promise.resolve(created)
    })
    const episodeColumn = wrapper.findAll('.shot-column')[0]
    await episodeColumn.find('input').setValue('E03')
    await episodeColumn.find('.button').trigger('click')
    await flushPromises()
    expect(newEpisode).toHaveBeenCalledWith({
      name: 'E03',
      project_id: 'production-1'
    })
    expect(lines(0)).toEqual(['E01', 'E02', '*E03'])
    expect(push).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { production_id: 'production-1', episode_id: 'episode-3' }
      })
    )
    expect(episodeColumn.find('input').element.value).toBe('E04')
  })

  test('creates the shots in the episode picked once loaded', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-1')])
    await wrapper.findAll('.tab-button')[1].trigger('click')
    await pickEpisode('E02')
    await loadEpisode('episode-2', [buildShot('SH50', 'sequence-3')])
    expect(wrapper.find('.bulk-fields input').element.value).toBe('SH51')
    await generateButton().trigger('click')
    await flushPromises()
    expect(bulkCreateShots).toHaveBeenCalledWith({
      shotNames: expect.arrayContaining(['SH51']),
      sequenceName: 'SQ10',
      episodeName: 'E02'
    })
  })

  test('adds a single shot in the episode picked once loaded', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-1')])
    await pickEpisode('E02')
    expect(lines(2)).toEqual([])
    await loadEpisode('episode-2', [buildShot('SH50', 'sequence-3')])
    expect(lines(2)).toEqual(['SH50'])
    const shotField = wrapper.find('input[placeholder="SH01"]')
    await shotField.setValue('SH60')
    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(newShot).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'SH60', sequence_id: 'sequence-3' })
    )
  })

  test('lists every episode whatever the search of the Episodes page', async () => {
    await open('episode-1', [])
    store.commit('searchEpisodes', 'E02')
    await flushPromises()
    expect(lines(0)).toEqual(['*E01', 'E02'])
  })

  test('checks a new episode name against the episodes a search hides', async () => {
    await open('episode-1', [])
    store.commit('searchEpisodes', 'E01')
    await flushPromises()
    const episodeColumn = wrapper.findAll('.shot-column')[0]
    await episodeColumn.find('input').setValue('E02')
    expect(episodeColumn.find('.button').attributes('disabled')).toBeDefined()

    await episodeColumn.find('input').setValue('E03')
    expect(episodeColumn.find('.button').attributes('disabled')).toBeUndefined()
  })

  test('creates the shots in the episode picked while a search hides it', async () => {
    await open('episode-1', [buildShot('SH01', 'sequence-1')])
    store.commit('searchEpisodes', 'E02')
    await flushPromises()
    await wrapper.findAll('.tab-button')[1].trigger('click')
    await generateButton().trigger('click')
    await flushPromises()
    expect(bulkCreateShots).toHaveBeenCalledWith(
      expect.objectContaining({ sequenceName: 'SQ01', episodeName: 'E01' })
    )
  })

  test('lists no episode of the previous production after a switch', async () => {
    await open('episode-2', [])
    await wrapper.setProps({ active: false })
    store.commit('clearEpisodes')
    await wrapper.setProps({ active: true })
    vi.runOnlyPendingTimers()
    expect(lines(0)).toEqual([])
    expect(push).not.toHaveBeenCalled()
  })

  test('adds no sequence to an episode of the previous production', async () => {
    await open('episode-2', [])
    store.commit('clearEpisodes')
    await flushPromises()
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    expect(sequenceColumn.find('.button').attributes('disabled')).toBeDefined()
  })

  test('keeps the episode picked while a sequence added before is created', async () => {
    await open('episode-1', [])
    let reply
    newSequence.mockImplementation(
      sequence =>
        new Promise(resolve => {
          reply = () => {
            const created = {
              id: 'sequence-4',
              name: sequence.name,
              parent_id: sequence.episode_id,
              episode_id: sequence.episode_id
            }
            store.commit('addSequence', created)
            resolve(created)
          }
        })
    )
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    await sequenceColumn.find('.button').trigger('click')
    await pickEpisode('E02')
    await loadEpisode('episode-2', [buildShot('SH50', 'sequence-3')])
    reply()
    await flushPromises()
    expect(push).toHaveBeenCalledTimes(1)
    expect(lines(1)).toEqual(['*SQ10'])
    expect(lines(2)).toEqual(['SH50'])
  })

  // The client has reported the failed request already
  const failedRequest = () => {
    const err = new Error('Server error')
    markRequestFailure(err)
    return err
  }

  test.each([
    ['episode', 0, 'E03', newEpisode],
    ['sequence', 1, 'SQ20', newSequence],
    ['shot', 2, 'SH60', newShot]
  ])(
    'stops and tells when the %s creation fails',
    async (_, columnIndex, name, action) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      await open('episode-1', [buildShot('SH01', 'sequence-1')])
      let fail
      action.mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            fail = () => reject(failedRequest())
          })
      )
      const column = wrapper.findAll('.shot-column')[columnIndex]
      const button = column.find('button.is-success')
      const placeholder = `${name.slice(0, -2)}01`
      await column.find(`input[placeholder="${placeholder}"]`).setValue(name)
      await button.trigger('click')
      expect(button.classes()).toContain('is-loading')
      fail()
      await flushPromises()
      expect(button.classes()).not.toContain('is-loading')
      expect(column.find('.error').text()).toBe(
        'The creation failed. Please try again.'
      )
      expect(consoleError).toHaveBeenCalledWith(new Error('Server error'))
      await button.trigger('click')
      expect(column.find('.error').exists()).toBe(false)
    }
  )

  test('stops and reports a failure that is not a request one', async () => {
    const errorHandler = vi.fn()
    shotStore.cache.shots = []
    store = buildStore('episode-1', episodes)
    wrapper = mountWithI18n(ManageShotsModal, {
      attachTo: document.body,
      props: { active: false },
      global: { plugins: [store], config: { errorHandler } }
    })
    await wrapper.setProps({ active: true })
    vi.runOnlyPendingTimers()
    const bug = new Error('Sequence already exists')
    newSequence.mockRejectedValue(bug)
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    await sequenceColumn.find('.button').trigger('click')
    await flushPromises()
    expect(sequenceColumn.find('.button').classes()).not.toContain(
      'is-loading'
    )
    expect(errorHandler).toHaveBeenCalledWith(
      bug,
      expect.anything(),
      expect.anything()
    )
  })

  test('opens again without the failure of the last opening', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await open('episode-1', [])
    newSequence.mockRejectedValue(failedRequest())
    const sequenceColumn = wrapper.findAll('.shot-column')[1]
    await sequenceColumn.find('input').setValue('SQ20')
    await sequenceColumn.find('.button').trigger('click')
    await flushPromises()
    expect(sequenceColumn.find('.error').exists()).toBe(true)
    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })
    expect(sequenceColumn.find('.error').exists()).toBe(false)
  })
})
