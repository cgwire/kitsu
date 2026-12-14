import {
  BoxesIcon,
  CalendarIcon,
  CalendarOffIcon,
  CheckCircleIcon,
  CheckSquareIcon,
  ClipboardCheckIcon,
  FileClockIcon,
  FileCodeIcon,
  MessageSquareIcon,
  NetworkIcon,
  SettingsIcon,
  SlidersVerticalIcon,
  SquarePlayIcon,
  UsersIcon
} from '@lucide/vue'
import { RouterLinkStub, shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'

import Sidebar from '@/components/sides/Sidebar.vue'
import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

// isManagerHere is the role on the page shown, which a project role sets.
const mountSidebar = ({
  role,
  isManagerHere = false,
  canOpenTeamSchedule = isManagerHere
}) =>
  shallowMount(Sidebar, {
    global: {
      plugins: [
        createStore({
          getters: {
            canOpenTeamSchedule: () => canOpenTeamSchedule,
            isCurrentUserAdmin: () => role === 'admin',
            isCurrentUserClient: () => false,
            isCurrentUserManager: () => isManagerHere,
            isCurrentUserSupervisor: () => false,
            isCurrentUserVendor: () => false,
            isDarkTheme: () => false,
            isSidebarHidden: () => false,
            mainConfig: () => ({}),
            organisation: () => ({ name: 'Studio' }),
            organisationLogoPath: () => '',
            studioPlugins: () => [],
            user: () => ({ id: 'user-1', role })
          }
        })
      ],
      stubs: { Icon: true, KitsuIcon: true, RouterLink: RouterLinkStub }
    }
  })

const linksTo = (wrapper, name) =>
  wrapper
    .findAllComponents(RouterLinkStub)
    .some(link => link.props('to')?.name === name)

const linksToStudioFeed = wrapper => linksTo(wrapper, 'newsfeed')

describe('Sidebar', () => {
  test.each([
    ['an admin', 'admin'],
    ['a production manager', 'manager']
  ])('links %s to the studio feed', (_, role) => {
    const wrapper = mountSidebar({ role, isManagerHere: true })
    expect(linksToStudioFeed(wrapper)).toBe(true)
  })

  // The studio feed spans the productions: a manager role held on the
  // production shown does not open it.
  test('does not link a manager of the production shown only', () => {
    const wrapper = mountSidebar({ role: 'user', isManagerHere: true })
    expect(linksToStudioFeed(wrapper)).toBe(false)
  })

  test('does not link an artist', () => {
    const wrapper = mountSidebar({ role: 'user' })
    expect(linksToStudioFeed(wrapper)).toBe(false)
  })

  test('links an admin to the closures', () => {
    expect(linksTo(mountSidebar({ role: 'admin' }), 'closures')).toBe(
      true
    )
    expect(linksTo(mountSidebar({ role: 'manager' }), 'closures')).toBe(
      false
    )
  })

  // The closures set days off of the calendar, as the settings set the week
  test('lists the closure days just before the settings', () => {
    const names = mountSidebar({ role: 'admin' })
      .findAllComponents(RouterLinkStub)
      .map(link => link.props('to')?.name)

    expect(names.indexOf('settings') - names.indexOf('closures')).toBe(1)
  })

  // The team schedule spans the productions: its link follows the rule of
  // its route, not the role on the production shown.
  test('links the team schedule to a user who can open it', () => {
    const wrapper = mountSidebar({ role: 'user', canOpenTeamSchedule: true })
    expect(linksTo(wrapper, 'team-schedule')).toBe(true)
  })

  test('does not link it to a manager here who cannot open it', () => {
    const wrapper = mountSidebar({
      role: 'client',
      isManagerHere: true,
      canOpenTeamSchedule: false
    })
    expect(linksTo(wrapper, 'team-schedule')).toBe(false)
  })

  test('draws with Lucide the icons Lucide has', () => {
    const wrapper = mountSidebar({ role: 'admin', isManagerHere: true })

    const lucideIcons = [
      CalendarIcon,
      CalendarOffIcon,
      CheckCircleIcon,
      CheckSquareIcon,
      ClipboardCheckIcon,
      FileClockIcon,
      FileCodeIcon,
      MessageSquareIcon,
      NetworkIcon,
      SettingsIcon,
      SlidersVerticalIcon,
      SquarePlayIcon,
      UsersIcon
    ]
    lucideIcons.forEach(icon => {
      expect(wrapper.findComponent(icon).exists()).toBe(true)
    })
    // The asset library and the asset types.
    expect(wrapper.findAllComponents(BoxesIcon)).toHaveLength(2)
    expect(
      wrapper.findAllComponents(KitsuIcon).map(icon => icon.props('name'))
    ).toEqual([
      'my-productions',
      'team-schedule',
      'newsFeed',
      'task-types',
      'task-status',
      'automations'
    ])
  })

  // The Lucide icons take the size and the stroke of the Kitsu ones.
  test('draws every Lucide icon at 20 px with a 1.5 stroke', () => {
    const wrapper = mountSidebar({ role: 'admin', isManagerHere: true })

    const lucideIcons = wrapper
      .findAll('.nav-icon')
      .filter(icon => icon.element.tagName !== 'KITSU-ICON-STUB')
    expect(lucideIcons).toHaveLength(22)
    lucideIcons.forEach(icon => {
      expect(icon.attributes()).toMatchObject({
        size: '20',
        'stroke-width': '1.5'
      })
    })
  })
})
