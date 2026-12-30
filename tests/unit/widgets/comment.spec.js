import { CopyIcon } from '@lucide/vue'
import { createRouter, createWebHistory } from 'vue-router'
import { createStore } from 'vuex'

// The component imports bare `moment` without the timezone plugin loaded in
// this test, so `.tz()` is missing. Shim it to a no-op chainable for the date
// rendering used by the component.
vi.mock('moment', async () => {
  const actual = await vi.importActual('moment')
  const moment = actual.default || actual
  const wrap = value => {
    value.tz = () => value
    return value
  }
  const wrapped = (...args) => wrap(moment(...args))
  Object.assign(wrapped, moment)
  return { default: wrapped, ...wrapped }
})

import { useChecklistOrder } from '@/composables/checklistOrder'

import Comment from '@/components/widgets/Comment.vue'
import LightEntityThumbnail from '@/components/widgets/LightEntityThumbnail.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import ProgressBar from '@/components/widgets/ProgressBar.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'
import { applyStyles } from '../fixtures/styles'

const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/tasks/:id', name: 'task', component: { template: '' } }]
})

const makeComment = (overrides = {}) => ({
  id: 'comment-1',
  text: 'A comment',
  mentions: [],
  department_mentions: [],
  pinned: false,
  for_client: false,
  links: [],
  previews: [],
  replies: [],
  checklist: [],
  acknowledgements: [],
  person_id: 'person-1',
  object_id: 'task-1',
  created_at: '2026-06-06T10:00:00',
  task_status: { id: 'task-status-1', color: '#ECECEC' },
  person: { id: 'person-1', role: 'user' },
  attachment_files: [],
  ...overrides
})

const task = {
  id: 'task-1',
  task_type_id: 'task-type-1',
  project_id: 'production-1'
}

// user is null for the anonymous guests of a shared playlist, so the guard has
// to survive that too.
const makeStore = ({
  actions = {},
  getters = {},
  mutations = {},
  isAdmin = false,
  isClient = false,
  persons = [],
  teamRoles = {},
  user = { id: 'person-1' }
} = {}) =>
  createStore({
    actions,
    mutations,
    getters: {
      canValidatePreviewFiles: () => () => false,
      commentUploadProgress: () => ({}),
      dateFormat: () => 'dd/MM/yyyy',
      departmentMap: () => new Map(),
      getProductionDepartmentIds: () => () => [],
      isCurrentUserAdmin: () => isAdmin,
      isCurrentUserArtist: () => false,
      isCurrentUserClient: () => false,
      isCurrentUserManager: () => false,
      currentUserRoleForProduction: () => productionId =>
        isClient && productionId === task.project_id ? 'client' : null,
      productionMap: () =>
        new Map([['production-1', { id: 'production-1', revision_padding: 3 }]]),
      personMap: () =>
        new Map([
          ['person-1', { id: 'person-1' }],
          ...persons.map(person => [person.id, person])
        ]),
      taskTypeMap: () =>
        new Map([['task-type-1', { id: 'task-type-1', for_entity: 'Asset' }]]),
      teamRolesForProduction: () => productionId =>
        teamRoles[productionId] || {},
      use12HourClock: () => false,
      user: () => user,
      ...getters
    }
  })

const mountComment = ({
  attachedRevision,
  comment = makeComment(),
  isAcknowledgeable,
  isActionError = false,
  isChange,
  isCheckable,
  isDuplicable,
  isEditable = true,
  isMovie,
  isPinnable,
  isReplyable,
  storeOptions,
  stubs = {},
  attachTo,
  renderStubDefaultSlot = false,
  urlPrefix = ''
} = {}) =>
  shallowMountWithI18n(Comment, {
    attachTo,
    props: {
      attachedRevision,
      comment,
      isAcknowledgeable,
      isActionError,
      isChange,
      isCheckable,
      isDuplicable,
      isEditable,
      isMovie,
      isPinnable,
      isReplyable,
      task,
      taskTypes: [],
      team: [],
      urlPrefix
    },
    global: {
      plugins: [makeStore(storeOptions), router],
      renderStubDefaultSlot,
      stubs: {
        AttachmentAudioPlayer: true,
        AttachmentVideoPlayer: true,
        AddAttachmentModal: true,
        'at-ta': true,
        FoldableContent: false,
        ...stubs
      }
    }
  })

