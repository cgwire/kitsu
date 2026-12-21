import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import { markRequestFailure } from '@/lib/errors'

import AddAttachmentModal from '@/components/modals/AddAttachmentModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import SharedCommentsPanel from '@/components/players/sides/SharedCommentsPanel.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import TaskComment from '@/components/widgets/Comment.vue'

import { resetFullScreen, setFullScreenElement } from '../fixtures/full-screen'
import { recordUnhandledRejections } from '../fixtures/unhandled-rejections'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en: {} },
  missingWarn: false,
  fallbackWarn: false
})

// The people the panel registers, as the people store receives them.
const loadedPeople = []

const actions = {
  deleteSharedPlaylistComment: vi.fn(),
  editSharedPlaylistComment: vi.fn(),
  loadSharedPlaylistComments: vi.fn(),
  loadSharedPlaylistContext: vi.fn(),
  postSharedPlaylistComment: vi.fn(),
  postSharedPlaylistCommentAttachments: vi.fn()
}

const store = createStore({
  actions,
  getters: {
    currentProduction: () => null,
    personMap: () => new Map(),
    taskStatusMap: () => new Map()
  },
  mutations: {
    LOAD_PEOPLE_END: (state, { people }) => {
      loadedPeople.push(...people)
    }
  }
})

const mountPanel = () =>
  shallowMount(SharedCommentsPanel, {
    props: { token: 'token', currentTaskId: 'task-1' },
    global: { directives: { autosize: {} }, plugins: [store, i18n] }
  })

const sharedAvatarPath = personId =>
  `/api/shared/playlists/token/pictures/thumbnails/persons/${personId}.png`

// The panel listens to the tab: one left mounted would reload in the next
// tests.
enableAutoUnmount(afterEach)

