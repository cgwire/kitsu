import CommentMenu from '@/components/widgets/CommentMenu.vue'

import { mountWithI18n } from '../fixtures/i18n'

describe('CommentMenu', () => {
  const mountMenu = props => mountWithI18n(CommentMenu, { props })
  const getLabels = wrapper =>
    wrapper.findAll('button').map(button => button.text())

  test('offers the actions the user has', () => {
    expect(
      getLabels(
        mountMenu({
          canMove: true,
          canToggleDraft: true,
          canToggleForClient: true,
          isDraft: true,
          isPinned: true
        })
      )
    ).toEqual([
      'Unpin',
      'Client visibility',
      'Publish',
      'Edit',
      'Move to',
      'Delete'
    ])
    expect(getLabels(mountMenu({ isEditable: false }))).toEqual(['Pin'])
    expect(getLabels(mountMenu({ isEmpty: true }))).toEqual(['Edit', 'Delete'])
  })

  test('tells which action was picked', async () => {
    const wrapper = mountMenu()
    await wrapper.find('button.danger').trigger('click')
    expect(wrapper.emitted()).toHaveProperty('delete-clicked')
    expect(wrapper.emitted()).not.toHaveProperty('edit-clicked')
  })
})
