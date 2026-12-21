vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/productions/p1/shots', params: {} })
}))

import { shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'

import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

const store = createStore({
  getters: {
    departmentMap: () => new Map(),
    getProductionDepartmentIds: () => () => [],
    getTaskStatusForCurrentUser: () => () => [],
    isCurrentUserClient: () => false,
    productionMap: () => new Map(),
    taskMap: () => new Map()
  }
})

const buildComment = (id, checklist) => ({
  id,
  text: `Text of ${id}`,
  task_status_id: `status-${id}`,
  checklist,
  attachment_files: []
})

// TaskInfo keeps the modal mounted and opens it by setting the comment and
// the active flag together; the modal resets its form on both changes.
const openOn = async (wrapper, comment) => {
  await wrapper.setProps({ commentToEdit: comment, active: true })
  vi.advanceTimersByTime(100)
}

const confirmForm = wrapper => {
  wrapper.findComponent(ModalFooter).vm.$emit('confirm')
  return wrapper.emitted('confirm').at(-1)[0]
}

// The link field of a preview comment reports its browser validity.
let isLinkValid = true
const TextFieldStub = {
  name: 'TextField',
  emits: ['enter', 'update:modelValue'],
  methods: {
    checkValidity: () => isLinkValid,
    focus() {}
  },
  template: '<input />'
}

describe('modals/EditCommentModal', () => {
  let wrapper

  const mountModal = (stubs = {}, options = {}) =>
    shallowMount(EditCommentModal, {
      ...options,
      global: {
        plugins: [store],
        stubs: { TextField: TextFieldStub, ...stubs }
      },
      props: { active: false, commentToEdit: null }
    })

  beforeEach(() => {
    vi.useFakeTimers()
    isLinkValid = true
    wrapper = mountModal()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  // Zou takes an attachment of any format, and a drop already brings any.
  it('offers every file in its attachment picker', () => {
    const modal = mountModal({ FileUpload: false })
    const input = modal.find('input[type=file]')
    expect(input.exists()).toBe(true)
    expect(input.attributes('accept') ?? '').toBe('')
    modal.unmount()
  })

  it('loads the checklist of the comment to edit', async () => {
    const checklist = [{ checked: true, text: 'Fix the arm' }]
    await openOn(wrapper, buildComment('comment-1', checklist))
    expect(confirmForm(wrapper)).toMatchObject({
      id: 'comment-1',
      text: 'Text of comment-1',
      checklist
    })
  })

  it('moves the notes of the checklist', async () => {
    const checklist = [
      { checked: false, text: 'Pose' },
      { checked: false, text: 'Blink' }
    ]
    await openOn(wrapper, buildComment('comment-1', checklist))
    const list = wrapper.findComponent(Checklist)
    expect(list.props('sortable')).toBe(true)

    await list.vm.$emit('move-item', { from: 1, to: 0 })

    expect(confirmForm(wrapper).checklist.map(item => item.text)).toEqual([
      'Blink',
      'Pose'
    ])
  })

  // Without them the clock of each item stayed hidden: items added while
  // editing could get no timecode.
  it('lets the checklist set the frame of the movie', async () => {
    await wrapper.setProps({ frame: 58, isMovie: true, revision: 2 })
    await openOn(wrapper, buildComment('comment-1', []))
    expect(wrapper.findComponent(Checklist).props()).toMatchObject({
      frame: 59,
      isMoviePreview: true,
      revision: 2
    })
  })

  // The checklist widget sets the frame of an item in place.
  it('keeps the posted items when an edit is cancelled', async () => {
    const item = { checked: false, text: 'Fix the arm', frame: 1, revision: 1 }
    await openOn(wrapper, buildComment('comment-1', [item]))
    const entry = wrapper.findComponent(Checklist).props('checklist')[0]
    entry.frame = 59
    entry.revision = 2
    expect(item).toMatchObject({ frame: 1, revision: 1 })
  })

  // Comments older than Zou's checklist column keep a null checklist.
  // TaskInfo also hands the modal the comment to delete, so a failed reset
  // left that comment's text and status in the form.
  it('edits a comment whose checklist is null', async () => {
    await wrapper.setProps({
      commentToEdit: buildComment('deleted', [{ checked: false, text: 'x' }])
    })
    await openOn(wrapper, buildComment('legacy', null))
    expect(confirmForm(wrapper)).toMatchObject({
      id: 'legacy',
      text: 'Text of legacy',
      task_status_id: 'status-legacy',
      checklist: []
    })
  })

  // The link field confirms on Enter, past the grayed confirm button.
  it('does not confirm on Enter while the link is invalid', async () => {
    await openOn(wrapper, {
      ...buildComment('with-preview', []),
      previews: [{ id: 'preview-1' }]
    })
    const linkField = wrapper.findComponent({ name: 'TextField' })
    isLinkValid = false

    await linkField.vm.$emit('update:modelValue', 'not a link')
    linkField.vm.$emit('enter')
    expect(wrapper.emitted('confirm')).toBeUndefined()

    isLinkValid = true
    await linkField.vm.$emit('update:modelValue', 'https://example.com')
    linkField.vm.$emit('enter')
    expect(wrapper.emitted('confirm')[0][0]).toMatchObject({
      links: ['https://example.com']
    })
  })

  it('wraps a pasted Windows path in backticks', async () => {
    wrapper.unmount()
    wrapper = mountModal({ AtTextarea: false })
    await openOn(wrapper, buildComment('comment-1', []))
    await wrapper.vm.$nextTick()
    const textarea = wrapper.find('textarea')
    textarea.element.setSelectionRange(0, textarea.element.value.length)
    await textarea.trigger('paste', {
      clipboardData: { files: [], getData: () => 'S:\\8_anim\\_lib' }
    })
    expect(confirmForm(wrapper).text).toBe('`S:\\8_anim\\_lib`')
  })

  // Ctrl+Enter in the text lands on the confirmation, past the confirm
  // button that waits for the save.
  it('does not confirm Ctrl+Enter while a save runs', async () => {
    wrapper.unmount()
    wrapper = mountModal({ AtTextarea: false })
    await openOn(wrapper, buildComment('comment-1', []))
    const textarea = wrapper.find('textarea')

    await wrapper.setProps({ isLoading: true })
    await textarea.trigger('keydown', { key: 'Enter', keyCode: 13, ctrlKey: true })
    expect(wrapper.emitted('confirm')).toBeUndefined()

    await wrapper.setProps({ isLoading: false })
    await textarea.trigger('keydown', { key: 'Enter', keyCode: 13, ctrlKey: true })
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  // Safari and Firefox fire no keyup for a key pressed while Cmd is held.
  it.each([
    ['Cmd', { metaKey: true }],
    ['Ctrl+Cmd', { ctrlKey: true, metaKey: true }]
  ])('confirms once on %s+Enter', async (_, modifiers) => {
    wrapper.unmount()
    wrapper = mountModal({ AtTextarea: false })
    await openOn(wrapper, buildComment('comment-1', []))

    await wrapper.find('textarea').trigger('keydown', { key: 'Enter', keyCode: 13, ...modifiers })

    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  // Chrome fires the keyup, after the repeats of a held key.
  it('confirms once on a held Cmd+Enter and its release', async () => {
    wrapper.unmount()
    wrapper = mountModal({ AtTextarea: false })
    await openOn(wrapper, buildComment('comment-1', []))
    const textarea = wrapper.find('textarea')
    const enter = { key: 'Enter', keyCode: 13, metaKey: true }

    await textarea.trigger('keydown', enter)
    await textarea.trigger('keydown', { ...enter, repeat: true })
    await textarea.trigger('keyup', enter)

    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  // Deleted in another session, or moved to another task, since the window
  // opened: the page flags it.
  describe('comment that left the task', () => {
    const footer = () => wrapper.findComponent(ModalFooter)

    it('says so and grays the save button', async () => {
      await openOn(wrapper, buildComment('comment-1', []))
      await wrapper.setProps({ isDeleted: true })
      expect(footer().props()).toMatchObject({
        errorText: 'comments.edit_deleted_error',
        isDisabled: true,
        isError: true
      })
    })

    // Enter in a field lands on the confirmation too.
    it('saves nothing', async () => {
      await openOn(wrapper, buildComment('comment-1', []))
      await wrapper.setProps({ isDeleted: true })
      footer().vm.$emit('confirm')
      expect(wrapper.emitted('confirm')).toBeUndefined()
    })

    it('keeps the text typed', async () => {
      wrapper.unmount()
      wrapper = mountModal({ AtTextarea: false })
      await openOn(wrapper, buildComment('comment-1', []))
      await wrapper.find('textarea').setValue('Retake the pose')

      await wrapper.setProps({ isDeleted: true })

      expect(wrapper.find('textarea').element.value).toBe('Retake the pose')
    })

    it('leaves the message of a failed save to the others', async () => {
      await openOn(wrapper, buildComment('comment-1', []))
      await wrapper.setProps({ isError: true })
      expect(footer().props()).toMatchObject({
        errorText: 'comments.edit_error',
        isDisabled: false,
        isError: true
      })
    })
  })

  // The comment form of a task lists the same statuses, in the same order.
  describe('statuses', () => {
    const statuses = [
      { id: 'status-retake', name: 'Retake', short_name: 'retake' },
      { id: 'status-wip', name: 'Work In Progress', short_name: 'wip' }
    ]
    const done = { id: 'status-done', name: 'Done', short_name: 'done' }
    const buildProduction = (id, retakePriority, wipPriority) => ({
      id,
      task_statuses_link: {
        'status-retake': { priority: retakePriority },
        'status-wip': { priority: wipPriority }
      }
    })

    const listStatuses = async (
      currentProduction,
      productions,
      props = {},
      statusesOf = () => statuses,
      comment = buildComment('comment-1', [])
    ) => {
      const productionStore = createStore({
        getters: {
          currentProduction: () => currentProduction,
          currentUserRoleForProduction: () => () => 'user',
          departmentMap: () => new Map(),
          getProductionDepartmentIds: () => () => [],
          getTaskStatusForCurrentUser: () => productionId =>
            statusesOf(productionId),
          isCurrentUserClient: () => false,
          isDarkTheme: () => false,
          productionMap: () =>
            new Map(productions.map(production => [production.id, production])),
          taskStatusMap: () =>
            new Map([...statuses, done].map(status => [status.id, status])),
          taskMap: () =>
            new Map([
              [
                'task-1',
                {
                  id: 'task-1',
                  task_type_id: 'task-type-anim',
                  task_status_id: 'status-wip'
                }
              ]
            ])
        }
      })
      wrapper.unmount()
      wrapper = shallowMountWithI18n(EditCommentModal, {
        global: {
          plugins: [productionStore],
          stubs: { ComboboxStatus: false, TextField: TextFieldStub }
        },
        props: { active: false, commentToEdit: null, ...props }
      })
      await openOn(wrapper, comment)
      await wrapper.find('[role="combobox"]').trigger('click')
      return wrapper
        .findAll('[role="option"] .tag')
        .map(tag => tag.attributes('title'))
    }

    it('lists the statuses in the order of the production', async () => {
      const production = buildProduction('production-1', 2, 1)

      expect(await listStatuses(production, [production])).toEqual([
        'Work In Progress',
        'Retake'
      ])
    })

    // On My Tasks, the current production can be any other one.
    it('lists the statuses in the order of the given production', async () => {
      const currentProduction = buildProduction('production-1', 1, 2)
      const taskProduction = buildProduction('production-2', 2, 1)

      expect(
        await listStatuses(
          currentProduction,
          [currentProduction, taskProduction],
          { productionId: 'production-2' }
        )
      ).toEqual(['Work In Progress', 'Retake'])
    })

    // The task keeps its current status, outside the ones of its task type.
    it('lists the statuses of the task type of the task', async () => {
      const production = {
        ...buildProduction('production-1', 1, 2),
        task_type_links: {
          'task-type-anim': { task_status_ids: ['status-done'] }
        }
      }

      expect(
        await listStatuses(
          production,
          [production],
          {},
          () => [...statuses, done],
          { ...buildComment('comment-1', []), object_id: 'task-1' }
        )
      ).toEqual(['Done', 'Work In Progress'])
    })

    // The comment keeps its own status too, so editing its text stays possible.
    it('lists the status of the edited comment', async () => {
      const production = {
        ...buildProduction('production-1', 1, 2),
        task_type_links: {
          'task-type-anim': { task_status_ids: ['status-done'] }
        }
      }

      expect(
        await listStatuses(
          production,
          [production],
          {},
          () => [...statuses, done],
          {
            ...buildComment('comment-1', []),
            object_id: 'task-1',
            task_status_id: 'status-retake'
          }
        )
      ).toEqual(['Done', 'Retake', 'Work In Progress'])
    })

    it('lists the statuses of the given production', async () => {
      const currentProduction = buildProduction('production-1', 1, 2)
      const taskProduction = {
        id: 'production-2',
        task_statuses_link: {
          'status-done': { priority: 2 },
          'status-wip': { priority: 1 }
        }
      }

      expect(
        await listStatuses(
          currentProduction,
          [currentProduction, taskProduction],
          { productionId: 'production-2' },
          productionId =>
            productionId === 'production-2' ? [done, statuses[1]] : statuses
        )
      ).toEqual(['Work In Progress', 'Done'])
    })
  })

  describe('suggestion list', () => {
    const isListOpen = () => wrapper.find('.atwho-panel').exists()

    // vue-at opens its list 10 ms after the keystroke.
    beforeEach(async () => {
      wrapper.unmount()
      wrapper = mountModal({ AtTextarea: false }, { attachTo: document.body })
      await openOn(wrapper, buildComment('comment-1', []))
      await wrapper.setProps({ isMovie: true })
      await wrapper.find('textarea').setValue('Ready @')
      await vi.advanceTimersByTimeAsync(20)
    })

    // A frame points at a movie: a picture or no preview has none.
    it('leaves the frame out beside a picture', async () => {
      await wrapper.setProps({ isMovie: false })
      const field = wrapper.find('textarea')

      await field.setValue('Ready @fra')
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)

      await field.setValue('Ready @frame ')
      await vi.advanceTimersByTimeAsync(20)
      expect(field.element.value).toBe('Ready @frame ')
    })

    it('closes its list on a press elsewhere in the window', async () => {
      expect(isListOpen()).toBe(true)

      wrapper
        .find('.box')
        .element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
    })

    it('closes its list once the focus leaves the field', async () => {
      expect(isListOpen()).toBe(true)

      const nextField = document.createElement('button')
      wrapper.find('.box').element.appendChild(nextField)
      nextField.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
    })

    // vue-at closes its list on Escape and lets the key go on to the window.
    it('closes its list on Escape, and the window on the next one', async () => {
      const field = wrapper.find('textarea')

      await field.trigger('keydown', { key: 'Escape', keyCode: 27 })
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
      expect(wrapper.emitted('cancel')).toBeUndefined()

      await field.trigger('keydown', { key: 'Escape', keyCode: 27 })
      expect(wrapper.emitted('cancel')).toHaveLength(1)
    })

    // vue-at reads the field again 50 ms after a keystroke.
    it('keeps its list closed after an Escape until the next input', async () => {
      const field = wrapper.find('textarea')

      await field.trigger('keydown', { keyCode: 65 })
      await field.trigger('keydown', { key: 'Escape', keyCode: 27 })
      await vi.advanceTimersByTimeAsync(100)
      expect(isListOpen()).toBe(false)

      await field.setValue('Ready @a')
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(true)
    })

    // A held key repeats its keydown.
    it('keeps the window open while Escape is held', async () => {
      const field = wrapper.find('textarea')

      await field.trigger('keydown', { key: 'Escape', keyCode: 27 })
      await field.trigger('keydown', { key: 'Escape', keyCode: 27, repeat: true })
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
      expect(wrapper.emitted('cancel')).toBeUndefined()
    })

    // A press on the list, released outside it, leaves the focus on the window
    // and the list open.
    it('closes its list alone on Escape with the focus on the window', async () => {
      wrapper
        .find('.atwho-li')
        .element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      wrapper.element.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(true)

      await wrapper.trigger('keydown', { key: 'Escape', keyCode: 27 })
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
      expect(wrapper.emitted('cancel')).toBeUndefined()
    })

    // A press on the list moves the focus to the window, the closest focusable
    // container of the field.
    it('keeps its list open while an entry is picked with the mouse', async () => {
      const entry = wrapper.find('.atwho-li')
      entry.element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      wrapper.element.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(document.activeElement).toBe(wrapper.element)
      expect(isListOpen()).toBe(true)

      // The frame entry gives the time of the frame.
      await entry.trigger('click')
      expect(wrapper.find('textarea').element.value).toBe(
        'Ready v1 00:00:00:00 (1) '
      )
    })

    // The window of a task of another production than the current one, as
    // on My Tasks.
    it('offers the departments of the given production', async () => {
      const departmentStore = createStore({
        getters: {
          currentUserRoleForProduction: () => () => 'user',
          departmentMap: () =>
            new Map([
              ['department-layout', { id: 'department-layout', name: 'Layout' }],
              ['department-model', { id: 'department-model', name: 'Modeling' }]
            ]),
          getProductionDepartmentIds: () => productionId =>
            productionId === 'production-2'
              ? ['department-model']
              : ['department-layout'],
          getTaskStatusForCurrentUser: () => () => [],
          isCurrentUserClient: () => false,
          productionMap: () => new Map(),
          taskMap: () => new Map()
        }
      })
      wrapper.unmount()
      wrapper = shallowMount(EditCommentModal, {
        attachTo: document.body,
        global: {
          plugins: [departmentStore],
          stubs: { AtTextarea: false, TextField: TextFieldStub }
        },
        props: { active: false, commentToEdit: null, productionId: 'production-2' }
      })
      await openOn(wrapper, buildComment('comment-1', []))
      await wrapper.find('textarea').setValue('Ready @')
      await vi.advanceTimersByTimeAsync(20)

      expect(wrapper.find('.atwho-view').text()).toContain('Modeling')
      expect(wrapper.find('.atwho-view').text()).not.toContain('Layout')
    })

    // The task page passes the modal no production: the role of the page
    // applies. The task panel passes the production of its task: on
    // Notifications, the role of the page is the one the user has in the
    // studio.
    it.each([
      ['the page', { isClientOnPage: true, productionId: null }],
      ['the given production', { isClientOnPage: false, productionId: 'production-2' }]
    ])(
      'offers a client of %s no artist',
      async (title, { isClientOnPage, productionId }) => {
        const clientStore = createStore({
          getters: {
            currentUserRoleForProduction: () => id =>
              id === 'production-2' ? 'client' : 'user',
            departmentMap: () => new Map(),
            getProductionDepartmentIds: () => () => [],
            getTaskStatusForCurrentUser: () => () => [],
            isCurrentUserClient: () => isClientOnPage,
            productionMap: () => new Map(),
            taskMap: () => new Map()
          }
        })
        wrapper.unmount()
        wrapper = shallowMount(EditCommentModal, {
          attachTo: document.body,
          global: {
            plugins: [clientStore],
            stubs: { AtTextarea: false, TextField: TextFieldStub }
          },
          props: {
            active: false,
            commentToEdit: null,
            productionId,
            team: [
              { id: 'person-1', full_name: 'Ana Artist', role: 'user' },
              { id: 'person-2', full_name: 'Max Manager', role: 'manager' }
            ]
          }
        })
        await openOn(wrapper, buildComment('comment-1', []))
        await wrapper.find('textarea').setValue('Ready @')
        await vi.advanceTimersByTimeAsync(20)

        expect(wrapper.find('.atwho-view').text()).toContain('Max Manager')
        expect(wrapper.find('.atwho-view').text()).not.toContain('Ana Artist')
      }
    )

    // The other comment fields show the same avatar, which is no link.
    it('lists people with the small avatar of the comment fields', async () => {
      await wrapper.setProps({
        team: [{ id: 'person-1', full_name: 'Kevin Layout', role: 'user' }]
      })
      await wrapper.find('textarea').setValue('Ready @Kev')
      await vi.advanceTimersByTimeAsync(20)

      expect(
        wrapper.find('.atwho-li').findComponent(PeopleAvatar).props()
      ).toMatchObject({ size: 20, isLazy: false, isLink: false })
    })
  })
})
