import { flushPromises } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { createStore } from 'vuex'
import { createRouter, createWebHistory } from 'vue-router'

import drafts from '@/lib/drafts'
import tasksStore from '@/store/modules/tasks'
import taskStatusStore from '@/store/modules/taskstatus'

import AddComment from '@/components/widgets/AddComment.vue'
import CommentEditor from '@/components/widgets/CommentEditor.vue'
import FormattingToolbar from '@/components/widgets/FormattingToolbar.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checklist from '@/components/widgets/Checklist.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

// The tasks module pulls in the root store, which this spec does not need
// built.
vi.mock('@/store', () => ({ default: {} }))

const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/tasks/:id', name: 'task', component: { template: '' } }]
})

const makeDraftComment = () =>
  reactive({
    attachments: [],
    checklist: [],
    link: null,
    nextRevision: undefined,
    showCommentArea: false,
    showLinkField: false,
    task_status_id: 'task-status-1',
    text: ''
  })

const makeFormWithFile = name => {
  const form = new FormData()
  form.append('file', new Blob(), name || 'test.png')
  return form
}

describe('AddComment', () => {
  let store, wrapper, draftComment, clearedProgress

  const taskStatusList = [
    {
      id: 'task-status-1',
      name: 'Todo',
      short_name: 'TODO',
      color: '#ECECEC',
      is_artist_allowed: true,
      is_client_allowed: true,
      is_feedback_request: false
    },
    {
      id: 'task-status-2',
      name: 'WIP',
      short_name: 'WIP',
      color: '#22D160',
      is_artist_allowed: true,
      is_client_allowed: true,
      is_feedback_request: false
    }
  ]

  const task = {
    id: 'task-1',
    entity_name: 'Shot 01',
    task_type_id: 'task-type-1',
    task_status_id: 'task-status-1',
    project_id: 'production-1'
  }

  const publishingProductions = () =>
    new Map([
      [
        'production-1',
        { id: 'production-1', is_publish_default_for_artists: true }
      ]
    ])

  const mountComment = async (
    getterOverrides = {},
    stubs = {},
    storeOptions = {},
    mountOptions = {}
  ) => {
    draftComment = makeDraftComment()
    clearedProgress = []

    store = createStore({
      strict: true,
      state: storeOptions.state,
      getters: {
        isDarkTheme: () => false,
        isCurrentUserAdmin: () => false,
        isCurrentUserArtist: () => false,
        isCurrentUserClient: () => false,
        isCurrentUserManager: () => false,
        currentUserRoleForProduction: () => () => null,
        departmentMap: () => new Map(),
        getProductionDepartmentIds: () => () => [],
        isTaskRevisionTaken: () => () => false,
        isTaskStatusAllowedForCurrentUser:
          taskStatusStore.getters.isTaskStatusAllowedForCurrentUser,
        productionMap: () =>
          new Map([
            [
              'production-1',
              {
                id: 'production-1',
                name: 'Test',
                is_publish_default_for_artists: false
              }
            ]
          ]),
        taskStatusMap: () =>
          new Map(taskStatusList.map(s => [s.id, s])),
        taskTypeMap: () =>
          new Map([
            ['task-type-1', { id: 'task-type-1', name: 'Animation' }]
          ]),
        uploadProgress: () => ({}),
        ...getterOverrides
      },
      mutations: {
        CLEAR_UPLOAD_PROGRESS: (state, names) => clearedProgress.push(names),
        ...storeOptions.mutations
      }
    })

    await router.push('/tasks/task-1')
    await router.isReady()

    wrapper = mountForm({ mountOptions, stubs })
  }

  // A form on the draft and the store of the last mountComment.
  const mountForm = ({ mountOptions = {}, props = {}, stubs = {} } = {}) =>
    shallowMountWithI18n(AddComment, {
      ...mountOptions,
      props: {
        task,
        taskStatus: taskStatusList,
        team: [],
        taskTypes: [],
        ...props
      },
      global: {
        plugins: [store, router],
        provide: {
          draftComment
        },
        directives: {
          focus: () => {},
          autosize: () => {}
        },
        stubs: {
          'at-ta': false,
          CommentMentionItem: false,
          EmojiButton: true,
          AddAttachmentModal: true,
          ConfirmModal: true,
          ...stubs
        }
      }
    })

  // Most cases go through the Markdown source, a textarea: the rich text
  // editor has its own spec, and the block below.
  beforeEach(() => {
    localStorage.setItem('comments:markdown-source', 'true')
    return mountComment()
  })

  // A form listens on the document until it is unmounted, and keeps its text
  // as the draft of its task, which the next form would open with.
  afterEach(() => {
    if (wrapper.exists()) {
      wrapper.unmount()
    }
    localStorage.clear()
  })

  it('renders the status tab as active by default', () => {
    const tabs = wrapper.findAll('.tab-row span')
    const statusTab = tabs[0]
    expect(statusTab.classes()).toContain('active')
  })

  describe('while Zou saves the comment', () => {
    beforeEach(() => {
      wrapper.unmount()
      return mountComment({}, { AtTextarea: false, ButtonSimple: false })
    })

    it('locks the form without graying it', async () => {
      await wrapper.setProps({ isLoading: true })
      const field = wrapper.find('textarea')
      expect(field.element.disabled).toBe(false)
      expect(field.element.readOnly).toBe(true)

      await field.trigger('keydown', { key: 'Enter', ctrlKey: true })
      await wrapper.find('.post-button').trigger('click')
      expect(wrapper.emitted('add-comment')).toBeUndefined()
    })

    it('grays the form during an upload', async () => {
      const form = new FormData()
      form.append('file', new File(['frame'], 'sh010.mp4'))
      await wrapper.setProps({ isLoading: true, previewForms: [form] })
      expect(wrapper.find('textarea').element.disabled).toBe(true)
    })

    it('flies the paper plane until the end of a loop', async () => {
      const button = wrapper.find('.post-button')
      expect(button.classes()).not.toContain('is-sending')

      await wrapper.setProps({ isLoading: true })
      expect(button.classes()).toContain('is-sending')
      await button.find('.icon').trigger('animationiteration')
      expect(button.classes()).toContain('is-sending')

      await wrapper.setProps({ isLoading: false })
      expect(button.classes()).toContain('is-sending')
      await button.find('.icon').trigger('animationiteration')
      expect(button.classes()).not.toContain('is-sending')
    })

    it('gives the focused field the color of the status', async () => {
      const color = () =>
        wrapper.find('textarea').element.style.getPropertyValue('--focus-color')
      expect(color()).toBe('var(--text-alt)')

      draftComment.task_status_id = 'task-status-2'
      await nextTick()
      expect(color()).toBe('#22D160')

      await wrapper.setProps({ isStatusLocked: true })
      expect(color()).toBe('')
    })

    it('gives its content, and takes it back', async () => {
      const checklist = [{ text: 'Eyes', checked: false }]
      const form = new FormData()
      form.append('file', new File(['notes'], 'notes.txt'))
      const attachments = [form]
      Object.assign(draftComment, { attachments, checklist, text: 'Nice' })
      const content = wrapper.vm.takeContent()
      expect(draftComment).toMatchObject({
        attachments: [],
        checklist: [],
        text: ''
      })

      wrapper.vm.putContentBack(content)
      expect(draftComment).toMatchObject({
        attachments,
        checklist,
        text: 'Nice'
      })
    })

    // A refused draft would otherwise go to the whole team on the next try.
    it('takes a draft back as a draft', async () => {
      wrapper.vm.putContentBack({
        attachments: [],
        checklist: [],
        forClient: false,
        isDraft: true,
        text: 'Nice'
      })

      expect(wrapper.vm.takeContent().isDraft).toBe(true)
      expect(wrapper.vm.takeContent().isDraft).toBe(false)
    })
  })

  describe('unpublished comment', () => {
    const otherTask = { ...task, id: 'task-2' }

    beforeEach(() => {
      wrapper.unmount()
      return mountComment(
        { currentUserRoleForProduction: () => () => 'manager' },
        { ButtonSimple: false }
      )
    })

    const lock = () => wrapper.find('.draft-toggle').trigger('click')

    const isPostedAsDraft = async () => {
      await wrapper.find('.post-button').trigger('click')
      return wrapper.emitted('add-comment').at(-1).at(-1)
    }

    it('posts with the status of the task, the selector hidden', async () => {
      draftComment.task_status_id = 'task-status-2'
      draftComment.text = 'Late again'
      await lock()

      expect(wrapper.find('.status-selector').exists()).toBe(false)
      expect(await isPostedAsDraft()).toBe(true)
      expect(wrapper.emitted('add-comment')[0]).toContain('task-status-1')
    })

    it('hides the lock from an artist', async () => {
      wrapper.unmount()
      await mountComment()
      expect(wrapper.find('.draft-toggle').exists()).toBe(false)
    })

    it('does not lock the comment of the next task', async () => {
      await lock()
      await wrapper.setProps({ task: otherTask })
      draftComment.text = 'Well done'

      expect(await isPostedAsDraft()).toBe(false)
    })

    // The text waits in the storage: back without the lock, it would go to
    // the whole team.
    it('locks the text again back on its task', async () => {
      draftComment.text = 'Late again'
      await lock()
      await wrapper.setProps({ task: otherTask })
      await wrapper.setProps({ task })

      expect(draftComment.text).toBe('Late again')
      expect(await isPostedAsDraft()).toBe(true)
    })

    it('drops the lock on the publish tab, which hides it', async () => {
      await lock()
      draftComment.mode = 'publish'
      await nextTick()
      draftComment.mode = 'status'
      await nextTick()

      expect(await isPostedAsDraft()).toBe(false)
    })
  })

  describe('formatting', () => {
    const findToolbar = () => wrapper.findComponent(FormattingToolbar)
    const findToggle = () => wrapper.find('.formatting-button')

    beforeEach(() => {
      wrapper.unmount()
      return mountComment({}, { AtTextarea: false, ButtonSimple: false })
    })

    it('shows the toolbar on demand, and remembers it', async () => {
      expect(findToolbar().exists()).toBe(false)
      await findToggle().trigger('click')
      expect(findToolbar().exists()).toBe(true)

      wrapper.unmount()
      await mountComment({}, { AtTextarea: false, ButtonSimple: false })
      expect(findToolbar().exists()).toBe(true)
      await findToggle().trigger('click')
      expect(findToolbar().exists()).toBe(false)
    })

    it('hides with the comment field in publish mode', async () => {
      await findToggle().trigger('click')
      draftComment.mode = 'publish'
      await nextTick()
      expect(findToolbar().exists()).toBe(false)
      expect(findToggle().exists()).toBe(false)
    })

    it('formats the selected text of the draft', async () => {
      await findToggle().trigger('click')
      const field = wrapper.find('textarea')
      await field.setValue('Great work')
      field.element.setSelectionRange(0, 5)
      findToolbar().vm.$emit('select', 'bold')
      expect(draftComment.text).toBe('**Great** work')
    })

    it('formats the selected text with a shortcut', async () => {
      const field = wrapper.find('textarea')
      await field.setValue('Great work')
      field.element.setSelectionRange(0, 5)
      const event = new KeyboardEvent('keydown', {
        key: 'i',
        ctrlKey: true,
        cancelable: true
      })
      field.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
      expect(draftComment.text).toBe('_Great_ work')
    })
  })

  it('switches to publish mode on tab click', async () => {
    const tabs = wrapper.findAll('.tab-row span')
    await tabs[1].trigger('click')
    expect(draftComment.mode).toBe('publish')
  })

  it('keeps the publish tab from a client', async () => {
    wrapper.unmount()
    await mountComment({ currentUserRoleForProduction: () => () => 'client' })
    expect(wrapper.findAll('.tab-row span')).toHaveLength(1)
    expect(draftComment.mode).toBe('status')
  })

  // The task panel also serves pages outside any production, where the role
  // of the route is the one the user has in the studio: Zou refuses a
  // revision to a client of the production of the task.
  describe('role on the production of the task', () => {
    const roles = { 'production-1': 'user', 'production-2': 'client' }
    const mountOffProduction = () =>
      mountComment({
        currentUserRoleForProduction: () => productionId => roles[productionId],
        isCurrentUserArtist: () => true
      })

    it('keeps the publish tab from a client of that production', async () => {
      wrapper.unmount()
      await mountOffProduction()
      await wrapper.setProps({ task: { ...task, project_id: 'production-2' } })
      expect(wrapper.findAll('.tab-row span')).toHaveLength(1)
    })

    it('leaves the publish mode for a task where the user is a client', async () => {
      wrapper.unmount()
      await mountOffProduction()
      await wrapper.findAll('.tab-row span')[1].trigger('click')
      expect(draftComment.mode).toBe('publish')

      await wrapper.setProps({
        task: { ...task, id: 'task-2', project_id: 'production-2' }
      })

      expect(draftComment.mode).toBe('status')
    })

    it.each(['user', 'vendor'])(
      'opens in publish mode for an artist of a production that defaults to it: %s',
      async role => {
        wrapper.unmount()
        await mountComment({
          currentUserRoleForProduction: () => () => role,
          productionMap: publishingProductions
        })
        expect(draftComment.mode).toBe('publish')
      }
    )

    // Going into publish mode empties the checklist, saved as the draft of
    // the task.
    it('stays out of the publish mode on the way back from a client task', async () => {
      wrapper.unmount()
      await mountComment({
        currentUserRoleForProduction: () => productionId => roles[productionId],
        productionMap: publishingProductions
      })
      await wrapper.setProps({
        task: { ...task, id: 'task-2', project_id: 'production-2' }
      })
      expect(draftComment.mode).toBe('status')

      await wrapper.setProps({ task: { ...task, id: 'task-3' } })

      expect(draftComment.mode).toBe('status')
    })
  })

  // The player of the task panel holds a hidden form of its own, which
  // shares the draft of the panel and mounts with the first revision shown.
  describe('form mounted on a draft in use', () => {
    it('keeps the panel on the publish tab', async () => {
      await wrapper.findAll('.tab-row span')[1].trigger('click')

      mountForm().unmount()
      await nextTick()

      expect(draftComment.mode).toBe('publish')
      expect(wrapper.findAll('.tab-row span')[1].classes()).toContain('active')
    })

    it('keeps an artist on the status tab picked', async () => {
      wrapper.unmount()
      await mountComment({
        currentUserRoleForProduction: () => () => 'user',
        productionMap: publishingProductions
      })
      await wrapper.findAll('.tab-row span')[0].trigger('click')

      mountForm().unmount()

      expect(draftComment.mode).toBe('status')
    })

    it('moves a client off the publish tab', async () => {
      const roles = { 'production-1': 'user', 'production-2': 'client' }
      wrapper.unmount()
      await mountComment({
        currentUserRoleForProduction: () => productionId => roles[productionId]
      })
      await wrapper.findAll('.tab-row span')[1].trigger('click')
      wrapper.unmount()

      wrapper = mountForm({
        props: { task: { ...task, id: 'task-2', project_id: 'production-2' } }
      })

      expect(draftComment.mode).toBe('status')
    })
  })

  // The task panel offers the statuses the role of the user on the production
  // of the task allows, and My Tasks lists the tasks of several productions.
  describe('status the form starts from', () => {
    const retake = {
      id: 'task-status-3',
      name: 'Retake',
      short_name: 'RETAKE',
      color: '#FF3860',
      is_artist_allowed: false,
      is_client_allowed: false,
      is_feedback_request: false
    }

    const startOnRetake = async (isStudioArtist, productionRole) => {
      wrapper.unmount()
      await mountComment({
        isCurrentUserArtist: () => isStudioArtist,
        currentUserRoleForProduction: () => productionId =>
          productionId === 'production-1' ? productionRole : null,
        taskStatusMap: () =>
          new Map([...taskStatusList, retake].map(s => [s.id, s]))
      })
      await wrapper.setProps({
        task: { ...task, id: 'task-2', task_status_id: retake.id },
        taskStatus: [taskStatusList[1], taskStatusList[0]]
      })
      return draftComment.task_status_id
    }

    it('leaves a status the role on the production of the task forbids', async () => {
      expect(await startOnRetake(false, 'user')).toBe('task-status-2')
    })

    it('keeps a status the role on the production of the task allows', async () => {
      expect(await startOnRetake(true, 'supervisor')).toBe(retake.id)
    })

    it('leaves a status the production of the task closes to clients', async () => {
      wrapper.unmount()
      await mountComment({
        currentUserRoleForProduction: () => productionId =>
          productionId === 'production-1' ? 'client' : null,
        productionMap: () =>
          new Map([
            [
              'production-1',
              {
                id: 'production-1',
                name: 'Test',
                is_publish_default_for_artists: false,
                task_statuses_link: {
                  'task-status-1': { is_client_allowed: false }
                }
              }
            ]
          ])
      })
      await wrapper.setProps({
        task: { ...task, id: 'task-2' },
        taskStatus: [taskStatusList[1], taskStatusList[0]]
      })
      expect(draftComment.task_status_id).toBe('task-status-2')
    })
  })

  // Zou names no file in its refusal: the page hands the name over.
  it('names the file Zou cannot read as a picture', async () => {
    await wrapper.setProps({ unreadablePictureName: 'sh010.png' })

    expect(wrapper.find('.error em').text()).toBe(
      '"sh010.png" could not be read as a picture.'
    )
  })

  // A client turns the frame on once for every comment, and the toggle hides
  // beside a picture.
  describe('frame toggle', () => {
    const postAs = async (role, props) => {
      wrapper.unmount()
      await mountComment(
        { currentUserRoleForProduction: () => () => role },
        { AtTextarea: false }
      )
      await wrapper.setProps({ fps: 25, frame: 24, revision: 3, ...props })
      await wrapper.find('textarea').setValue('Nice')
      await wrapper.find('.post-button').trigger('click')
      return wrapper.emitted('add-comment')[0][0]
    }

    beforeEach(() => {
      localStorage.setItem('comments:add-frame-when-posting', 'true')
    })

    // The form keeps its text as a draft of the task.
    afterEach(() => {
      localStorage.removeItem('comments:add-frame-when-posting')
      drafts.clearTaskDraft(task.id)
    })

    it.each(['client', 'user', 'manager'])(
      'puts the frame first beside a movie, for a %s',
      async role => {
        expect(await postAs(role, { isMovie: true })).toBe(
          'v3 00:00:00:24 (25) \n\nNice'
        )
      }
    )

    it('leaves the frame out beside a picture', async () => {
      expect(await postAs('user', { isMovie: false })).toBe('Nice')
    })

    it('keeps the frame off for a user who turned it off', async () => {
      localStorage.setItem('comments:add-frame-when-posting', 'false')
      expect(await postAs('user', { isMovie: true })).toBe('Nice')
    })

    // The frame is one of the revision shown, not of the one to publish.
    const findToggle = () =>
      wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.props('icon') === 'clock')

    it('shows beside a movie, out of the publication of a revision', async () => {
      expect(findToggle()).toBeUndefined()
      await wrapper.setProps({ isMovie: true })
      expect(findToggle().props('title')).toBe('Add current frame to comment')
      draftComment.mode = 'publish'
      await wrapper.vm.$nextTick()
      expect(findToggle()).toBeUndefined()
    })

    // A button of the row, lit while on, as the one of the formatting bar.
    it('turns off on a click, and remembers it', async () => {
      wrapper.unmount()
      await mountComment()
      await wrapper.setProps({ isMovie: true })
      expect(findToggle().props('active')).toBe(true)
      expect(findToggle().attributes('aria-pressed')).toBe('true')

      await findToggle().vm.$emit('click')

      expect(findToggle().props('active')).toBe(false)
      expect(localStorage.getItem('comments:add-frame-when-posting')).toBe(
        'false'
      )
    })
  })

  it('has the comment input area in status mode', () => {
    // at-ta wraps the comment textarea. Verify the comment area exists.
    const html = wrapper.html()
    expect(
      html.includes('at-ta') || html.includes('textarea')
    ).toBe(true)
  })

  it('emits add-comment when post button is clicked in status mode', async () => {
    const postButton = wrapper.find('.post-button')
    await postButton.trigger('click')
    expect(wrapper.emitted('add-comment')).toBeTruthy()
  })

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
    ['Ctrl+Cmd', { ctrlKey: true, metaKey: true }]
  ])('posts the comment once on %s+Enter', async (_, modifiers) => {
    wrapper.unmount()
    await mountComment({}, { AtTextarea: false })
    const textarea = wrapper.find('textarea')
    await textarea.setValue('Ready')
    // Safari and Firefox fire no keyup for a key pressed while Cmd is held.
    await textarea.trigger('keydown', { key: 'Enter', keyCode: 13, ...modifiers })

    expect(wrapper.emitted('add-comment')).toHaveLength(1)
  })

  // Chrome fires the keyup, after the repeats of a held key.
  it('posts the comment once on a held Cmd+Enter and its release', async () => {
    wrapper.unmount()
    await mountComment({}, { AtTextarea: false })
    const textarea = wrapper.find('textarea')
    await textarea.setValue('Ready')
    const enter = { key: 'Enter', keyCode: 13, metaKey: true }
    await textarea.trigger('keydown', enter)
    await textarea.trigger('keydown', { ...enter, repeat: true })
    await textarea.trigger('keyup', enter)

    expect(wrapper.emitted('add-comment')).toHaveLength(1)
  })

  // The stubs name vue-at after its component name, AtTextarea.
  it('wraps a pasted Windows path in backticks', async () => {
    wrapper.unmount()
    await mountComment({}, { AtTextarea: false })
    const textarea = wrapper.find('textarea')
    await textarea.trigger('paste', {
      clipboardData: { files: [], getData: () => 'S:\\8_anim\\_lib' }
    })
    await wrapper.find('.post-button').trigger('click')
    expect(wrapper.emitted('add-comment')[0][0]).toBe('`S:\\8_anim\\_lib`')
  })

  // The page and the panel leave the form to someone only mentioned on a task
  // whose status the store does not know: a stale cache.
  it('asks a locked form to reload on a status it does not know', async () => {
    wrapper.unmount()
    await mountComment({}, { AtTextarea: false })
    await wrapper.setProps({
      isStatusLocked: true,
      task: { ...task, task_status_id: 'task-status-new' }
    })
    await wrapper.find('textarea').setValue('Noted')

    await wrapper.find('.post-button').trigger('click')

    expect(wrapper.emitted('add-comment')).toBeUndefined()
    expect(wrapper.text()).toContain(
      'The selected task status is not available anymore.'
    )
  })

  // The store updates the task in place when someone else changes its status,
  // and Zou refuses the comment of someone only mentioned with any other one.
  it('posts the status the task holds now from a locked form', async () => {
    wrapper.unmount()
    await mountComment({}, { AtTextarea: false })
    const liveTask = reactive({ ...task })
    await wrapper.setProps({ isStatusLocked: true, task: liveTask })
    await wrapper.find('textarea').setValue('Noted')

    liveTask.task_status_id = 'task-status-2'
    await nextTick()
    await wrapper.find('.post-button').trigger('click')

    expect(wrapper.emitted('add-comment')[0][3]).toBe('task-status-2')
  })

  // The extra preview modal of the panel may upload at the same time.
  it('clears the progress of its own files only when it publishes', async () => {
    await wrapper.setProps({ previewForms: [makeFormWithFile('sh010.mp4')] })

    await wrapper.find('.post-button').trigger('click')

    expect(clearedProgress).toEqual([['sh010.mp4']])
  })

  // Snapshots taken once the attachment dialog is closed would land in it,
  // and the dialog empties itself when it opens again.
  describe('snapshots', () => {
    const attachmentModal = {
      name: 'AddAttachmentModal',
      template: '<div />',
      emits: ['cancel', 'confirm'],
      methods: {
        addFiles: () => {},
        hideAnnotationLoading: () => {},
        showAnnotationLoading: () => {}
      }
    }

    beforeEach(async () => {
      wrapper.unmount()
      await mountComment({}, { AddAttachmentModal: attachmentModal })
    })

    // Confirming the files already in it closes it too.
    it.each(['cancel', 'confirm'])(
      'stops them when the attachment dialog closes on %s',
      event => {
        const signal = wrapper.vm.showAnnotationLoading('standard')
        expect(signal.aborted).toBe(false)

        wrapper.findComponent({ name: 'AddAttachmentModal' }).vm.$emit(event, [])

        expect(signal.aborted).toBe(true)
      }
    )

    it('stops them when it goes away', () => {
      const signal = wrapper.vm.showAnnotationLoading('standard')

      wrapper.unmount()

      expect(signal.aborted).toBe(true)
    })
  })

  describe('exposed methods', () => {
    it('reset clears text, attachments, checklist and link', () => {
      draftComment.text = 'some text'
      draftComment.attachments = [new FormData()]
      draftComment.checklist = [{ text: 'task', checked: false }]
      draftComment.link = 'https://example.com'
      wrapper.vm.reset()
      expect(draftComment.text).toBe('')
      expect(draftComment.attachments).toEqual([])
      expect(draftComment.checklist).toEqual([])
      expect(draftComment.link).toBeNull()
      expect(draftComment.nextRevision).toBeUndefined()
    })

    // Zou keeps a null checklist on the comments that predate the column.
    it('setValue reads a null checklist as an empty one', async () => {
      await wrapper.vm.setValue({
        text: 'Client note',
        checklist: null,
        attachment_files: []
      })
      await nextTick()

      expect(draftComment.text).toBe('Client note')
      expect(draftComment.checklist).toEqual([])
    })
  })

  describe('form validation', () => {
    it('is always valid in status mode', () => {
      expect(wrapper.vm.isValidForm).toBe(true)
    })

    it('is invalid in publish mode without preview forms', async () => {
      draftComment.mode = 'publish'
      await wrapper.setProps({ previewForms: [] })
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isValidForm).toBe(false)
    })

    it('is valid in publish mode with preview forms', async () => {
      draftComment.mode = 'publish'
      await wrapper.setProps({
        previewForms: [makeFormWithFile('test.png')]
      })
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isValidForm).toBe(true)
    })

    it('treats an empty revision as auto and stays valid', async () => {
      draftComment.mode = 'publish'
      await wrapper.setProps({ previewForms: [makeFormWithFile('test.png')] })
      draftComment.nextRevision = ''
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isValidForm).toBe(true)
    })

    it('allows revision 0', async () => {
      draftComment.mode = 'publish'
      await wrapper.setProps({ previewForms: [makeFormWithFile('test.png')] })
      draftComment.nextRevision = '0'
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isValidForm).toBe(true)
    })

    it('rejects a negative revision', async () => {
      draftComment.mode = 'publish'
      await wrapper.setProps({ previewForms: [makeFormWithFile('test.png')] })
      draftComment.nextRevision = '-1'
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isValidForm).toBe(false)
    })
  })

  describe('revision-below-current warning', () => {
    it('flags a revision lower than or equal to the current one', async () => {
      await wrapper.setProps({ revision: 5 })
      draftComment.nextRevision = '5'
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isRevisionBelowCurrent).toBe(true)
      draftComment.nextRevision = '3'
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isRevisionBelowCurrent).toBe(true)
    })

    it('does not flag a revision greater than the current one', async () => {
      await wrapper.setProps({ revision: 5 })
      draftComment.nextRevision = '6'
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isRevisionBelowCurrent).toBe(false)
    })

    it('does not flag an empty or auto revision', async () => {
      await wrapper.setProps({ revision: 5 })
      draftComment.nextRevision = ''
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isRevisionBelowCurrent).toBe(false)
      draftComment.nextRevision = undefined
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.isRevisionBelowCurrent).toBe(false)
    })
  })

  describe('revision pre-fill from dropped files', () => {
    it('pre-fills the revision encoded in the file name, including v0', async () => {
      await wrapper.setProps({
        previewForms: [makeFormWithFile('shot_v000.png')]
      })
      await wrapper.vm.$nextTick()
      expect(draftComment.nextRevision).toBe('000')
    })

    it('leaves the revision auto when the file name has none', async () => {
      await wrapper.setProps({ previewForms: [makeFormWithFile('shot.png')] })
      await wrapper.vm.$nextTick()
      expect(draftComment.nextRevision).toBeUndefined()
    })
  })

  // Zou refuses such a revision once the comment is out with its notifications
  // and its status change: nothing may leave the comment box.
  describe('revision the task already has', () => {
    const {
      ADD_PREVIEW_END,
      DELETE_PREVIEW_END,
      LOAD_TASK_COMMENTS_END,
      NEW_TASK_COMMENT_END,
      REMOVE_TASK_COMMENT
    } = tasksStore.mutations

    const takenMessage = () => wrapper.find('.error em')
    const selectFile = name =>
      wrapper.setProps({ previewForms: [makeFormWithFile(name)] })
    const publish = () => wrapper.find('.post-button').trigger('click')
    const publishedRevision = () => wrapper.emitted('add-comment')[0][4]

    const makeComment = (id, previews = []) => ({
      id,
      person: { id: 'person-1', first_name: 'Ann', last_name: 'Lee' },
      person_id: 'person-1',
      previews,
      task_status: {}
    })

    const storedComment = id =>
      store.state.taskComments[task.id].find(comment => comment.id === id)

    const loadRevision = (revision, taskId = task.id) =>
      store.commit('LOAD_TASK_COMMENTS_END', {
        taskId,
        comments: [
          makeComment(`comment-${revision}`, [
            { id: `preview-${revision}`, revision }
          ])
        ]
      })

    const receiveRevision = revision => {
      const commentId = `comment-${revision}`
      store.commit('NEW_TASK_COMMENT_END', {
        comment: makeComment(commentId),
        taskId: task.id
      })
      store.commit('ADD_PREVIEW_END', {
        preview: { id: `preview-${revision}`, revision },
        taskId: task.id,
        commentId,
        comment: storedComment(commentId)
      })
    }

    beforeEach(async () => {
      wrapper.unmount()
      await mountComment(
        { isTaskRevisionTaken: tasksStore.getters.isTaskRevisionTaken },
        {},
        {
          state: {
            taskComments: {},
            taskEntityPreviews: {},
            taskMap: new Map(),
            taskPreviews: {}
          },
          mutations: {
            ADD_PREVIEW_END,
            DELETE_PREVIEW_END,
            LOAD_TASK_COMMENTS_END,
            NEW_TASK_COMMENT_END,
            REMOVE_TASK_COMMENT
          }
        }
      )
      loadRevision(3)
      draftComment.mode = 'publish'
      await nextTick()
    })

    it('refuses the number read from the file name', async () => {
      await selectFile('sh010_v003.mov')

      expect(takenMessage().text()).toBe(
        'Revision 3 already exists. Choose another number.'
      )
      expect(wrapper.find('#input-revision').classes()).toContain(
        'below-current'
      )
      expect(wrapper.find('.post-button').attributes('disabled')).toBe('true')

      await publish()

      expect(wrapper.emitted('add-comment')).toBeUndefined()
    })

    it('refuses a number typed in the field', async () => {
      await selectFile('sh010_v004.mov')
      expect(takenMessage().exists()).toBe(false)

      await wrapper.find('#input-revision').setValue(3)

      expect(takenMessage().text()).toContain('Revision 3 ')
      await publish()
      expect(wrapper.emitted('add-comment')).toBeUndefined()
    })

    it('takes revision 0 for a revision', async () => {
      loadRevision(0)

      await selectFile('sh010_v000.mov')
      expect(takenMessage().text()).toContain('Revision 0 ')

      await wrapper.find('#input-revision').setValue(4)
      expect(takenMessage().exists()).toBe(false)

      await wrapper.find('#input-revision').setValue(0)
      expect(takenMessage().text()).toContain('Revision 0 ')
    })

    it('publishes a number the task does not have', async () => {
      await selectFile('sh010_v004.mov')

      expect(takenMessage().exists()).toBe(false)
      await publish()
      expect(publishedRevision()).toBe(4)
    })

    it('publishes under the next number once the field is cleared', async () => {
      await selectFile('sh010_v003.mov')

      await wrapper.find('.preview-delete-revision').trigger('click')

      expect(takenMessage().exists()).toBe(false)
      await publish()
      expect(publishedRevision()).toBeUndefined()
    })

    // Number('') is 0, a revision like any other.
    it('reads an emptied field as the next number', async () => {
      loadRevision(0)
      await selectFile('sh010_v004.mov')

      await wrapper.find('#input-revision').setValue('')

      expect(takenMessage().exists()).toBe(false)
      await publish()
      expect(publishedRevision()).toBeUndefined()
    })

    it('ignores the revisions of another task', async () => {
      loadRevision(7, 'task-2')

      await selectFile('sh010_v007.mov')

      expect(takenMessage().exists()).toBe(false)
    })

    it('follows a revision published by someone else meanwhile', async () => {
      await selectFile('sh010_v004.mov')

      receiveRevision(4)
      await nextTick()

      expect(takenMessage().text()).toContain('Revision 4 ')
    })

    it('gives back the revision of a comment deleted meanwhile', async () => {
      await selectFile('sh010_v003.mov')

      store.commit('REMOVE_TASK_COMMENT', {
        task,
        comment: storedComment('comment-3')
      })
      await nextTick()

      expect(takenMessage().exists()).toBe(false)
      await publish()
      expect(publishedRevision()).toBe(3)
    })

    // The trash of the player leaves the entry of the revision in the store.
    it('gives back a revision whose files were all deleted', async () => {
      await selectFile('sh010_v003.mov')

      store.commit('DELETE_PREVIEW_END', {
        taskId: task.id,
        previewId: 'preview-3'
      })
      await nextTick()

      expect(takenMessage().exists()).toBe(false)
      await publish()
      expect(publishedRevision()).toBe(3)
    })

    // Its first file joins the store while the next ones still upload.
    it('stays quiet during its own publication', async () => {
      await selectFile('sh010_v004.mov')
      await wrapper.setProps({ isLoading: true })

      receiveRevision(4)
      await nextTick()

      expect(takenMessage().exists()).toBe(false)
    })

    it('leaves a plain comment alone', async () => {
      draftComment.mode = 'status'
      draftComment.nextRevision = '3'
      await nextTick()

      expect(takenMessage().exists()).toBe(false)
      await publish()
      expect(wrapper.emitted('add-comment')).toHaveLength(1)
    })
  })

  it('moves the notes of its checklist', async () => {
    draftComment.checklist = [
      { text: 'Pose', checked: false },
      { text: 'Blink', checked: false }
    ]
    await wrapper.vm.$nextTick()
    const list = wrapper.findComponent(Checklist)
    expect(list.props('sortable')).toBe(true)

    await list.vm.$emit('move-item', { from: 0, to: 1 })

    expect(draftComment.checklist.map(item => item.text)).toEqual([
      'Blink',
      'Pose'
    ])
  })

  describe('mode switching', () => {
    it('clears checklist and attachments when switching to publish', async () => {
      draftComment.checklist = [{ text: 'task', checked: false }]
      draftComment.attachments = [new FormData()]
      draftComment.mode = 'publish'
      await wrapper.vm.$nextTick()
      expect(draftComment.checklist).toEqual([])
      expect(draftComment.attachments).toEqual([])
    })

    it('emits clear-files when switching back to status mode', async () => {
      draftComment.mode = 'publish'
      await wrapper.vm.$nextTick()
      draftComment.mode = 'status'
      await wrapper.vm.$nextTick()
      expect(wrapper.emitted('clear-files')).toBeTruthy()
    })
  })

  describe('drag and drop', () => {
    it('sets isDragging on dragover', async () => {
      await wrapper.trigger('dragover')
      expect(wrapper.classes()).toContain('is-dragging')
    })

    it('removes isDragging on dragleave', async () => {
      await wrapper.trigger('dragover')
      await wrapper.trigger('dragleave')
      expect(wrapper.classes()).not.toContain('is-dragging')
    })

    const dropFileOn = element => {
      const event = new Event('drop', { bubbles: true })
      event.dataTransfer = { files: [new File([''], 'notes.txt')] }
      element.dispatchEvent(event)
    }

    it('attaches a file dropped on an icon stroke', () => {
      const svgNamespace = 'http://www.w3.org/2000/svg'
      const icon = document.createElementNS(svgNamespace, 'svg')
      const stroke = document.createElementNS(svgNamespace, 'path')
      icon.appendChild(stroke)
      wrapper.find('.button-row').element.appendChild(icon)
      dropFileOn(stroke)
      expect(draftComment.attachments).toHaveLength(1)
    })

    it('ignores a drop handled by the attachment modal', () => {
      const modalBox = document.createElement('div')
      modalBox.className = 'box attachment-modal-box'
      const dropMask = document.createElement('div')
      dropMask.id = 'drop-mask'
      modalBox.appendChild(dropMask)
      wrapper.element.appendChild(modalBox)
      dropFileOn(dropMask)
      expect(draftComment.attachments).toHaveLength(0)
    })

    // Zou refuses such a file only once the comment is out, with its
    // notifications, and the whole publication goes back.
    describe('of a file Zou does not take for a revision', () => {
      const unsupportedError = name =>
        `"${name}" cannot be added: its file format is not supported.`

      const dropFiles = async names => {
        const event = new Event('drop', { bubbles: true })
        event.dataTransfer = { files: names.map(name => new File([''], name)) }
        wrapper.element.dispatchEvent(event)
        await nextTick()
      }

      const errorTexts = () =>
        wrapper.findAll('.error em').map(e => e.text())

      beforeEach(async () => {
        draftComment.mode = 'publish'
        await nextTick()
      })

      it('keeps it out of the revision and names it', async () => {
        await dropFiles(['SH010.PNG', 'SWT_EP04_CH_Duck.tpl.7z'])

        const [forms] = wrapper.emitted('file-drop')[0]
        expect(forms.map(form => form.get('file').name)).toEqual([
          'SH010.PNG'
        ])
        expect(errorTexts()).toEqual([
          unsupportedError('SWT_EP04_CH_Duck.tpl.7z')
        ])
      })

      it('names only the files of the last drop', async () => {
        await dropFiles(['a.7z', 'b.docx'])
        expect(errorTexts()).toEqual([
          unsupportedError('a.7z'),
          unsupportedError('b.docx')
        ])

        await dropFiles(['sh010.png'])
        expect(errorTexts()).toEqual([])
      })

      it('forgets the refused files on the comment tab', async () => {
        await dropFiles(['a.7z'])
        expect(errorTexts()).toEqual([unsupportedError('a.7z')])
        draftComment.mode = 'status'
        await nextTick()
        expect(errorTexts()).toEqual([])
      })

      it('forgets the refused files on another task', async () => {
        await dropFiles(['a.7z'])
        expect(errorTexts()).toEqual([unsupportedError('a.7z')])
        await wrapper.setProps({ task: { ...task, id: 'task-2' } })
        expect(errorTexts()).toEqual([])
      })

      it('forgets the refused files once the comment is out', async () => {
        await dropFiles(['a.7z'])
        expect(errorTexts()).toEqual([unsupportedError('a.7z')])
        wrapper.vm.reset()
        await nextTick()
        expect(errorTexts()).toEqual([])
      })

      // Zou takes any file as an attachment.
      it('attaches it on the comment tab', async () => {
        draftComment.mode = 'status'
        await nextTick()
        await dropFiles(['a.7z'])
        expect(draftComment.attachments).toHaveLength(1)
        expect(errorTexts()).toEqual([])
      })
    })
  })

  describe('suggestion list', () => {
    // vue-at opens its list 10 ms after the keystroke.
    const typeComment = async text => {
      await wrapper.find('textarea').setValue(text)
      await vi.advanceTimersByTimeAsync(20)
    }
    const isListOpen = () => wrapper.find('.atwho-panel').exists()
    const pressOn = async element => {
      element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await vi.advanceTimersByTimeAsync(20)
    }

    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper.unmount()
      await mountComment(
        {},
        { AtTextarea: false },
        {},
        { attachTo: document.body }
      )
      await wrapper.setProps({ isMovie: true })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    // My Tasks shows tasks of any production, whatever the current one.
    it('offers the departments of the production of its task', async () => {
      wrapper.unmount()
      await mountComment(
        {
          departmentMap: () =>
            new Map([
              ['department-layout', { id: 'department-layout', name: 'Layout' }],
              ['department-model', { id: 'department-model', name: 'Modeling' }]
            ]),
          getProductionDepartmentIds: () => productionId =>
            productionId === 'production-1'
              ? ['department-model']
              : ['department-layout']
        },
        { AtTextarea: false },
        {},
        { attachTo: document.body }
      )

      await typeComment('Ready @')

      expect(wrapper.find('.atwho-view').text()).toContain('Modeling')
      expect(wrapper.find('.atwho-view').text()).not.toContain('Layout')
    })

    // Notifications shows the tasks of any production, and the form stays from
    // one task to the next.
    it('offers a client of the production of its task no artist', async () => {
      const roles = { 'production-1': 'user', 'production-2': 'client' }
      // Both productions have the same team and departments.
      const departmentIds = []
      wrapper.unmount()
      await mountComment(
        {
          currentUserRoleForProduction: () => productionId =>
            roles[productionId],
          getProductionDepartmentIds: () => () => departmentIds
        },
        { AtTextarea: false },
        {},
        { attachTo: document.body }
      )
      await wrapper.setProps({
        team: [
          { id: 'person-1', full_name: 'Ana Artist', role: 'user' },
          { id: 'person-2', full_name: 'Max Manager', role: 'manager' }
        ]
      })
      await typeComment('Ready @')
      expect(wrapper.find('.atwho-view').text()).toContain('Ana Artist')

      await wrapper.setProps({
        task: { ...task, id: 'task-2', project_id: 'production-2' }
      })
      await typeComment('Ready @')
      expect(wrapper.find('.atwho-view').text()).toContain('Max Manager')
      expect(wrapper.find('.atwho-view').text()).not.toContain('Ana Artist')
    })

    // A frame points at a movie: a picture or no preview has none.
    it('leaves the frame out beside a picture', async () => {
      await wrapper.setProps({ isMovie: false })

      await typeComment('Ready @fra')
      expect(isListOpen()).toBe(false)

      await typeComment('Ready @frame ')
      expect(wrapper.find('textarea').element.value).toBe('Ready @frame ')
    })

    it('closes its list on a press elsewhere, not on the list', async () => {
      await typeComment('Ready @')
      expect(isListOpen()).toBe(true)

      await pressOn(wrapper.find('.atwho-li').element)
      expect(isListOpen()).toBe(true)

      await pressOn(document.body)
      expect(isListOpen()).toBe(false)
    })

    // In a player, a press on the list moves the focus to the player, the
    // closest focusable container of the field.
    it('keeps its list open while an entry is picked in a player', async () => {
      await typeComment('Ready @')
      const player = wrapper.element.parentElement
      player.tabIndex = -1

      const entry = wrapper.find('.atwho-li')
      entry.element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      player.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(true)

      // The frame entry gives the time of the frame.
      await entry.trigger('click')
      expect(wrapper.find('textarea').element.value).toBe(
        'Ready v1 00:00:00:00 (1) '
      )
    })

    // Shift+Tab in a player gives the focus to the player.
    it('closes its list once a player takes the focus from the field', async () => {
      await typeComment('Ready @')
      const player = wrapper.element.parentElement
      player.tabIndex = -1
      const field = wrapper.find('textarea').element
      field.focus()
      // A press in the field moves the caret.
      await pressOn(field)
      expect(isListOpen()).toBe(true)

      player.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
    })

    it('keeps its list open for the one focus a press on the list gives to a player', async () => {
      await typeComment('Ready @')
      const player = wrapper.element.parentElement
      player.tabIndex = -1
      await pressOn(wrapper.find('.atwho-li').element)
      player.focus()
      wrapper.find('textarea').element.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(true)

      player.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
    })

    // A press on the scroll bar of the list moves no focus. A player listens
    // to the keys on the document, and takes the focus on Shift+Tab.
    it('closes its list once a key gives the focus to a player', async () => {
      let player = null
      const onFocusToggle = () => player.focus()
      document.addEventListener('keydown', onFocusToggle, true)
      onTestFinished(() => {
        document.removeEventListener('keydown', onFocusToggle, true)
      })
      wrapper.unmount()
      await mountComment(
        {},
        { AtTextarea: false },
        {},
        { attachTo: document.body }
      )
      await wrapper.setProps({ isMovie: true })
      player = wrapper.element.parentElement
      player.tabIndex = -1
      await typeComment('Ready @')
      await pressOn(wrapper.find('.atwho-view').element)
      expect(isListOpen()).toBe(true)

      await wrapper
        .find('textarea')
        .trigger('keydown', { key: 'Tab', shiftKey: true })
      await vi.advanceTimersByTimeAsync(20)
      expect(document.activeElement).toBe(player)
      expect(isListOpen()).toBe(false)
    })

    it('closes its list once the focus leaves the field', async () => {
      await typeComment('Ready @')
      // A focus on the field keeps the list: vue-at focuses it again when an
      // entry is picked.
      wrapper.find('textarea').element.focus()
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(true)

      const nextField = document.createElement('button')
      document.body.appendChild(nextField)
      nextField.focus()
      await vi.advanceTimersByTimeAsync(20)
      nextField.remove()
      expect(isListOpen()).toBe(false)
    })

    // vue-at reopens its list at each new array of members, and the form
    // renders again at each frame of the player.
    it('keeps its list closed while the frame changes', async () => {
      await typeComment('Ready @')
      await pressOn(document.body)

      await wrapper.setProps({ frame: 12 })
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen()).toBe(false)
    })

    // vue-at picks its highlighted entry on Enter, whatever the modifiers.
    it.each([
      ['Ctrl', 'ctrlKey'],
      ['Cmd', 'metaKey']
    ])(
      'posts the text as typed on %s+Enter, its list open',
      async (key, modifier) => {
        await typeComment('Ready @')
        expect(isListOpen()).toBe(true)

        const field = wrapper.find('textarea')
        const enter = { key: 'Enter', keyCode: 13, [modifier]: true }
        await field.trigger('keydown', enter)
        await field.trigger('keyup', enter)

        expect(isListOpen()).toBe(false)
        expect(wrapper.emitted('add-comment')[0][0]).toBe('Ready @')
      }
    )

    // vue-at reads the field again 50 ms after a keystroke: a send within that
    // delay got its list back over the text sent.
    it('keeps its list closed after a send right after a keystroke', async () => {
      await typeComment('Ready @')
      const field = wrapper.find('textarea')
      await field.trigger('keydown', { keyCode: 50 })
      await field.trigger('keydown', { key: 'Enter', keyCode: 13, ctrlKey: true })
      await field.trigger('keyup', { key: 'Enter', keyCode: 13, ctrlKey: true })

      await vi.advanceTimersByTimeAsync(200)
      expect(isListOpen()).toBe(false)
    })

    // On a busy page, that read of vue-at comes later still.
    it('keeps its list closed after a send until the next input', async () => {
      await typeComment('Ready @')
      const field = wrapper.find('textarea')
      await field.trigger('keydown', { key: 'Enter', keyCode: 13, ctrlKey: true })
      await field.trigger('keyup', { key: 'Enter', keyCode: 13, ctrlKey: true })
      await vi.advanceTimersByTimeAsync(200)

      await field.trigger('keydown', { keyCode: 50 })
      await vi.advanceTimersByTimeAsync(60)
      expect(isListOpen()).toBe(false)

      await typeComment('Ready @')
      expect(isListOpen()).toBe(true)
    })
  })

  describe('rich text editor', () => {
    const findEditor = () => wrapper.findComponent(CommentEditor)
    const findToolbar = () => wrapper.findComponent(FormattingToolbar)
    const field = () => wrapper.find('.ProseMirror')

    const mountEditor = async () => {
      wrapper.unmount()
      localStorage.removeItem('comments:markdown-source')
      await mountComment(
        {},
        {
          AtTextarea: false,
          CommentEditor: false,
          CommentMentionChip: false,
          EditorContent: false,
          FormattingToolbar: false,
          NodeViewWrapper: false
        },
        {},
        { attachTo: document.body }
      )
      await flushPromises()
    }

    beforeEach(mountEditor)

    it('posts its text as Markdown on Ctrl+Enter', async () => {
      findEditor().vm.insertText('Ready')
      findEditor().vm.format('bold')
      findEditor().vm.insertText('now')
      await field().trigger('keydown', { key: 'Enter', ctrlKey: true })
      expect(wrapper.emitted('add-comment')[0][0]).toBe('Ready**now**')
    })

    it('formats its text from the toolbar', async () => {
      localStorage.setItem('comments:show-formatting', 'true')
      await mountEditor()
      findToolbar().vm.$emit('select', 'italic')
      findEditor().vm.insertText('Great')
      expect(draftComment.text).toBe('*Great*')
    })

    it('inserts an emoji at the caret', async () => {
      findEditor().vm.insertText('Nice ')
      wrapper.findComponent({ name: 'EmojiButton' }).vm.$emit('select', {
        i: '👍'
      })
      expect(draftComment.text).toBe('Nice 👍')
    })

    it('inserts the frame as its timecode beside a movie', async () => {
      await wrapper.setProps({ isMovie: true, frame: 24, revision: 3 })
      findEditor().vm.insertText('See @fra')
      await flushPromises()
      await field().trigger('keydown', { key: 'Enter' })
      expect(draftComment.text).toBe('See v3 00:00:00:24 (25)')
    })

    it('switches to the source, and remembers it', async () => {
      localStorage.setItem('comments:show-formatting', 'true')
      await mountEditor()
      findToolbar().vm.$emit('toggle-source')
      await nextTick()
      expect(wrapper.find('textarea').exists()).toBe(true)
      expect(localStorage.getItem('comments:markdown-source')).toBe('true')
    })

    it('opens a draft it cannot show in the source', async () => {
      drafts.setTaskDraft('task-1', { text: '| a |\n|---|\n| 1 |' })
      await mountEditor()
      expect(field().exists()).toBe(false)
      expect(wrapper.find('textarea').element.value).toBe(
        '| a |\n|---|\n| 1 |'
      )
    })
  })
})