describe('players/SharedCommentsPanel', () => {
  beforeEach(() => {
    loadedPeople.length = 0
    actions.loadSharedPlaylistContext.mockResolvedValue({
      task_statuses: []
    })
    actions.loadSharedPlaylistComments.mockResolvedValue([
      {
        id: 'comment-1',
        object_id: 'task-1',
        person_id: 'person-1',
        text: 'Nice timing',
        created_at: '2026-10-01T10:00:00'
      }
    ])
  })

  // The browser shows the player in full screen alone: the attachment, edit
  // and delete modals of the guest go into it, and back to <body> after.
  describe('in full screen', () => {
    let player = null

    afterEach(() => {
      resetFullScreen()
      player.remove()
    })

    it('opens its modals in the player', async () => {
      player = document.body.appendChild(document.createElement('div'))
      shallowMount(SharedCommentsPanel, {
        props: { token: 'token', currentTaskId: 'task-1' },
        attachTo: player.appendChild(document.createElement('div')),
        global: {
          directives: { autosize: {} },
          plugins: [store, i18n],
          stubs: { teleport: false }
        }
      })
      await flushPromises()
      const modals = () => document.querySelector('.shared-modals')
      expect(modals().parentElement).toBe(document.body)

      setFullScreenElement(player)
      await flushPromises()
      expect(modals().parentElement).toBe(player)

      setFullScreenElement(null)
      await flushPromises()
      expect(modals().parentElement).toBe(document.body)
    })
  })

  // External clients reviewing a shared playlist have no use for it.
  it('lists the comments without the acknowledgment button', async () => {
    const wrapper = shallowMount(SharedCommentsPanel, {
      props: { token: 'token', currentTaskId: 'task-1' },
      global: { directives: { autosize: {} }, plugins: [store, i18n] }
    })
    await flushPromises()

    const comments = wrapper.findAllComponents(TaskComment)
    expect(comments).toHaveLength(1)
    expect(comments[0].props('isAcknowledgeable')).toBe(false)
  })

  // The avatar route needs a login: the page shows the pictures through the
  // link, for the comment authors and the repliers alike.
  it('shows the avatars and the repliers through the link', async () => {
    actions.loadSharedPlaylistComments.mockResolvedValue([
      {
        id: 'comment-1',
        object_id: 'task-1',
        person_id: 'person-1',
        person: { id: 'person-1', full_name: 'Sam Super', has_avatar: true },
        text: 'Nice timing',
        created_at: '2026-10-01T10:00:00',
        replies: [
          {
            id: 'reply-1',
            person_id: 'person-2',
            person: { id: 'person-2', full_name: 'Max Prod', has_avatar: true }
          },
          {
            id: 'reply-2',
            person_id: 'guest-1',
            person: { id: 'guest-1', full_name: 'Guest', has_avatar: false }
          }
        ]
      }
    ])
    const wrapper = mountPanel()
    await flushPromises()

    const comment = wrapper.findComponent(TaskComment).props('comment')
    expect(comment.person.avatarPath).toBe(sharedAvatarPath('person-1'))
    expect(comment.replies[0].person).toMatchObject({
      full_name: 'Max Prod',
      has_avatar: true,
      avatarPath: sharedAvatarPath('person-2')
    })
    expect(comment.replies[1].person.has_avatar).toBe(false)
    expect(comment.replies[1].person.avatarPath).toBeUndefined()
    // The store keeps initials: its avatar route would answer 401 here.
    expect(
      loadedPeople.map(({ id, has_avatar }) => [id, has_avatar])
    ).toEqual([
      ['person-1', false],
      ['person-2', false],
      ['guest-1', false]
    ])
  })

  const staffComment = {
    id: 'comment-1',
    object_id: 'task-1',
    person_id: 'person-1',
    text: 'Nice timing',
    created_at: '2026-10-01T10:00:00'
  }
  const ownComment = {
    id: 'comment-2',
    object_id: 'task-1',
    person_id: 'guest-1',
    text: 'Retake please',
    created_at: '2026-11-19T18:10:29'
  }

  const shownCommentIds = wrapper =>
    wrapper
      .findAllComponents(TaskComment)
      .map(item => item.props('comment').id)

  // As the API client marks the failures it reports.
  const httpError = status => {
    const error = Object.assign(new Error(`HTTP ${status}`), { status })
    markRequestFailure(error)
    return error
  }

  const globalOptions = {
    directives: { autosize: {} },
    plugins: [store, i18n],
    stubs: { teleport: true }
  }

  const mountGuestPanel = async (config = {}) => {
    const wrapper = shallowMount(SharedCommentsPanel, {
      props: {
        token: 'token',
        currentTaskId: 'task-1',
        guestId: 'guest-1',
        canComment: true
      },
      global: { ...globalOptions, config }
    })
    await flushPromises()
    return wrapper
  }

  const findComment = (wrapper, commentId) =>
    wrapper
      .findAllComponents(TaskComment)
      .find(item => item.props('comment').id === commentId)

  const deleteFromMenu = async (wrapper, commentId) => {
    const comment = findComment(wrapper, commentId)
    comment.vm.$emit('delete-comment', comment.props('comment'))
    await flushPromises()
    wrapper.findComponent(DeleteModal).vm.$emit('confirm')
    await flushPromises()
  }

  // A new one for each list: the checklist widget checks the boxes in place.
  const uncheckedComment = () => ({
    ...ownComment,
    checklist: [{ text: 'Arm', checked: false }]
  })
  const checkedComment = () => ({
    ...ownComment,
    checklist: [{ text: 'Arm', checked: true }]
  })

  // As Comment.vue and Checklist.vue do: the box is checked in place, on the
  // items the comment received.
  const checkBox = (wrapper, index = 0) => {
    const comment = findComment(wrapper, 'comment-2')
    const checklist = [...comment.props('comment').checklist]
    checklist[index].checked = true
    comment.vm.$emit('checklist-updated', { id: 'comment-2', checklist })
  }

  const isBoxChecked = wrapper =>
    findComment(wrapper, 'comment-2').props('comment').checklist[0].checked

  // Zou refuses a status outside the ones of the task type, except the
  // current one of the task.
  it('offers the statuses of the task type of the task', async () => {
    actions.loadSharedPlaylistContext.mockResolvedValue({
      task_statuses: ['status-1', 'status-2', 'status-3'].map(id => ({
        id,
        is_client_allowed: true
      })),
      task_types: [{ id: 'task-type-1', task_status_ids: ['status-2'] }]
    })
    actions.loadSharedPlaylistComments.mockResolvedValue([
      {
        id: 'comment-1',
        object_id: 'task-1',
        person_id: 'person-1',
        task_status_id: 'status-3',
        text: 'Nice timing',
        created_at: '2026-10-01T10:00:00'
      }
    ])
    const wrapper = await mountGuestPanel()
    await wrapper.setProps({
      entity: { preview_file_task_type: { id: 'task-type-1' } }
    })
    const combobox = wrapper.findComponent(ComboboxStatus)
    expect(combobox.props('taskStatusList').map(({ id }) => id)).toEqual([
      'status-2',
      'status-3'
    ])
    expect(combobox.props('modelValue')).toBe('status-2')
  })

  it('moves the notes of the checklist of the guest', async () => {
    actions.loadSharedPlaylistContext.mockResolvedValue({
      task_statuses: [{ id: 'status-1', is_client_allowed: true }]
    })
    const wrapper = await mountGuestPanel()
    const addButton = wrapper
      .findAll('button.tool-button')
      .find(
        button =>
          button.attributes('title') === i18n.global.t('comments.add_checklist')
      )
    await addButton.trigger('click')
    await addButton.trigger('click')
    const list = wrapper.findComponent(Checklist)
    const [first, second] = list.props('checklist')
    expect(list.props('sortable')).toBe(true)

    await list.vm.$emit('move-item', { from: 0, to: 1 })

    expect(list.props('checklist')[0]).toBe(second)
    expect(list.props('checklist')[1]).toBe(first)
  })

  // A frame points at a movie: a picture has none.
  it('offers the frame of a movie only', async () => {
    actions.loadSharedPlaylistContext.mockResolvedValue({
      task_statuses: [{ id: 'status-1', is_client_allowed: true }]
    })
    const wrapper = await mountGuestPanel()
    const toolButton = title =>
      wrapper
        .findAll('button.tool-button')
        .find(button => button.attributes('title') === i18n.global.t(title))
    const frameButton = () => toolButton('comments.add_frame_to_comment')
    await toolButton('comments.add_checklist').trigger('click')
    await wrapper.setProps({ currentFrame: 12, isMovie: true })
    expect(frameButton()).toBeDefined()
    expect(wrapper.findComponent(Checklist).props('isMoviePreview')).toBe(true)
    expect(wrapper.findComponent(EditCommentModal).props('isMovie')).toBe(true)

    await wrapper.setProps({ isMovie: false })
    expect(frameButton()).toBeUndefined()
    expect(wrapper.findComponent(Checklist).props('isMoviePreview')).toBe(false)
    expect(wrapper.findComponent(EditCommentModal).props('isMovie')).toBe(false)
  })

  // Zou answers 404 for a comment deleted since the comments were last
  // loaded, by the studio or by the guest in another tab, and for a link
  // revoked or expired meanwhile: only a new load tells them apart.
  describe('comment deletion', () => {
    const deleteOwnComment = async (config = {}) => {
      const wrapper = await mountGuestPanel(config)
      await deleteFromMenu(wrapper, ownComment.id)
      return wrapper
    }

    beforeEach(() => {
      Object.values(actions).forEach(action => action.mockReset())
      actions.loadSharedPlaylistContext.mockResolvedValue({ task_statuses: [] })
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment
      ])
    })

    it('removes the comment once deleted', async () => {
      actions.deleteSharedPlaylistComment.mockResolvedValue()
      const wrapper = await deleteOwnComment()

      expect(actions.deleteSharedPlaylistComment).toHaveBeenCalledWith(
        expect.anything(),
        { shareToken: 'token', commentId: 'comment-2', guestId: 'guest-1' }
      )
      expect(wrapper.findComponent(DeleteModal).props('active')).toBe(false)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('removes a comment deleted in the meantime', async () => {
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment])
        .mockResolvedValueOnce([staffComment])
      const wrapper = await deleteOwnComment()

      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(false)
      expect(modal.props('isError')).toBe(false)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('keeps a comment the reload still lists', async () => {
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))
      const wrapper = await deleteOwnComment()

      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)
      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(true)
      expect(modal.props('isError')).toBe(true)
      expect(shownCommentIds(wrapper)).toEqual(['comment-2', 'comment-1'])
    })

    it('keeps the comment when the link is gone', async () => {
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment])
        .mockRejectedValueOnce(httpError(404))
      const wrapper = await deleteOwnComment()

      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(true)
      expect(modal.props('isError')).toBe(true)
      expect(shownCommentIds(wrapper)).toEqual(['comment-2', 'comment-1'])
    })

    it('lets a bug of the reload through and shows the error', async () => {
      const bug = new TypeError('people is undefined')
      const errorHandler = vi.fn()
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment])
        .mockRejectedValueOnce(bug)
      const wrapper = await deleteOwnComment({ errorHandler })

      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('isError')).toBe(true)
      expect(modal.props('isLoading')).toBe(false)
    })

    it('shows the error and lets a bug of the deletion through', async () => {
      const bug = new TypeError('shareToken is undefined')
      const errorHandler = vi.fn()
      actions.deleteSharedPlaylistComment.mockRejectedValue(bug)
      const wrapper = await deleteOwnComment({ errorHandler })

      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('isError')).toBe(true)
      expect(modal.props('isLoading')).toBe(false)
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)
    })

    it('keeps the comment when Zou refuses the deletion', async () => {
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(403))
      const wrapper = await deleteOwnComment()

      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)
      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(true)
      expect(modal.props('isError')).toBe(true)
      expect(shownCommentIds(wrapper)).toEqual(['comment-2', 'comment-1'])
    })

    // DeleteModal takes the Enter key even while it shows the spinner.
    it('sends the deletion once when the guest confirms twice', async () => {
      let answerDeletion = null
      actions.deleteSharedPlaylistComment.mockImplementationOnce(
        () => new Promise(resolve => (answerDeletion = resolve))
      )
      const wrapper = await deleteOwnComment()
      wrapper.findComponent(DeleteModal).vm.$emit('confirm')
      await flushPromises()
      answerDeletion()
      await flushPromises()

      expect(actions.deleteSharedPlaylistComment).toHaveBeenCalledTimes(1)
      expect(wrapper.findComponent(DeleteModal).props('active')).toBe(false)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    // The guest closes the modal before Zou answers, then opens the deletion
    // of another comment: the modal shows that one now.
    describe('when another deletion opens meanwhile', () => {
      const laterComment = {
        ...ownComment,
        id: 'comment-3',
        text: 'And the leg',
        created_at: '2026-11-19T18:12:00'
      }

      // The deletion confirmed first answers when the test says so.
      const holdDeletion = () => {
        const deletion = {}
        actions.deleteSharedPlaylistComment.mockImplementationOnce(
          () =>
            new Promise((resolve, reject) => {
              deletion.answer = resolve
              deletion.fail = reject
            })
        )
        return deletion
      }

      // Read anew after each step: with the teleport stubbed, each render of
      // the panel makes a new modal.
      const modalProps = wrapper => wrapper.findComponent(DeleteModal).props()

      const openDeletion = async (wrapper, commentId) => {
        wrapper.findComponent(DeleteModal).vm.$emit('cancel')
        const comment = findComment(wrapper, commentId)
        comment.vm.$emit('delete-comment', comment.props('comment'))
        await flushPromises()
      }

      const openLaterDeletion = wrapper => openDeletion(wrapper, laterComment.id)

      beforeEach(() => {
        actions.loadSharedPlaylistComments.mockResolvedValue([
          staffComment,
          ownComment,
          laterComment
        ])
      })

      it('removes the comment the guest confirmed', async () => {
        const deletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        deletion.answer()
        await flushPromises()

        expect(shownCommentIds(wrapper)).toEqual(['comment-3', 'comment-1'])
      })

      it('leaves the modal open and idle', async () => {
        const deletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        expect(modalProps(wrapper).isLoading).toBe(false)

        deletion.answer()
        await flushPromises()
        expect(modalProps(wrapper)).toMatchObject({
          active: true,
          isLoading: false
        })
      })

      it('leaves the modal open when Zou finds the comment gone', async () => {
        actions.loadSharedPlaylistComments
          .mockResolvedValueOnce([staffComment, ownComment, laterComment])
          .mockResolvedValueOnce([staffComment, laterComment])
        const deletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        deletion.fail(httpError(404))
        await flushPromises()

        expect(modalProps(wrapper)).toMatchObject({
          active: true,
          isError: false
        })
        expect(shownCommentIds(wrapper)).toEqual(['comment-3', 'comment-1'])
      })

      it('shows no error of the deletion confirmed first', async () => {
        const deletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        deletion.fail(httpError(500))
        await flushPromises()

        expect(modalProps(wrapper)).toMatchObject({
          active: true,
          isError: false,
          isLoading: false
        })
        expect(shownCommentIds(wrapper)).toEqual([
          'comment-3',
          'comment-2',
          'comment-1'
        ])
      })

      it('shows the spinner until Zou answers the deletion confirmed in it', async () => {
        const deletion = holdDeletion()
        const laterDeletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        wrapper.findComponent(DeleteModal).vm.$emit('confirm')
        await flushPromises()
        deletion.answer()
        await flushPromises()
        expect(modalProps(wrapper)).toMatchObject({
          active: true,
          isLoading: true
        })

        laterDeletion.answer()
        await flushPromises()
        expect(modalProps(wrapper).active).toBe(false)
        expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
      })

      it('shows the spinner again when the guest reopens the comment being deleted', async () => {
        const deletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        await openDeletion(wrapper, ownComment.id)
        expect(modalProps(wrapper).isLoading).toBe(true)

        deletion.answer()
        await flushPromises()
        expect(modalProps(wrapper).active).toBe(false)
        expect(shownCommentIds(wrapper)).toEqual(['comment-3', 'comment-1'])
      })

      it('lets the guest retry a deletion that failed meanwhile', async () => {
        const deletion = holdDeletion()
        const wrapper = await deleteOwnComment()
        await openLaterDeletion(wrapper)
        deletion.fail(httpError(500))
        await flushPromises()
        await openDeletion(wrapper, ownComment.id)
        expect(modalProps(wrapper).isLoading).toBe(false)

        wrapper.findComponent(DeleteModal).vm.$emit('confirm')
        await flushPromises()
        expect(actions.deleteSharedPlaylistComment).toHaveBeenCalledTimes(2)
        expect(shownCommentIds(wrapper)).toEqual(['comment-3', 'comment-1'])
      })
    })
  })

  // The same 404 as for a deletion, on the save of an edit.
  describe('edit of a comment deleted meanwhile', () => {
    const otherOwnComment = {
      ...ownComment,
      id: 'comment-3',
      created_at: '2026-11-19T18:20:00'
    }

    const saveOwnComment = async config => {
      const wrapper = await mountGuestPanel(config)
      const comment = findComment(wrapper, ownComment.id)
      comment.vm.$emit('edit-comment', comment.props('comment'))
      await flushPromises()
      wrapper
        .findComponent(EditCommentModal)
        .vm.$emit('confirm', { text: 'Retake the arm', checklist: [] })
      await flushPromises()
      return wrapper
    }

    const modalProps = wrapper =>
      wrapper.findComponent(EditCommentModal).props()

    beforeEach(() => {
      Object.values(actions).forEach(action => action.mockReset())
      actions.loadSharedPlaylistContext.mockResolvedValue({ task_statuses: [] })
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment
      ])
    })

    it('keeps the window open and says the comment left', async () => {
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment])
        .mockResolvedValueOnce([staffComment])
      const wrapper = await saveOwnComment()

      expect(modalProps(wrapper)).toMatchObject({
        active: true,
        isDeleted: true,
        isError: false,
        isLoading: false
      })
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('keeps its error when the reload still lists the comment', async () => {
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(404))
      const wrapper = await saveOwnComment()

      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)
      expect(modalProps(wrapper)).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('keeps its error when the link is gone', async () => {
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment])
        .mockRejectedValueOnce(httpError(404))
      const wrapper = await saveOwnComment()

      expect(modalProps(wrapper)).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('lets a bug of the reload through and shows the error', async () => {
      const bug = new TypeError('people is undefined')
      const errorHandler = vi.fn()
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment])
        .mockRejectedValueOnce(bug)
      const wrapper = await saveOwnComment({ errorHandler })

      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      expect(modalProps(wrapper)).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('keeps its error on another refusal, with no reload', async () => {
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(500))
      const wrapper = await saveOwnComment()

      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)
      expect(modalProps(wrapper)).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('lets a bug of the save through and shows the error', async () => {
      const bug = new TypeError('saved is undefined')
      const errorHandler = vi.fn()
      actions.editSharedPlaylistComment.mockRejectedValue(bug)
      const wrapper = await saveOwnComment({ errorHandler })

      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)
      expect(modalProps(wrapper)).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('opens the window of another comment without the message', async () => {
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(404))
      actions.loadSharedPlaylistComments
        .mockResolvedValueOnce([staffComment, ownComment, otherOwnComment])
        .mockResolvedValueOnce([staffComment, otherOwnComment])
      const wrapper = await saveOwnComment()
      wrapper.findComponent(EditCommentModal).vm.$emit('cancel')

      const comment = findComment(wrapper, 'comment-3')
      comment.vm.$emit('edit-comment', comment.props('comment'))
      await flushPromises()

      expect(modalProps(wrapper)).toMatchObject({
        active: true,
        isDeleted: false,
        isError: false
      })
    })

    it('leaves its failure out of the window open when Zou answers', async () => {
      let failSave = null
      actions.editSharedPlaylistComment.mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            failSave = reject
          })
      )
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment,
        otherOwnComment
      ])
      const wrapper = await saveOwnComment()
      wrapper.findComponent(EditCommentModal).vm.$emit('cancel')
      const comment = findComment(wrapper, 'comment-3')
      comment.vm.$emit('edit-comment', comment.props('comment'))
      await flushPromises()

      failSave(httpError(500))
      await flushPromises()

      expect(modalProps(wrapper)).toMatchObject({
        active: true,
        isError: false,
        isLoading: false
      })
    })
  })

  describe('checklist box', () => {
    beforeEach(() => {
      Object.values(actions).forEach(action => action.mockReset())
      actions.loadSharedPlaylistContext.mockResolvedValue({ task_statuses: [] })
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        uncheckedComment()
      ])
    })

    it('unchecks the box when its save fails', async () => {
      actions.editSharedPlaylistComment.mockRejectedValue(httpError(500))
      const wrapper = await mountGuestPanel()

      checkBox(wrapper)
      await flushPromises()
      expect(isBoxChecked(wrapper)).toBe(false)
    })

    it('unchecks the box and lets a bug of its save through', async () => {
      const bug = new TypeError('checklist is undefined')
      const errorHandler = vi.fn()
      actions.editSharedPlaylistComment.mockRejectedValue(bug)
      const wrapper = await mountGuestPanel({ errorHandler })

      checkBox(wrapper)
      await flushPromises()
      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      expect(isBoxChecked(wrapper)).toBe(false)
    })

    // The save of the second click holds both boxes: Zou has them checked.
    it('keeps the boxes a later save holds when an earlier one fails', async () => {
      let failFirstSave = null
      const twoBoxes = checked => ({
        ...ownComment,
        checklist: [
          { text: 'Arm', checked },
          { text: 'Leg', checked }
        ]
      })
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        twoBoxes(false)
      ])
      actions.editSharedPlaylistComment
        .mockImplementationOnce(
          () => new Promise((resolve, reject) => (failFirstSave = reject))
        )
        .mockResolvedValueOnce(twoBoxes(true))
      const wrapper = await mountGuestPanel()

      checkBox(wrapper, 0)
      await flushPromises()
      checkBox(wrapper, 1)
      await flushPromises()
      failFirstSave(httpError(504))
      await flushPromises()
      const { checklist } = findComment(wrapper, 'comment-2').props('comment')
      expect(checklist.map(item => item.checked)).toEqual([true, true])
    })

    // The checklist widget skips them.
    it('shows no box for a null entry of a checklist', async () => {
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        { ...ownComment, checklist: [null, { text: 'Arm', checked: false }] }
      ])
      const wrapper = await mountGuestPanel()

      expect(
        findComment(wrapper, 'comment-2').props('comment').checklist
      ).toEqual([{ text: 'Arm', checked: false }])
    })
  })

  // The page gets no live updates: coming back to the tab reloads the
  // comments.
  describe('return to the tab', () => {
    const newComment = {
      id: 'comment-3',
      object_id: 'task-1',
      person_id: 'guest-1',
      text: 'New note',
      created_at: '2026-11-19T18:20:00'
    }

    const setTabVisibility = state => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state
      })
      document.dispatchEvent(new Event('visibilitychange'))
    }

    // A list fetched less than ten seconds ago is not reloaded.
    const comeBackLater = () => {
      vi.setSystemTime(Date.now() + 10 * 1000)
      setTabVisibility('visible')
    }

    // The next fetch answers when the test says so.
    const holdNextFetch = () => {
      let answer = null
      actions.loadSharedPlaylistComments.mockImplementationOnce(
        () => new Promise(resolve => (answer = resolve))
      )
      return list => answer(list)
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      Object.values(actions).forEach(action => action.mockReset())
      actions.loadSharedPlaylistContext.mockResolvedValue({
        task_statuses: [{ id: 'status-1', is_client_allowed: true }]
      })
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment
      ])
    })

    afterEach(() => {
      delete document.visibilityState
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    it('reloads the comments when the guest comes back', async () => {
      const wrapper = await mountGuestPanel()
      actions.loadSharedPlaylistComments.mockResolvedValue([staffComment])

      vi.setSystemTime(Date.now() + 10 * 1000)
      setTabVisibility('hidden')
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)

      setTabVisibility('visible')
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('spares a list fetched less than ten seconds ago', async () => {
      await mountGuestPanel()

      vi.setSystemTime(Date.now() + 9 * 1000)
      setTabVisibility('visible')
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)

      vi.setSystemTime(Date.now() + 1000)
      setTabVisibility('visible')
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)
    })

    it('counts the ten seconds from the last fetch', async () => {
      await mountGuestPanel()
      comeBackLater()
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)

      vi.setSystemTime(Date.now() + 9 * 1000)
      setTabVisibility('visible')
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)
    })

    it('keeps the list when a reload fails, and tries again later', async () => {
      const failure = httpError(500)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const wrapper = await mountGuestPanel()
      actions.loadSharedPlaylistComments.mockRejectedValueOnce(failure)

      comeBackLater()
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(shownCommentIds(wrapper)).toEqual(['comment-2', 'comment-1'])

      actions.loadSharedPlaylistComments.mockResolvedValue([staffComment])
      comeBackLater()
      await flushPromises()
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('lets a bug of a reload through', async () => {
      const bug = new TypeError('comments is not iterable')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const wrapper = await mountGuestPanel()
      actions.loadSharedPlaylistComments.mockRejectedValueOnce(bug)

      const rejections = await recordUnhandledRejections(async () => {
        comeBackLater()
        await flushPromises()
      })
      expect(rejections).toEqual([bug])
      expect(consoleError).not.toHaveBeenCalled()
      expect(shownCommentIds(wrapper)).toEqual(['comment-2', 'comment-1'])
    })

    // Two returns within one fetch: the older answer must not overwrite the
    // newer list.
    it('runs one fetch at a time and shows the newest list', async () => {
      const wrapper = await mountGuestPanel()
      const answerFirstReload = holdNextFetch()
      actions.loadSharedPlaylistComments.mockResolvedValue([staffComment])

      comeBackLater()
      comeBackLater()
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)

      answerFirstReload([staffComment, ownComment])
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(3)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    // The reload was sent before the post reached Zou: its list lacks the new
    // comment.
    it('keeps a comment posted while a reload was on its way', async () => {
      const wrapper = await mountGuestPanel()
      const answerReload = holdNextFetch()
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment,
        newComment
      ])
      actions.postSharedPlaylistComment.mockResolvedValue(newComment)

      comeBackLater()
      await wrapper.find('textarea').setValue('New note')
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      answerReload([staffComment, ownComment])
      await flushPromises()

      expect(shownCommentIds(wrapper)).toEqual([
        'comment-3',
        'comment-2',
        'comment-1'
      ])
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(3)
    })

    // The reload reached Zou after the post: its list already has the new
    // comment when the post answers.
    it('shows a new comment once when the reload brought it first', async () => {
      let answerPost = null
      const wrapper = await mountGuestPanel()
      actions.postSharedPlaylistComment.mockImplementationOnce(
        () => new Promise(resolve => (answerPost = resolve))
      )
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment,
        newComment
      ])

      await wrapper.find('textarea').setValue('New note')
      await wrapper.find('form').trigger('submit')
      comeBackLater()
      await flushPromises()
      answerPost(newComment)
      await flushPromises()

      expect(shownCommentIds(wrapper)).toEqual([
        'comment-3',
        'comment-2',
        'comment-1'
      ])
    })

    it('keeps a deletion when a reload was on its way', async () => {
      const wrapper = await mountGuestPanel()
      const answerReload = holdNextFetch()
      actions.loadSharedPlaylistComments.mockResolvedValue([staffComment])
      actions.deleteSharedPlaylistComment.mockResolvedValue()

      comeBackLater()
      await deleteFromMenu(wrapper, 'comment-2')
      answerReload([staffComment, ownComment])
      await flushPromises()

      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('keeps an edit when a reload was on its way', async () => {
      const editedComment = { ...ownComment, text: 'Retake the arm' }
      const wrapper = await mountGuestPanel()
      const answerReload = holdNextFetch()
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        editedComment
      ])
      actions.editSharedPlaylistComment.mockResolvedValue(editedComment)

      comeBackLater()
      const comment = findComment(wrapper, 'comment-2')
      comment.vm.$emit('edit-comment', comment.props('comment'))
      await flushPromises()
      wrapper
        .findComponent(EditCommentModal)
        .vm.$emit('confirm', { text: 'Retake the arm', checklist: [] })
      await flushPromises()
      answerReload([staffComment, ownComment])
      await flushPromises()

      expect(findComment(wrapper, 'comment-2').props('comment').text).toBe(
        'Retake the arm'
      )
    })

    // Here the fetch sent after the click lists the box checked. Zou may
    // serve that fetch before it saves the box: the box then shows unchecked
    // until the save answers.
    it('keeps a checked box while a reload was on its way', async () => {
      let answerSave = null
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        uncheckedComment()
      ])
      const wrapper = await mountGuestPanel()
      const answerReload = holdNextFetch()
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        checkedComment()
      ])
      actions.editSharedPlaylistComment.mockImplementationOnce(
        () => new Promise(resolve => (answerSave = resolve))
      )

      comeBackLater()
      checkBox(wrapper)
      await flushPromises()
      answerReload([staffComment, uncheckedComment()])
      await flushPromises()
      expect(isBoxChecked(wrapper)).toBe(true)

      answerSave(checkedComment())
      await flushPromises()
      expect(isBoxChecked(wrapper)).toBe(true)
    })

    // Zou saved the checked box, but its answer got lost on the way back.
    it('keeps a box the reload shows checked when its save fails', async () => {
      let failSave = null
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        uncheckedComment()
      ])
      const wrapper = await mountGuestPanel()
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        checkedComment()
      ])
      actions.editSharedPlaylistComment.mockImplementationOnce(
        () => new Promise((resolve, reject) => (failSave = reject))
      )

      checkBox(wrapper)
      await flushPromises()
      comeBackLater()
      await flushPromises()
      failSave(httpError(504))
      await flushPromises()
      expect(isBoxChecked(wrapper)).toBe(true)
    })

    // The studio removed the comment after the reload was sent: the reload
    // still lists it when the guest deletes it.
    it('closes the deletion of a removed comment despite an older reload', async () => {
      const wrapper = await mountGuestPanel()
      const answerReload = holdNextFetch()
      actions.loadSharedPlaylistComments.mockResolvedValue([staffComment])
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))

      comeBackLater()
      await deleteFromMenu(wrapper, 'comment-2')
      answerReload([staffComment, ownComment])
      await flushPromises()

      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(false)
      expect(modal.props('isError')).toBe(false)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    // The deletion waits for the reload on its way, sent before it: when that
    // reload fails, only a new fetch tells whether the comment is gone.
    it('closes the deletion of a removed comment when the older reload fails', async () => {
      let failReload = null
      const wrapper = await mountGuestPanel()
      actions.loadSharedPlaylistComments.mockImplementationOnce(
        () => new Promise((resolve, reject) => (failReload = reject))
      )
      actions.loadSharedPlaylistComments.mockResolvedValue([staffComment])
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))

      comeBackLater()
      await deleteFromMenu(wrapper, 'comment-2')
      failReload(httpError(504))
      await flushPromises()

      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(3)
      const modal = wrapper.findComponent(DeleteModal)
      expect(modal.props('active')).toBe(false)
      expect(modal.props('isError')).toBe(false)
      expect(shownCommentIds(wrapper)).toEqual(['comment-1'])
    })

    it('lets a bug of the older reload through without fetching again', async () => {
      let failReload = null
      const bug = new TypeError('comments is not iterable')
      const errorHandler = vi.fn()
      const wrapper = await mountGuestPanel({ errorHandler })
      actions.loadSharedPlaylistComments.mockImplementationOnce(
        () => new Promise((resolve, reject) => (failReload = reject))
      )
      actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(404))

      const rejections = await recordUnhandledRejections(async () => {
        comeBackLater()
        await deleteFromMenu(wrapper, 'comment-2')
        failReload(bug)
        await flushPromises()
      })
      expect(rejections).toEqual([bug])
      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(2)
      expect(wrapper.findComponent(DeleteModal).props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
    })

    // The player closes the panel with a v-if.
    it('stops reloading once the panel is closed', async () => {
      const isOpen = ref(true)
      const Player = defineComponent({
        setup: () => () =>
          isOpen.value
            ? h(SharedCommentsPanel, { token: 'token', currentTaskId: 'task-1' })
            : null
      })
      shallowMount(Player, {
        global: {
          ...globalOptions,
          stubs: { ...globalOptions.stubs, SharedCommentsPanel: false }
        }
      })
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)
      isOpen.value = false
      await flushPromises()

      comeBackLater()
      await flushPromises()
      expect(actions.loadSharedPlaylistComments).toHaveBeenCalledTimes(1)
    })
  })

  describe('post of a comment', () => {
    const newComment = {
      id: 'comment-3',
      object_id: 'task-1',
      person_id: 'guest-1',
      text: 'New note',
      created_at: '2026-11-19T18:20:00'
    }

    // As Zou answers a WrongParameterException: error is true, the message
    // names the refusal.
    const refusal = message =>
      Object.assign(httpError(400), { body: { error: true, message } })

    beforeEach(() => {
      Object.values(actions).forEach(action => action.mockReset())
      actions.loadSharedPlaylistContext.mockResolvedValue({
        task_statuses: [{ id: 'status-1', is_client_allowed: true }]
      })
      actions.loadSharedPlaylistComments.mockResolvedValue([
        staffComment,
        ownComment
      ])
      actions.postSharedPlaylistComment.mockResolvedValue(newComment)
    })

    const post = async (wrapper, fileNames = []) => {
      const forms = fileNames.map(name => {
        const form = new FormData()
        form.append('file', new File(['x'], name))
        return form
      })
      if (forms.length) {
        wrapper.findComponent(AddAttachmentModal).vm.$emit('confirm', forms)
      }
      await wrapper.find('textarea').setValue('New note')
      await wrapper.find('form').trigger('submit')
      await flushPromises()
    }

    const postError = wrapper => wrapper.find('.post-error')

    it('says why Zou refused the comment', async () => {
      actions.postSharedPlaylistComment.mockRejectedValue(
        Object.assign(httpError(400), {
          body: { error: 'Task status not allowed for guests' }
        })
      )
      const wrapper = await mountGuestPanel()
      await post(wrapper)

      expect(postError(wrapper).text()).toBe(
        'Task status not allowed for guests'
      )
      expect(wrapper.find('textarea').element.value).toBe('New note')
    })

    // Zou answers a text too long with a generic English "Validation error.".
    it('keeps its own message when Zou refuses the text', async () => {
      actions.postSharedPlaylistComment.mockRejectedValue(
        refusal('Validation error.')
      )
      const wrapper = await mountGuestPanel()
      await post(wrapper)

      expect(postError(wrapper).text()).toBe('share.post_comment_error')
    })

    // In production Zou answers a server failure with an English "Internal
    // server error.": the panel says it in the language of the guest.
    it('keeps its own message when Zou fails', async () => {
      actions.postSharedPlaylistComment.mockRejectedValue(
        Object.assign(httpError(500), {
          body: { error: true, message: 'Internal server error.' }
        })
      )
      const wrapper = await mountGuestPanel()
      await post(wrapper)

      expect(postError(wrapper).text()).toBe('share.post_comment_error')
    })

    it('says why Zou refused the guest', async () => {
      actions.postSharedPlaylistComment.mockRejectedValue(
        Object.assign(httpError(403), {
          body: { error: 'Comments are disabled for this link' }
        })
      )
      const wrapper = await mountGuestPanel()
      await post(wrapper)

      expect(postError(wrapper).text()).toBe(
        'Comments are disabled for this link'
      )
    })

    // Zou answers a link gone meanwhile with the generic English text of a
    // 404.
    it('keeps its own message when the link is gone', async () => {
      actions.postSharedPlaylistComment.mockRejectedValue(
        Object.assign(httpError(404), {
          body: {
            error: true,
            message: '404 Not Found: The requested URL was not found.'
          }
        })
      )
      const wrapper = await mountGuestPanel()
      await post(wrapper)

      expect(postError(wrapper).text()).toBe('share.post_comment_error')
    })

    it('shows the comment with the attachments Zou took', async () => {
      const attachment = { id: 'attachment-1', name: 'layout.7z' }
      actions.postSharedPlaylistCommentAttachments.mockResolvedValue({
        ...newComment,
        attachment_files: [attachment]
      })
      const wrapper = await mountGuestPanel()
      await post(wrapper, ['layout.7z'])

      expect(
        findComment(wrapper, 'comment-3').props('comment').attachment_files
      ).toEqual([attachment])
      expect(postError(wrapper).exists()).toBe(false)
    })

    it('shows the error and lets a bug of the post through', async () => {
      const bug = new TypeError('data is undefined')
      const errorHandler = vi.fn()
      actions.postSharedPlaylistComment.mockRejectedValue(bug)
      const wrapper = await mountGuestPanel({ errorHandler })
      await post(wrapper)

      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      expect(postError(wrapper).text()).toBe('share.post_comment_error')
      expect(wrapper.find('textarea').attributes('disabled')).toBeUndefined()
    })

    describe('with attachments Zou refuses', () => {
      beforeEach(() => {
        actions.postSharedPlaylistCommentAttachments.mockRejectedValue(
          refusal('A comment can have 10 attachments at most.')
        )
      })

      it('says why, and that the comment is out without them', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])

        expect(postError(wrapper).text()).toBe(
          'share.attachments_error A comment can have 10 attachments at most.'
        )
        expect(shownCommentIds(wrapper)).toEqual([
          'comment-3',
          'comment-2',
          'comment-1'
        ])
      })

      it('empties the form, since the comment is out', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])

        expect(wrapper.find('textarea').element.value).toBe('')
        expect(wrapper.find('.draft-attachments').exists()).toBe(false)
      })

      const editNewComment = async (wrapper, newAttachmentFiles) => {
        const comment = findComment(wrapper, 'comment-3')
        comment.vm.$emit('edit-comment', comment.props('comment'))
        await flushPromises()
        wrapper.findComponent(EditCommentModal).vm.$emit('confirm', {
          text: 'New note',
          checklist: [],
          newAttachmentFiles
        })
        await flushPromises()
      }

      it('forgets the error once an edit adds the attachments', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])
        expect(postError(wrapper).exists()).toBe(true)
        actions.postSharedPlaylistCommentAttachments.mockResolvedValue({
          ...newComment,
          attachment_files: [{ id: 'attachment-1', name: 'layout.7z' }]
        })
        actions.editSharedPlaylistComment.mockResolvedValue(newComment)

        const form = new FormData()
        form.append('file', new File(['x'], 'layout.7z'))
        await editNewComment(wrapper, [form])

        expect(postError(wrapper).exists()).toBe(false)
      })

      it('keeps the error of a later post when an edit adds them', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])
        actions.postSharedPlaylistComment.mockRejectedValue(
          Object.assign(httpError(403), {
            body: { error: 'Comments are disabled for this link' }
          })
        )
        await post(wrapper)
        actions.postSharedPlaylistCommentAttachments.mockResolvedValue(newComment)
        actions.editSharedPlaylistComment.mockResolvedValue(newComment)

        const form = new FormData()
        form.append('file', new File(['x'], 'layout.7z'))
        await editNewComment(wrapper, [form])

        expect(postError(wrapper).text()).toBe(
          'Comments are disabled for this link'
        )
      })

      it('forgets the error once an edit adds them, text failed or not', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])
        actions.postSharedPlaylistCommentAttachments.mockResolvedValue(newComment)
        actions.editSharedPlaylistComment.mockRejectedValue(httpError(500))

        const form = new FormData()
        form.append('file', new File(['x'], 'layout.7z'))
        await editNewComment(wrapper, [form])

        expect(postError(wrapper).exists()).toBe(false)
        expect(
          wrapper.findComponent(EditCommentModal).props('isError')
        ).toBe(true)
      })

      it('forgets the error once the guest deletes the comment', async () => {
        actions.deleteSharedPlaylistComment.mockResolvedValue()
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])

        await deleteFromMenu(wrapper, 'comment-2')
        expect(postError(wrapper).exists()).toBe(true)
        await deleteFromMenu(wrapper, 'comment-3')
        expect(postError(wrapper).exists()).toBe(false)
      })

      it('forgets the error once an edit finds the comment deleted', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])

        actions.editSharedPlaylistComment.mockRejectedValue(httpError(500))
        await editNewComment(wrapper, [])
        expect(postError(wrapper).exists()).toBe(true)

        actions.editSharedPlaylistComment.mockRejectedValue(httpError(404))
        actions.loadSharedPlaylistComments.mockResolvedValue([
          staffComment,
          ownComment
        ])
        wrapper.findComponent(EditCommentModal).vm.$emit('confirm', {
          text: 'New note',
          checklist: [],
          newAttachmentFiles: []
        })
        await flushPromises()
        expect(postError(wrapper).exists()).toBe(false)
      })

      it('keeps the error when the deletion of the comment fails', async () => {
        actions.deleteSharedPlaylistComment.mockRejectedValue(httpError(403))
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])

        await deleteFromMenu(wrapper, 'comment-3')
        expect(postError(wrapper).exists()).toBe(true)
      })

      it('keeps the error while an edit adds no attachment', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])
        actions.editSharedPlaylistComment.mockResolvedValue(newComment)

        await editNewComment(wrapper, [])

        expect(postError(wrapper).exists()).toBe(true)
      })

      it('forgets the error at the next post', async () => {
        const wrapper = await mountGuestPanel()
        await post(wrapper, ['layout.7z'])
        expect(postError(wrapper).exists()).toBe(true)

        await post(wrapper)
        expect(postError(wrapper).exists()).toBe(false)
      })
    })

    it('says so when the upload of the attachments fails', async () => {
      actions.postSharedPlaylistCommentAttachments.mockRejectedValue(
        Object.assign(httpError(500), {
          body: { error: true, message: 'Internal server error.' }
        })
      )
      const wrapper = await mountGuestPanel()
      await post(wrapper, ['layout.7z'])

      expect(postError(wrapper).text()).toBe('share.attachments_error')
    })

    it('shows the comment and lets a bug of the upload through', async () => {
      const bug = new TypeError('file is undefined')
      const errorHandler = vi.fn()
      actions.postSharedPlaylistCommentAttachments.mockRejectedValue(bug)
      const wrapper = await mountGuestPanel({ errorHandler })
      await post(wrapper, ['layout.7z'])

      expect(errorHandler).toHaveBeenCalledWith(
        bug,
        expect.anything(),
        expect.anything()
      )
      expect(postError(wrapper).text()).toBe('share.attachments_error')
      expect(shownCommentIds(wrapper)).toEqual([
        'comment-3',
        'comment-2',
        'comment-1'
      ])
      expect(wrapper.find('textarea').attributes('disabled')).toBeUndefined()
    })
  })
})