describe('Comment', () => {
  beforeAll(async () => {
    await router.push('/tasks/task-1')
    await router.isReady()
  })

  test('dates a comment of the day by its time alone', () => {
    const getDate = created_at =>
      mountComment({ comment: makeComment({ created_at }) })
        .find('.date')
        .text()
    const now = new Date().toISOString().slice(0, 19)
    expect(getDate(now)).toMatch(/^\d{2}:\d{2}$/)
    expect(getDate('2026-06-06T10:00:00')).toMatch(/06.* \d{2}:\d{2}$/)
  })

  describe('attachments', () => {
    let wrapper

    beforeEach(() => {
      wrapper = mountComment({
        comment: makeComment({
          attachment_files: [
            { id: 'att-audio', extension: 'wav', name: 'voice.wav' },
            { id: 'att-video', extension: 'mp4', name: 'clip.mp4' },
            { id: 'att-file', extension: 'pdf', name: 'doc.pdf' }
          ]
        }),
        isEditable: false
      })
    })

    it('renders an audio player for audio attachments', () => {
      expect(
        wrapper.findComponent({ name: 'AttachmentAudioPlayer' }).exists()
      ).toBe(true)
    })

    it('renders a video player for video attachments', () => {
      expect(
        wrapper.findComponent({ name: 'AttachmentVideoPlayer' }).exists()
      ).toBe(true)
    })

    it('renders a paperclip download link for other files', () => {
      const links = wrapper.findAll('a.attachment-file-link')
      const pdfLink = links.find(link => link.text().includes('doc.pdf'))
      expect(pdfLink).toBeTruthy()
    })

    it('does not render a paperclip download link for audio/video files', () => {
      const linkText = wrapper
        .findAll('a.attachment-file-link')
        .map(link => link.text())
        .join(' ')
      expect(linkText).not.toContain('voice.wav')
      expect(linkText).not.toContain('clip.mp4')
    })
  })

  describe('upload of its files', () => {
    const mountUploading = (progress, comment = makeComment()) =>
      mountComment({
        comment,
        storeOptions: { getters: { commentUploadProgress: () => progress } }
      })

    test.each([0, 42])('shows its progress at %i percent', percent => {
      const wrapper = mountUploading({ 'comment-1': percent })

      const bar = wrapper.findComponent(ProgressBar)
      const label = wrapper.find('.upload-info .upload-label')
      expect(bar.props('progress')).toBe(percent)
      expect(bar.attributes()).toMatchObject({
        role: 'progressbar',
        'aria-labelledby': label.attributes('id'),
        'aria-valuenow': String(percent)
      })
      expect(bar.attributes('aria-label')).toBeUndefined()
      // Read once, as the name of the bar.
      expect(label.attributes('aria-hidden')).toBe('true')
      expect(label.text()).toBe('Upload in progress')
    })

    test('names each bar by the label of its own comment', () => {
      const host = {
        components: { Comment },
        props: ['comments', 'task'],
        template: `<div>
          <Comment v-for="c in comments" :key="c.id" :comment="c" :task="task" />
        </div>`
      }
      const wrapper = shallowMountWithI18n(host, {
        props: {
          comments: [makeComment(), makeComment({ id: 'comment-2' })],
          task
        },
        global: {
          plugins: [
            makeStore({
              getters: {
                commentUploadProgress: () => ({
                  'comment-1': 10,
                  'comment-2': 20
                })
              }
            }),
            router
          ],
          stubs: { Comment: false, AddAttachmentModal: true, 'at-ta': true }
        }
      })

      const labels = wrapper
        .findAll('.upload-label')
        .map(label => label.attributes('id'))
      const bars = wrapper
        .findAllComponents(ProgressBar)
        .map(bar => bar.attributes('aria-labelledby'))
      expect(bars).toEqual(labels)
      expect(new Set(labels).size).toBe(2)
    })

    // Zou answers the comment before its first file entry: a comment with no
    // text has nothing else to show meanwhile.
    test('shows the progress of a comment with nothing else yet', () => {
      const wrapper = mountUploading(
        { 'comment-1': 0 },
        makeComment({ text: '', previews: [] })
      )

      expect(wrapper.find('.empty-comment').exists()).toBe(false)
      expect(wrapper.findComponent(ProgressBar).props('progress')).toBe(0)
    })

    test.each([
      ['no comment', {}],
      ['another comment', { 'comment-2': 42 }]
    ])('shows nothing while the files are those of %s', (_, progress) => {
      const wrapper = mountUploading(progress)

      expect(wrapper.find('.comment').exists()).toBe(true)
      expect(wrapper.findComponent(ProgressBar).exists()).toBe(false)
      expect(wrapper.find('.upload-info').exists()).toBe(false)
    })
  })

  describe('action error', () => {
    test('stays hidden while the last action succeeded', () => {
      const wrapper = mountComment()
      expect(wrapper.find('.like-button').exists()).toBe(true)
      expect(wrapper.find('.action-error').exists()).toBe(false)
    })

    // Same look as the errors of the comment form: italic, right aligned.
    test('tells that the last action was not saved', () => {
      const wrapper = mountComment({ isActionError: true })
      const error = wrapper.find('.action-error')
      expect(error.classes()).toContain('has-text-right')
      expect(error.find('em').text()).toBe('Could not save. Please try again.')
    })
  })

  describe('unpublished comment', () => {
    const mountAs = (role, is_draft) =>
      mountComment({
        comment: makeComment({ is_draft }),
        storeOptions: {
          getters: { currentUserRoleForProduction: () => () => role }
        },
        stubs: { CommentMenu: false }
      })

    const openMenu = async wrapper => {
      await wrapper.find('.menu-icon-button').trigger('click')
      return wrapper
        .findAll('button')
        .find(entry => entry.text() === 'Publish')
    }

    test('is marked, and a manager publishes it from the menu', async () => {
      const wrapper = mountAs('manager', true)
      expect(wrapper.find('.unpublished-tag').text()).toBe('Unpublished')

      await (await openMenu(wrapper)).trigger('click')

      expect(wrapper.emitted('toggle-draft')).toEqual([
        [wrapper.props('comment')]
      ])
    })

    test('is marked on a status change without a text too', () => {
      const wrapper = mountComment({
        comment: makeComment({ is_draft: true, text: '' })
      })
      expect(wrapper.find('.empty-comment .unpublished-tag').text()).toBe(
        'Unpublished'
      )
    })

    test('cannot be published by a supervisor', async () => {
      expect(await openMenu(mountAs('supervisor', true))).toBeUndefined()
    })

    test('has no mark nor menu entry once published', async () => {
      const wrapper = mountAs('manager', false)
      expect(wrapper.find('.unpublished-tag').exists()).toBe(false)
      expect(await openMenu(wrapper)).toBeUndefined()
    })
  })

  describe('menu', () => {
    const wrappers = []

    const mountAttached = id => {
      const wrapper = mountComment({
        comment: makeComment({ id }),
        attachTo: document.body
      })
      wrappers.push(wrapper)
      return wrapper
    }

    afterEach(() => {
      wrappers.forEach(wrapper => wrapper.unmount())
      wrappers.length = 0
    })

    test('closes when clicking outside', async () => {
      const wrapper = mountAttached('comment-1')
      await wrapper.find('.menu-icon-button').trigger('click')
      expect(wrapper.find('comment-menu-stub').exists()).toBe(true)

      document.body.click()
      await wrapper.vm.$nextTick()

      expect(wrapper.find('comment-menu-stub').exists()).toBe(false)
    })

    test('closes when another comment menu opens', async () => {
      const first = mountAttached('comment-1')
      const second = mountAttached('comment-2')
      await first.find('.menu-icon-button').trigger('click')

      await second.find('.menu-icon-button').trigger('click')

      expect(first.find('comment-menu-stub').exists()).toBe(false)
      expect(second.find('comment-menu-stub').exists()).toBe(true)
    })

    test.each([
      ['pin-clicked', 'pin-comment'],
      ['edit-clicked', 'edit-comment'],
      ['delete-clicked', 'delete-comment'],
      ['move-clicked', 'move-comment'],
      ['toggle-for-client-clicked', 'toggle-for-client'],
      ['toggle-draft-clicked', 'toggle-draft']
    ])('on %s, sends %s with the comment and closes', async (action, event) => {
      const wrapper = mountComment({ isEditable: true })
      await wrapper.find('.menu-icon-button').trigger('click')

      await wrapper.findComponent({ name: 'CommentMenu' }).vm.$emit(action)

      expect(wrapper.emitted(event)).toEqual([[wrapper.props('comment')]])
      expect(wrapper.findComponent({ name: 'CommentMenu' }).exists()).toBe(
        false
      )
    })

    test('sends the actions of a status change without a text too', async () => {
      const wrapper = mountComment({
        comment: makeComment({ text: '' }),
        isEditable: true
      })
      await wrapper.find('.menu-icon-button').trigger('click')

      await wrapper
        .findComponent({ name: 'CommentMenu' })
        .vm.$emit('delete-clicked')

      expect(wrapper.emitted('delete-comment')).toEqual([
        [wrapper.props('comment')]
      ])
    })
  })

  // Zou tells the mentions of a comment once it is saved, and a reply comes
  // after: the text of a card changes while it is shown.
  test('opens the time code of a text that changed since the mount', async () => {
    const wrapper = mountComment()
    await wrapper.setProps({
      comment: makeComment({ text: 'See v3 00:01:02.05 (30)' })
    })
    await wrapper.find('.comment-text').trigger('click')
    expect(wrapper.emitted('time-code-clicked')).toBeUndefined()
    await wrapper.find('.timecode').trigger('click')
    expect(wrapper.emitted('time-code-clicked')).toEqual([
      [{ versionRevision: '3', frame: 29 }]
    ])
  })

  describe('mention of a person', () => {
    let removeStyles

    beforeAll(() => {
      removeStyles = applyStyles()
    })

    afterAll(() => removeStyles())

    const mountMention = () =>
      mountComment({
        attachTo: document.body,
        comment: makeComment({ text: 'Hi @Ann Lee', mentions: ['person-2'] }),
        storeOptions: {
          persons: [
            {
              id: 'person-2',
              full_name: 'Ann Lee',
              has_avatar: true,
              avatarPath: '/ann.png'
            }
          ]
        }
      })

    const styleOf = (wrapper, selector) =>
      getComputedStyle(wrapper.find(selector).element)

    // The pictures of a text are no higher than its letters: the avatar of a
    // mention is one of them, and was flattened.
    test('draws its avatar at its full height', () => {
      const avatar = styleOf(mountMention(), 'img.chip-avatar')

      expect(avatar.height).toBe('18px')
      expect(avatar.maxHeight).toBe('none')
    })

    // Centered on the line, the chip wrote the name up to 2px under the text
    // around it. The avatar has no letters to line up: it stays centered.
    test('writes its name on the baseline of the text around it', () => {
      const wrapper = mountMention()
      const chip = styleOf(wrapper, '.mention-chip')

      expect(chip.verticalAlign).toBe('baseline')
      expect(chip.alignItems).toBe('baseline')
      expect(styleOf(wrapper, '.chip-avatar').alignSelf).toBe('center')
    })
  })

  // The store shows a comment at once, under an id of its own, while Zou
  // saves it: any action on it would send that id to Zou.
  describe('comment Zou has not saved yet', () => {
    const mountPending = (overrides = {}) =>
      mountComment({
        comment: makeComment({
          id: 'pending-1',
          isPending: true,
          checklist: [{ text: 'Fix the hands', checked: false }],
          ...overrides
        }),
        isAcknowledgeable: true,
        isCheckable: true,
        isEditable: true,
        isPinnable: true,
        isReplyable: true
      })

    // Its actions keep their place, for the card not to grow once saved.
    test('hides its menu', async () => {
      const wrapper = mountPending()
      expect(wrapper.find('.menu-wrapper').classes()).toContain('is-waiting')

      await wrapper.setProps({ comment: makeComment() })
      expect(wrapper.find('.menu-wrapper').classes()).not.toContain(
        'is-waiting'
      )
    })

    test('hides its menu when it holds only a status change', () => {
      const wrapper = mountPending({ text: '', checklist: [] })
      expect(wrapper.find('.empty-comment').exists()).toBe(true)
      expect(wrapper.find('.menu-wrapper').classes()).toContain('is-waiting')
    })

    test('can be neither acknowledged nor answered', () => {
      const wrapper = mountPending()
      expect(wrapper.find('.like-button').classes()).toContain('is-waiting')
      expect(wrapper.find('span.reply-button').classes()).toContain(
        'is-waiting'
      )
    })

    test('names the files sent with it, with nothing to open yet', () => {
      const wrapper = mountPending({
        pendingAttachmentNames: ['take_v2.mov', 'notes.pdf']
      })
      const files = wrapper.findAll('.pending-attachment')
      expect(files.map(file => file.text())).toEqual([
        'take_v2.mov',
        'notes.pdf'
      ])
      expect(files.every(file => file.element.tagName === 'SPAN')).toBe(true)
      expect(wrapper.find('a.attachment-file-link').exists()).toBe(false)
    })

    test('gives the whole name of each file on hover', () => {
      const wrapper = mountPending({
        pendingAttachmentNames: ['sq010_sh0040_layout_v012_client_notes.pdf']
      })
      expect(wrapper.find('.pending-attachment').attributes('title')).toBe(
        'sq010_sh0040_layout_v012_client_notes.pdf'
      )
    })

    test('names the files when they are all it holds', () => {
      const wrapper = mountPending({
        text: '',
        checklist: [],
        pendingAttachmentNames: ['take_v2.mov']
      })
      expect(wrapper.find('.empty-comment').exists()).toBe(false)
      expect(wrapper.find('.pending-attachment').text()).toBe('take_v2.mov')
    })

    test('keeps its checklist read only', async () => {
      const wrapper = mountPending()
      await wrapper.vm.$nextTick()
      const checklist = wrapper.findComponent({ name: 'Checklist' })
      expect(checklist.props('isEditable')).toBe(false)
    })
  })

  // The reader picks the order, the comment keeps the one of its author.
  describe('checklist in frame order', () => {
    const { isFrameOrder } = useChecklistOrder()
    const checklist = [
      { text: 'Blink', checked: false, frame: 40, revision: 1 },
      { text: 'Pose', checked: false, frame: 12, revision: 1 }
    ]
    const shownTexts = wrapper =>
      wrapper
        .findComponent({ name: 'Checklist' })
        .props('checklist')
        .map(item => item.text)

    afterEach(() => {
      isFrameOrder.value = false
    })

    test('shows the notes as written, or by frame', async () => {
      const wrapper = mountComment({ comment: makeComment({ checklist }) })
      await wrapper.vm.$nextTick()
      expect(shownTexts(wrapper)).toEqual(['Blink', 'Pose'])

      isFrameOrder.value = true
      await wrapper.vm.$nextTick()

      expect(shownTexts(wrapper)).toEqual(['Pose', 'Blink'])
    })

    test('offers the order above the notes it sorts', async () => {
      const wrapper = mountComment({ comment: makeComment({ checklist }) })
      await wrapper.vm.$nextTick()
      const toggle = wrapper.findComponent({ name: 'ChecklistOrderToggle' })
      expect(toggle.props('checklist')).toEqual(checklist)
      expect(
        toggle.element.compareDocumentPosition(
          wrapper.findComponent({ name: 'Checklist' }).element
        ) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    })

    test('saves a note ticked in the order of the author', async () => {
      isFrameOrder.value = true
      const wrapper = mountComment({
        comment: makeComment({ checklist }),
        isCheckable: true
      })
      await wrapper.vm.$nextTick()

      await wrapper.findComponent({ name: 'Checklist' }).vm.$emit('emit-change')

      expect(
        wrapper.emitted('checklist-updated')[0][0].checklist.map(i => i.text)
      ).toEqual(['Blink', 'Pose'])
    })
  })

  describe('reply delete', () => {
    const mountWithReply = (replyAuthorId, storeOptions) =>
      mountComment({
        comment: makeComment({
          replies: [
            {
              id: 'reply-1',
              text: 'A reply',
              mentions: [],
              department_mentions: [],
              person_id: replyAuthorId,
              person: { id: replyAuthorId, role: 'user' },
              date: '2026-06-06T11:00:00'
            }
          ]
        }),
        storeOptions
      })

    test('renders a reply for a non-admin reading someone else', () => {
      const wrapper = mountWithReply('person-2')
      expect(wrapper.text()).toContain('A reply')
      expect(wrapper.find('.reply-delete').exists()).toBe(false)
    })

    test('offers the delete button to the reply author', () => {
      const wrapper = mountWithReply('person-1')
      expect(wrapper.find('.reply-delete').exists()).toBe(true)
    })

    test('offers the delete button to an admin', () => {
      const wrapper = mountWithReply('person-2', { isAdmin: true })
      expect(wrapper.find('.reply-delete').exists()).toBe(true)
    })

    test('renders a reply for an anonymous guest', () => {
      const wrapper = mountWithReply('person-2', { user: null })
      expect(wrapper.text()).toContain('A reply')
      expect(wrapper.find('.reply-delete').exists()).toBe(false)
    })
  })

  describe('avatar links', () => {
    const comment = makeComment({
      replies: [
        {
          id: 'reply-1',
          text: 'A reply',
          mentions: [],
          department_mentions: [],
          person_id: 'person-2',
          person: { id: 'person-2', role: 'user' },
          date: '2026-06-06T11:00:00'
        }
      ]
    })

    const avatarLinks = wrapper =>
      wrapper
        .findAllComponents(PeopleAvatar)
        .map(avatar => avatar.props('isLink'))

    test('lead to the page of the author and of the repliers', () => {
      expect(avatarLinks(mountComment({ comment }))).toEqual([true, true])
    })

    // The person page sits behind the login.
    test('stay inert for an anonymous guest', () => {
      const wrapper = mountComment({ comment, storeOptions: { user: null } })
      expect(avatarLinks(wrapper)).toEqual([false, false])
    })
  })

  // Screen readers announced a bare "button", and the mouse got no tooltip.
  test('names the icon that copies a client comment', () => {
    const wrapper = mountComment({
      comment: makeComment({
        person_id: 'person-2',
        person: { id: 'person-2', role: 'client' }
      }),
      isDuplicable: true,
      renderStubDefaultSlot: true
    })

    const icon = wrapper.findComponent(CopyIcon)

    expect(icon.attributes('role')).toBe('button')
    expect(icon.element.querySelector('title')?.textContent ?? null).toBe(
      'Copy into a new comment'
    )
  })

  // The copy fills the comment form, which a user who may not comment lacks.
  test('shows the copy icon only when the comment can be duplicated', () => {
    const comment = makeComment({
      person_id: 'person-2',
      person: { id: 'person-2', role: 'client' }
    })

    const withoutCopy = mountComment({ comment })
    expect(withoutCopy.find('.client-comment').exists()).toBe(true)
    expect(withoutCopy.findComponent(CopyIcon).exists()).toBe(false)

    const withCopy = mountComment({ comment, isDuplicable: true })
    expect(withCopy.findComponent(CopyIcon).exists()).toBe(true)
  })

  // Zou hands the client the internal comments that carry a preview, emptied
  // of their text, for the revisions they hold.
  describe('internal comment shown to a client', () => {
    const persons = [{ id: 'person-3', full_name: 'Eddie Editor' }]
    const internal = makeComment({
      text: '',
      person_id: 'person-2',
      person: { id: 'person-2', role: 'supervisor' },
      editor_id: 'person-3',
      previews: [{ id: 'preview-1', revision: 1 }]
    })

    const shownPeople = wrapper => ({
      avatar: wrapper.findComponent(PeopleAvatar).exists(),
      name: wrapper.findComponent(PeopleName).exists(),
      editor: wrapper.find('.edited-text').exists()
    })

    test('keeps who wrote and edited it from the client', () => {
      const wrapper = mountComment({
        comment: internal,
        storeOptions: { isClient: true, persons }
      })
      expect(shownPeople(wrapper)).toEqual({
        avatar: false,
        name: false,
        editor: false
      })
    })

    test.each([
      ['flagged for the client', { for_client: true }],
      ['written by a client', { person: { id: 'person-2', role: 'client' } }]
    ])('names the people of a comment %s', (_, overrides) => {
      const wrapper = mountComment({
        comment: { ...internal, ...overrides },
        storeOptions: { isClient: true, persons }
      })
      expect(shownPeople(wrapper)).toEqual({
        avatar: true,
        name: true,
        editor: true
      })
      expect(wrapper.find('.edited-text').text()).toBe('Edited by Eddie Editor')
    })

    // A person can be a client on this production only.
    test('names the people of a comment written by a client of the production', () => {
      const wrapper = mountComment({
        comment: { ...internal, person: { id: 'person-2', role: 'user' } },
        storeOptions: {
          isClient: true,
          persons,
          teamRoles: { 'production-1': { 'person-2': 'client' } }
        }
      })
      expect(shownPeople(wrapper)).toEqual({
        avatar: true,
        name: true,
        editor: true
      })
    })

    // The guests of a shared playlist only know the people of its comments:
    // the editor has no name to show there.
    test('keeps the editor out of a shared playlist', () => {
      const wrapper = mountComment({
        comment: { ...internal, for_client: true },
        storeOptions: { user: null },
        urlPrefix: '/api/shared/playlists/token-1'
      })
      expect(wrapper.find('.edited-text').exists()).toBe(false)
    })

    test('names them to the studio', () => {
      const wrapper = mountComment({
        comment: internal,
        storeOptions: { persons }
      })
      expect(shownPeople(wrapper)).toEqual({
        avatar: true,
        name: true,
        editor: true
      })
    })
  })

  describe('revision label', () => {
    const comment = makeComment({
      previews: [{ id: 'preview-1', revision: 1 }]
    })

    test('names its revision, and shows it in the player on a click', async () => {
      const wrapper = mountComment({ comment })
      const label = wrapper.find('.comment .revision-banner button.revision')
      expect(label.attributes('aria-label')).toBe('New revision v001')
      expect(label.find('.revision-label').text()).toBe('New revision')
      expect(label.find('.revision-number').text()).toBe('v001')
      await label.trigger('click')
      expect(wrapper.emitted('time-code-clicked')).toEqual([
        [{ versionRevision: 1, frame: 0, isRevision: true }]
      ])
    })

    // A publication is told from a comment at a glance.
    test('opens the card of a publication, with its author', () => {
      const card = mountComment({ comment }).find('.comment')
      expect(card.classes('is-publication')).toBe(true)
      const banner = card.find('.content-wrapper > :first-child')
      expect(banner.classes('revision-banner')).toBe(true)
      // Who published it and when, then the frame of the revision.
      expect(
        [...banner.element.children].map(child => [...child.classList].pop())
      ).toEqual(['comment-header', 'revision-frame'])
      expect(banner.find('.revision-frame > .revision').exists()).toBe(true)
      expect(banner.find('.comment-header .author-name').exists()).toBe(true)
      expect(banner.findAll('.comment-header .date')).toHaveLength(1)
    })

    test('keeps the card of a comment plain', () => {
      const card = mountComment({ comment: makeComment() }).find('.comment')
      expect(card.classes('is-publication')).toBe(false)
      expect(card.find('.revision-banner').exists()).toBe(false)
      expect(card.find('.comment-header .author-name').exists()).toBe(true)
      expect(card.findAll('.comment-header .date')).toHaveLength(1)
    })

    test('names the revision of a pinned comment', () => {
      const wrapper = mountComment({ comment: { ...comment, pinned: true } })
      expect(wrapper.find('.comment .revision-label').text()).toBe(
        'Pinned revision'
      )
    })

    test('shows the revision of its time in the player on a click', async () => {
      const wrapper = mountComment({
        attachedRevision: 2,
        comment: makeComment()
      })
      await wrapper.find('.timeline button.revision-reminder').trigger('click')
      expect(wrapper.emitted('time-code-clicked')).toEqual([
        [{ versionRevision: 2, frame: 0, isRevision: true }]
      ])
    })

    // A shared playlist holds a single revision.
    test('shows the revisions without a button to shared playlist guests', () => {
      const urlPrefix = '/api/shared/playlists/token-1'
      const own = mountComment({ comment, urlPrefix })
      expect(own.find('.comment span.revision .revision-number').text()).toBe(
        'v001'
      )
      const recalled = mountComment({
        attachedRevision: 2,
        comment: makeComment(),
        urlPrefix
      })
      expect(recalled.find('.timeline span.revision-reminder').text()).toBe(
        'v002'
      )
    })

    // The revision of a comment is in its card, with its picture.
    test.each([
      ['a comment with a revision', { previews: comment.previews }, true],
      ['a comment without one', {}, false],
      ['a status change alone', { text: '' }, false]
    ])('leaves the timeline to the status: %s', (_, overrides, hasRevision) => {
      const wrapper = mountComment({
        comment: makeComment(overrides),
        isChange: true
      })
      const tags = wrapper.findAllComponents(ValidationTag)
      expect(tags).toHaveLength(1)
      expect(tags[0].props('task')).toEqual({ task_status_id: 'task-status-1' })
      const timeline = wrapper.find('.timeline')
      expect(timeline.element.contains(tags[0].element)).toBe(true)
      expect(timeline.find('.revision').exists()).toBe(false)
      expect(wrapper.find('.comment .revision').exists()).toBe(hasRevision)
    })
  })

  test.each([
    ['a text', {}, 'v002'],
    ['no text', { text: '' }, null],
    ['its own revision', { previews: [{ id: 'p', revision: 2 }] }, null]
  ])('recalls the revision of its time beside %s', (_, overrides, label) => {
    const wrapper = mountComment({
      attachedRevision: 2,
      comment: makeComment(overrides)
    })
    const reminder = wrapper.find('.timeline .revision-reminder')
    expect(reminder.exists() ? reminder.text() : null).toBe(label)
  })

  test('draws a repeated status as a dot that tells its name', () => {
    const wrapper = mountComment({
      comment: makeComment({
        task_status: { id: 'status-1', color: '#22D160', name: 'Approved' }
      })
    })
    expect(wrapper.findComponent(ValidationTag).exists()).toBe(false)
    const dot = wrapper.find('.timeline .timeline-dot')
    expect(dot.attributes('title')).toBe('Approved')
    expect(dot.attributes('style')).toContain('rgb(34, 209, 96)')
  })

  // By default, a flex item is no narrower than its content: a long status
  // widened the column, out of line with the other rows.
  test('keeps the width of the timeline whatever the status', () => {
    onTestFinished(applyStyles(Comment, 'src/components/widgets/Comment.vue'))
    const wrapper = mountComment({ attachTo: document.body, isChange: true })

    const { flexBasis, minWidth } = getComputedStyle(
      wrapper.find('.timeline').element
    )

    expect(flexBasis).toBe('48px')
    expect(minWidth).toBe('0px')
  })

  describe('thumbnail of the revision', () => {
    const makePreviewComment = preview =>
      makeComment({ previews: [{ id: 'preview-1', revision: 1, ...preview }] })

    test('opens the picture on a click', async () => {
      const SHOW_PREVIEW_FILE = vi.fn()
      const wrapper = mountComment({
        comment: makePreviewComment({ extension: 'mp4', status: 'ready' }),
        storeOptions: { mutations: { SHOW_PREVIEW_FILE } }
      })
      expect(
        wrapper.findComponent(LightEntityThumbnail).props()
      ).toMatchObject({
        previewFileId: 'preview-1',
        previewFileStatus: 'ready',
        type: 'previews'
      })
      await wrapper.find('.preview-thumbnail').trigger('click')
      expect(SHOW_PREVIEW_FILE).toHaveBeenCalledWith(
        expect.anything(),
        'preview-1'
      )
      expect(wrapper.emitted('time-code-clicked')).toBeUndefined()
    })

    // Small, beside its label: large, it reads as a second player.
    test('sits on the row of its label', () => {
      const wrapper = mountComment({
        comment: makePreviewComment({ extension: 'mp4' })
      })
      const row = wrapper.find('.revision-banner')
      expect(row.find('.preview-thumbnail').exists()).toBe(true)
      // In one frame, under who published it.
      expect(
        [...row.find('.comment-header + .revision-frame').element.children].map(
          child => [...child.classList].pop()
        )
      ).toEqual(['preview', 'revision'])
    })

    test.each([
      ['on the thumbnail', 'mp4', true],
      ['among the actions without one', 'pdf', false]
    ])('shows the validation %s', (_, extension, isOnThumbnail) => {
      const wrapper = mountComment({
        comment: makePreviewComment({ extension })
      })
      expect(wrapper.findAll('.preview-status')).toHaveLength(1)
      expect(wrapper.find('.preview .preview-status').exists()).toBe(
        isOnThumbnail
      )
    })

    test('leaves its label to a file without a picture', () => {
      const wrapper = mountComment({
        comment: makePreviewComment({ extension: 'pdf' })
      })
      expect(wrapper.find('.comment .revision-number').text()).toBe('v001')
    })

    // Zou serves the guests no picture of that size.
    test.each([
      ['a file without a picture', { extension: 'pdf' }, ''],
      [
        'shared playlist guests',
        { extension: 'mp4' },
        '/api/shared/playlists/token-1'
      ]
    ])('stays out for %s', (_, preview, urlPrefix) => {
      const wrapper = mountComment({
        comment: makePreviewComment(preview),
        urlPrefix
      })
      expect(wrapper.find('.preview-thumbnail').exists()).toBe(false)
    })
  })

  // Notifications names no production in its address: the role of the route
  // is the one the user has in the studio.
  test.each([
    ['client', 'user', true],
    ['user', 'supervisor', false],
    ['vendor', 'supervisor', false]
  ])(
    'shows the link of a revision by the role on its production: %s',
    (role, studioRole, isShown) => {
      const wrapper = mountComment({
        comment: makeComment({
          previews: [{ id: 'preview-1', revision: 1 }],
          links: ['https://example.com/review']
        }),
        storeOptions: {
          getters: {
            currentUserRoleForProduction: () => productionId =>
              productionId === task.project_id ? role : studioRole,
            isCurrentUserArtist: () => studioRole === 'user'
          }
        }
      })
      expect(wrapper.find('.preview-link').exists()).toBe(isShown)
    }
  )

  describe('acknowledgment button', () => {
    test('shows the thumbs up with its counter', () => {
      const wrapper = mountComment({
        comment: makeComment({ acknowledgements: ['person-1', 'person-2'] })
      })
      expect(wrapper.find('.like-button').text()).toBe('2')
    })

    test('counts nothing before the first one', () => {
      expect(mountComment().find('.like-button').text()).toBe('')
    })

    test('stays hidden when the comment cannot be acknowledged', () => {
      const wrapper = mountComment({ isAcknowledgeable: false })
      expect(wrapper.find('.like-button').exists()).toBe(false)
    })

    test('names the people who acknowledged the comment in a tooltip', () => {
      const wrapper = mountComment({
        comment: makeComment({ acknowledgements: ['person-2'] }),
        storeOptions: { persons: [{ id: 'person-2', name: 'Sam Supervisor' }] }
      })
      expect(wrapper.find('[title="Sam Supervisor"]').exists()).toBe(true)
    })

    // A shared playlist guest gets the acknowledgments back when editing a
    // comment, although the button is hidden.
    test('keeps their names out when the comment cannot be acknowledged', () => {
      const wrapper = mountComment({
        comment: makeComment({ acknowledgements: ['person-2'] }),
        isAcknowledgeable: false,
        storeOptions: { persons: [{ id: 'person-2', name: 'Sam Supervisor' }] }
      })
      expect(wrapper.html()).not.toContain('Sam Supervisor')
    })
  })

  describe('reply', () => {
    test('wraps a pasted Windows path in backticks', async () => {
      const replyToComment = vi.fn()
      const wrapper = mountComment({
        isReplyable: true,
        storeOptions: { actions: { replyToComment } },
        stubs: { AtTextarea: false }
      })
      await wrapper.find('span.reply-button').trigger('click')
      const textarea = wrapper.find('textarea.reply')
      await textarea.trigger('paste', {
        clipboardData: { files: [], getData: () => 'S:\\8_anim\\_lib' }
      })
      await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
      expect(replyToComment).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ text: '`S:\\8_anim\\_lib`' })
      )
    })

    // Safari and Firefox fire no keyup for a key pressed while Cmd is held.
    test.each(['ctrl', 'meta'])('sends the reply on %s+Enter', async key => {
      const replyToComment = vi.fn()
      const wrapper = mountComment({
        isReplyable: true,
        storeOptions: { actions: { replyToComment } },
        stubs: { AtTextarea: false }
      })
      await wrapper.find('span.reply-button').trigger('click')
      const textarea = wrapper.find('textarea.reply')
      await textarea.setValue('Thanks')
      await textarea.trigger('keydown', { key: 'Enter', [`${key}Key`]: true })
      expect(replyToComment).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ text: 'Thanks' })
      )
    })

    // Both shortcuts answer a key press made with Ctrl and Cmd held
    it('sends the reply once on Ctrl+Cmd+Enter', async () => {
      const replyToComment = vi.fn()
      const wrapper = mountComment({
        isReplyable: true,
        storeOptions: { actions: { replyToComment } },
        stubs: { AtTextarea: false }
      })
      await wrapper.find('span.reply-button').trigger('click')
      const textarea = wrapper.find('textarea.reply')
      await textarea.setValue('Thanks')
      await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true, metaKey: true })

      expect(replyToComment).toHaveBeenCalledTimes(1)
    })

    // Chrome fires the keyup, after the repeats of a held key.
    it('sends the reply once on a held Cmd+Enter and its release', async () => {
      const replyToComment = vi.fn()
      const wrapper = mountComment({
        isReplyable: true,
        storeOptions: { actions: { replyToComment } },
        stubs: { AtTextarea: false }
      })
      await wrapper.find('span.reply-button').trigger('click')
      const textarea = wrapper.find('textarea.reply')
      await textarea.setValue('Thanks')
      const enter = { key: 'Enter', metaKey: true }
      await textarea.trigger('keydown', enter)
      await textarea.trigger('keydown', { ...enter, repeat: true })
      await textarea.trigger('keyup', enter)

      expect(replyToComment).toHaveBeenCalledTimes(1)
    })
  })

  describe('reply suggestions', () => {
    const mounted = []
    const mountReplyable = (storeOptions, { isMovie = true } = {}) => {
      const wrapper = mountComment({
        isMovie,
        isReplyable: true,
        storeOptions,
        stubs: { AtTextarea: false },
        attachTo: document.body
      })
      mounted.push(wrapper)
      return wrapper
    }
    // vue-at opens its list 10 ms after the keystroke.
    const typeReply = async (wrapper, text) => {
      await wrapper.find('span.reply-button').trigger('click')
      await wrapper.find('textarea.reply').setValue(text)
      await vi.advanceTimersByTimeAsync(20)
    }
    const isListOpen = wrapper => wrapper.find('.atwho-panel').exists()

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })

    afterEach(() => {
      mounted.splice(0).forEach(wrapper => wrapper.unmount())
      vi.restoreAllMocks()
      vi.useRealTimers()
    })

    // My Tasks shows tasks of any production, whatever the current one.
    test('offers the departments of the production of the task', async () => {
      const wrapper = mountReplyable({
        getters: {
          departmentMap: () =>
            new Map([
              ['department-layout', { id: 'department-layout', name: 'Layout' }],
              ['department-model', { id: 'department-model', name: 'Modeling' }]
            ]),
          getProductionDepartmentIds: () => productionId =>
            productionId === 'production-1'
              ? ['department-model']
              : ['department-layout']
        }
      })

      await typeReply(wrapper, 'Thanks @')

      expect(wrapper.find('.atwho-view').text()).toContain('Modeling')
      expect(wrapper.find('.atwho-view').text()).not.toContain('Layout')
    })

    // Notifications shows the tasks of any production.
    test('offers a client of the production of the task no artist', async () => {
      const wrapper = mountReplyable({ isClient: true })
      await wrapper.setProps({
        team: [
          { id: 'person-1', full_name: 'Ana Artist', role: 'user' },
          { id: 'person-2', full_name: 'Max Manager', role: 'manager' }
        ]
      })

      await typeReply(wrapper, 'Thanks @')

      expect(wrapper.find('.atwho-view').text()).toContain('Max Manager')
      expect(wrapper.find('.atwho-view').text()).not.toContain('Ana Artist')
    })

    // A frame points at a movie: a picture or no preview has none.
    test('leaves the frame out beside a picture', async () => {
      const wrapper = mountReplyable(undefined, { isMovie: false })

      await typeReply(wrapper, 'Ready @fra')
      expect(isListOpen(wrapper)).toBe(false)

      await wrapper.find('textarea.reply').setValue('Ready @frame ')
      await vi.advanceTimersByTimeAsync(20)
      expect(wrapper.find('textarea.reply').element.value).toBe(
        'Ready @frame '
      )
    })

    test('closes its list once the focus leaves the field', async () => {
      const wrapper = mountReplyable()
      await typeReply(wrapper, 'Ready @')
      expect(isListOpen(wrapper)).toBe(true)

      const nextField = document.createElement('button')
      document.body.appendChild(nextField)
      nextField.focus()
      await vi.advanceTimersByTimeAsync(20)
      nextField.remove()
      expect(isListOpen(wrapper)).toBe(false)
    })

    // vue-at reopens its list at each new array of members, and the comment
    // renders again at each frame of the player.
    test('keeps its list closed while the frame changes', async () => {
      const wrapper = mountReplyable()
      await typeReply(wrapper, 'Ready @')
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await vi.advanceTimersByTimeAsync(20)

      await wrapper.setProps({ frame: 12 })
      await vi.advanceTimersByTimeAsync(20)
      expect(isListOpen(wrapper)).toBe(false)
    })

    // A list of comments holds one reply field per comment.
    test('listens on the document only while its reply field shows', async () => {
      const added = vi.spyOn(document, 'addEventListener')
      const removed = vi.spyOn(document, 'removeEventListener')
      const focusCalls = spy =>
        spy.mock.calls.filter(([type]) => type === 'focusin').length
      const wrapper = mountReplyable({
        actions: { replyToComment: vi.fn() }
      })
      await vi.advanceTimersByTimeAsync(20)
      expect(focusCalls(added)).toBe(0)

      await typeReply(wrapper, 'Ready')
      expect(focusCalls(added)).toBe(1)

      // A sent reply hides the field.
      await wrapper.find('textarea.reply').trigger('keydown', { key: 'Enter', ctrlKey: true })
      await vi.advanceTimersByTimeAsync(20)
      expect(wrapper.find('textarea.reply').exists()).toBe(false)
      expect(focusCalls(removed)).toBe(1)
    })
  })
})
