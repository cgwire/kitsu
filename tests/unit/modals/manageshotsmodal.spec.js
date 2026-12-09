vi.mock('@/store', () => ({ default: {} }))

import { flushPromises, shallowMount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import { mountWithI18n } from '../fixtures/i18n'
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
      displayedEpisodes: () => episodes,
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
        displayedEpisodes: () => [],
        displayedSequences: () => sequences,
        isTVShow: () => false
      },
      actions: {
        bulkCreateShots: (_, payload) => bulkCreateShots(payload),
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
      'Fill in the Start, Count, and Step fields to see the shots to create.'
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
    expect(wrapper.emitted('add-shot')).toBeUndefined()

    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(wrapper.emitted('add-shot')).toHaveLength(1)
  })

  test('the Enter that picks the Single tab does not add a shot after an earlier one', async () => {
    await openBulk([])
    await wrapper.setProps({
      onAddShot: (shot, done) => {
        const created = buildShot(shot.name)
        shotStore.cache.shots = [...shotStore.cache.shots, created]
        done(created)
      }
    })
    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await singleTab.trigger('click')
    const shotField = wrapper.find('input[placeholder="SH01"]')
    await shotField.setValue('SH05')
    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(wrapper.emitted('add-shot')).toHaveLength(1)

    await bulkTab.trigger('click')
    await singleTab.trigger('keydown', { key: 'Enter' })
    await singleTab.trigger('click')
    await wrapper
      .find('input[placeholder="SH01"]')
      .trigger('keyup', { key: 'Enter' })
    expect(wrapper.emitted('add-shot')).toHaveLength(1)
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
      expect(wrapper.emitted('add-shot')).toBeUndefined()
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

    await wrapper.setProps({
      onAddShot: (shot, done) => {
        const created = buildShot(shot.name)
        shotStore.cache.shots = [...shotStore.cache.shots, created]
        done(created)
      }
    })
    const [singleTab, bulkTab] = wrapper.findAll('.tab-button')
    await singleTab.trigger('click')
    const shotField = wrapper.find('input[placeholder="SH01"]')
    await shotField.setValue('SH03')
    await shotField.trigger('keydown', { key: 'Enter' })
    await shotField.trigger('keyup', { key: 'Enter' })
    expect(wrapper.emitted('add-shot')).toHaveLength(1)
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
