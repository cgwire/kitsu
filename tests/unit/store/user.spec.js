// @vitest-environment node

import { vi } from 'vitest'
import { computed } from 'vue'
import { createStore } from 'vuex'

vi.mock('@/lib/auth', () => ({
  default: { logIn: vi.fn(), logOut: vi.fn(), postLoginMessage: vi.fn() }
}))
vi.mock('@/store/api/people', () => ({
  default: {
    createFilter: vi.fn(),
    createFilterGroup: vi.fn(),
    disableTwoFactorAuthenticationPerson: vi.fn(),
    enableEmailOTP: vi.fn(),
    enableTOTP: vi.fn(),
    getAuthenticatedUser: vi.fn(),
    getPerson: vi.fn(),
    loadDone: vi.fn(),
    loadTasksToCheck: vi.fn(),
    loadTimeSpents: vi.fn(),
    loadTodos: vi.fn(),
    preEnableEmailOTP: vi.fn(),
    registerFIDO: vi.fn(),
    removeFilter: vi.fn(),
    removeFilterGroup: vi.fn(),
    sendEmailOTP: vi.fn(),
    unregisterFIDO: vi.fn(),
    updateFilter: vi.fn(),
    updateFilterGroup: vi.fn(),
    updatePerson: vi.fn(),
    updatePersonLocale: vi.fn()
  }
}))

import auth from '@/lib/auth'
import peopleApi from '@/store/api/people'
import peopleStore from '@/store/modules/people'
import store from '@/store/modules/user'
import taskStatusStore from '@/store/modules/taskstatus'

describe('User store', () => {
  describe('Getters', () => {
    const stateFor = (role, projectRoles = {}) => ({
      user: role ? { id: 'person-1', role } : null,
      projectRoles
    })
    const rootStateFor = productionId => ({
      productions: {
        currentProduction: productionId ? { id: productionId } : null
      }
    })

    describe('currentUserEffectiveRole', () => {
      const call = (state, rootState) =>
        store.getters.currentUserEffectiveRole(
          state,
          {
            currentUserRoleForProduction:
              store.getters.currentUserRoleForProduction(state)
          },
          rootState
        )

      test('project role wins on the current production', () => {
        expect(
          call(
            stateFor('user', { 'production-1': 'supervisor' }),
            rootStateFor('production-1')
          )
        ).toEqual('supervisor')
      })

      test('falls back to the global role', () => {
        expect(
          call(stateFor('supervisor'), rootStateFor('production-1'))
        ).toEqual('supervisor')
        expect(
          call(
            stateFor('supervisor', { 'production-2': 'user' }),
            rootStateFor('production-1')
          )
        ).toEqual('supervisor')
      })

      test('global role outside any production', () => {
        expect(
          call(stateFor('manager', { 'production-1': 'user' }), rootStateFor(null))
        ).toEqual('manager')
      })

      test('null when not authenticated', () => {
        expect(call(stateFor(null), rootStateFor(null))).toBeNull()
      })
    })

    describe('currentUserRoleForProduction', () => {
      const getter = store.getters.currentUserRoleForProduction

      test('resolves per production id', () => {
        const roleFor = getter(
          stateFor('user', { 'production-1': 'manager' })
        )
        expect(roleFor('production-1')).toEqual('manager')
        expect(roleFor('production-2')).toEqual('user')
        expect(roleFor(null)).toEqual('user')
      })

      // Zou keeps the team role of a supervisor promoted to admin, and
      // applies none to an admin.
      test('is admin for an admin, whatever the project role says', () => {
        const roleFor = getter(
          stateFor('admin', { 'production-1': 'supervisor' })
        )
        expect(roleFor('production-1')).toEqual('admin')
        expect(roleFor('production-2')).toEqual('admin')
      })

      // The API of Zou never accepted the admin role on a team link, and Zou
      // mostly reads one written some other way as the global role.
      test('is the global role where the team link holds admin', () => {
        const roleFor = getter(stateFor('user', { 'production-1': 'admin' }))
        expect(roleFor('production-1')).toEqual('user')
      })
    })

    describe('isCurrentUserProductionManager', () => {
      const getter = store.getters.isCurrentUserProductionManager
      const call = (role, projectRoles, effectiveRole) =>
        getter(stateFor(role, projectRoles), {
          currentUserEffectiveRole: effectiveRole
        })

      test('admin always manages, whatever the project role says', () => {
        expect(call('admin', { 'production-1': 'user' }, 'admin')).toBe(true)
      })

      test('effective manager manages', () => {
        expect(call('user', { 'production-1': 'manager' }, 'manager')).toBe(
          true
        )
        expect(call('manager', {}, 'manager')).toBe(true)
      })

      test('demoted manager does not manage', () => {
        expect(call('manager', { 'production-1': 'user' }, 'user')).toBe(false)
      })
    })

    describe('role getters follow the project role on production routes', () => {
      const routeFor = productionId => ({
        route: { params: productionId ? { production_id: productionId } : {} }
      })
      const promoted = stateFor('user', { 'production-1': 'manager' })

      test('artist promoted manager on the production', () => {
        const rootState = routeFor('production-1')
        expect(
          store.getters.isCurrentUserManager(promoted, {}, rootState)
        ).toBe(true)
        expect(store.getters.isCurrentUserArtist(promoted, {}, rootState)).toBe(
          false
        )
      })

      test('global role applies outside of a production route', () => {
        const rootState = routeFor(null)
        expect(
          store.getters.isCurrentUserManager(promoted, {}, rootState)
        ).toBe(false)
        expect(store.getters.isCurrentUserArtist(promoted, {}, rootState)).toBe(
          true
        )
      })

      // The page of an entity hides the assignation bar from vendors through
      // this getter alone: nothing in the bar handles them any more.
      test('vendors count as artists', () => {
        const projectVendor = stateFor('supervisor', {
          'production-1': 'vendor'
        })
        expect(
          store.getters.isCurrentUserArtist(
            stateFor('vendor'),
            {},
            routeFor(null)
          )
        ).toBe(true)
        expect(
          store.getters.isCurrentUserArtist(
            projectVendor,
            {},
            routeFor('production-1')
          )
        ).toBe(true)
      })

      test('admin stays manager whatever the project role says', () => {
        expect(
          store.getters.isCurrentUserManager(
            stateFor('admin', { 'production-1': 'user' }),
            {},
            routeFor('production-1')
          )
        ).toBe(true)
      })

      test('a team link holding admin makes no manager', () => {
        const linkAdmin = stateFor('user', { 'production-1': 'admin' })
        const rootState = routeFor('production-1')
        expect(
          store.getters.isCurrentUserManager(linkAdmin, {}, rootState)
        ).toBe(false)
        expect(
          store.getters.isCurrentUserArtist(linkAdmin, {}, rootState)
        ).toBe(true)
      })
    })

    describe('isCurrentUserProductionSupervisor', () => {
      const getter = store.getters.isCurrentUserProductionSupervisor

      test('follows the effective role', () => {
        expect(
          getter(stateFor('user'), { currentUserEffectiveRole: 'supervisor' })
        ).toBe(true)
        expect(
          getter(stateFor('supervisor'), { currentUserEffectiveRole: 'user' })
        ).toBe(false)
      })

      test('is false for an admin whose team role is supervisor', () => {
        const state = stateFor('admin', { 'production-1': 'supervisor' })
        const currentUserEffectiveRole = store.getters.currentUserEffectiveRole(
          state,
          {
            currentUserRoleForProduction:
              store.getters.currentUserRoleForProduction(state)
          },
          rootStateFor('production-1')
        )
        expect(getter(state, { currentUserEffectiveRole })).toBe(false)
      })
    })
  })

  describe('canValidatePreviewFiles', () => {
    const task = { project_id: 'production-1', task_type_id: 'tt-1' }
    const call = (role, departments, projectRoles = {}) => {
      const state = { user: { id: 'person-1', role, departments }, projectRoles }
      return store.getters.canValidatePreviewFiles(
        state,
        {
          currentUserRoleForProduction:
            store.getters.currentUserRoleForProduction(state)
        },
        {},
        { taskTypeMap: new Map([['tt-1', { department_id: 'dep-1' }]]) }
      )(task)
    }

    test('managers and admins validate', () => {
      expect(call('manager', [])).toBe(true)
      expect(call('admin', ['dep-2'])).toBe(true)
    })

    test('supervisors are held to their departments', () => {
      expect(call('supervisor', [])).toBe(true)
      expect(call('supervisor', ['dep-1'])).toBe(true)
      expect(call('supervisor', ['dep-2'])).toBe(false)
      expect(call('user', ['dep-1'], { 'production-1': 'supervisor' })).toBe(
        true
      )
    })
  })

  describe('canEditTrim', () => {
    const task = { project_id: 'production-1' }
    const call = (role, departments, options = {}) => {
      const { team = ['person-1'], projectRoles = {} } = options
      const state = { user: { id: 'person-1', role, departments }, projectRoles }
      return store.getters.canEditTrim(
        state,
        {
          currentUserRoleForProduction:
            store.getters.currentUserRoleForProduction(state)
        },
        {},
        { productionMap: new Map([['production-1', { team }]]) }
      )(task)
    }

    test('admins edit the trim of any production', () => {
      expect(call('admin', ['dep-1'], { team: [] })).toBe(true)
    })

    test('managers and department-less supervisors edit it from the team', () => {
      expect(call('manager', [])).toBe(true)
      expect(call('supervisor', [])).toBe(true)
      const projectRoles = { 'production-1': 'manager' }
      expect(call('user', [], { projectRoles })).toBe(true)
    })

    // zou only lets a supervisor with departments edit the descriptor keys
    // of those departments, and the trim handles are not descriptors
    test('supervisors with departments, clients and artists do not', () => {
      expect(call('supervisor', ['dep-1'])).toBe(false)
      expect(call('client', [])).toBe(false)
      expect(call('user', [])).toBe(false)
    })

    test('managers outside the production team do not', () => {
      expect(call('manager', [], { team: ['person-2'] })).toBe(false)
    })

    test('nobody edits it without a user', () => {
      const rootGetters = { productionMap: new Map() }
      expect(
        store.getters.canEditTrim({ user: null }, {}, {}, rootGetters)(task)
      ).toBe(false)
    })
  })

  describe('canEditRealDates', () => {
    const call = ({ user, isExpertMode = true, projectRoles = {} }) => {
      const state = { user, projectRoles }
      return store.getters.canEditRealDates(
        state,
        { isCurrentUserAdmin: store.getters.isCurrentUserAdmin(state) },
        {},
        { isExpertMode }
      )
    }
    const person = role => ({ id: 'person-1', role })

    test('the studio managers edit them in expert mode', () => {
      expect(call({ user: person('admin') })).toBe(true)
    })

    test('nobody edits them without the expert mode', () => {
      expect(call({ user: person('admin'), isExpertMode: false })).toBe(false)
    })

    test('the production managers and the other roles do not', () => {
      expect(call({ user: person('manager') })).toBe(false)
      const projectRoles = { 'production-1': 'manager' }
      expect(call({ user: person('user'), projectRoles })).toBe(false)
      expect(call({ user: person('supervisor') })).toBe(false)
    })

    test('nobody edits them without a user', () => {
      expect(call({ user: null })).toBe(false)
    })
  })

  describe('canOpenTeamSchedule', () => {
    const call = openProductions =>
      store.getters.canOpenTeamSchedule(
        { user: { role: 'user' }, projectRoles: { 'production-1': 'manager' } },
        {},
        {},
        { openProductions }
      )

    test('reads the roles of the user on the open productions', () => {
      expect(call([{ id: 'production-1' }])).toBe(true)
      expect(call([])).toBe(false)
    })
  })

  describe('canReadDaysOff', () => {
    const colleague = { id: 'person-2', departments: ['dep-1'], is_bot: false }
    const call = (role, departments, options = {}) => {
      const {
        person = colleague,
        projectRoles = {},
        productions = [{ id: 'production-1', team: ['person-1', person.id] }]
      } = options
      const state = { user: { id: 'person-1', role, departments }, projectRoles }
      return store.getters.canReadDaysOff(
        state,
        {
          currentUserRoleForProduction:
            store.getters.currentUserRoleForProduction(state)
        },
        { people: { personMapVersion: 0 } },
        {
          openProductions: productions,
          personMap: new Map([[person.id, person]])
        }
      )(person.id)
    }

    test('admins and the person read them', () => {
      expect(call('admin', [], { productions: [] })).toBe(true)
      const self = { id: 'person-1', departments: [] }
      expect(call('user', [], { person: self, productions: [] })).toBe(true)
    })

    test('managers of a production of the person read them', () => {
      expect(call('manager', ['dep-2'])).toBe(true)
      const projectRoles = { 'production-1': 'manager' }
      expect(call('user', [], { projectRoles })).toBe(true)
    })

    test('supervisors of a production of the person are held to their departments', () => {
      expect(call('supervisor', [])).toBe(true)
      expect(call('supervisor', ['dep-2', 'dep-1'])).toBe(true)
      expect(call('supervisor', ['dep-2'])).toBe(false)
      const newcomer = { id: 'person-2', departments: [] }
      expect(call('supervisor', ['dep-2'], { person: newcomer })).toBe(false)
      const projectRoles = { 'production-1': 'supervisor' }
      expect(call('user', ['dep-1'], { projectRoles })).toBe(true)
    })

    test('a manager role on another production of the person wins', () => {
      const team = ['person-1', 'person-2']
      const productions = [
        { id: 'production-1', team },
        { id: 'production-2', team }
      ]
      const projectRoles = { 'production-2': 'manager' }
      expect(
        call('supervisor', ['dep-2'], { productions, projectRoles })
      ).toBe(true)
    })

    test('artists, clients, and roles outside the productions of the person do not', () => {
      expect(call('user', ['dep-1'])).toBe(false)
      expect(call('client', [])).toBe(false)
      const productions = [{ id: 'production-1', team: ['person-1'] }]
      expect(call('manager', [], { productions })).toBe(false)
      expect(call('supervisor', [], { productions })).toBe(false)
    })

    test('nobody reads the days off of a bot', () => {
      const bot = { id: 'person-2', departments: [], is_bot: true }
      expect(call('admin', [], { person: bot })).toBe(false)
      expect(call('manager', [], { person: bot })).toBe(false)
    })

    // the person map keeps its identity when a person changes
    test('a computed over the rule follows the departments of the person', () => {
      const realStore = createStore({
        modules: {
          people: {
            state: { personMapVersion: 0 },
            getters: peopleStore.getters,
            mutations: peopleStore.mutations
          },
          productions: {
            state: {
              openProductions: [
                { id: 'production-1', team: ['person-1', colleague.id] }
              ]
            },
            getters: { openProductions: state => state.openProductions }
          },
          user: {
            state: {
              user: { id: 'person-1', role: 'supervisor', departments: ['dep-1'] },
              projectRoles: {}
            },
            getters: store.getters
          }
        }
      })
      const person = { ...colleague, first_name: 'Ada' }
      realStore.commit('EDIT_PEOPLE_END', person)
      const canRead = computed(() =>
        realStore.getters.canReadDaysOff(person.id)
      )
      expect(canRead.value).toBe(true)

      realStore.commit('EDIT_PEOPLE_END', { ...person, departments: ['dep-2'] })

      expect(canRead.value).toBe(false)
    })

    test('nobody reads them without a user', () => {
      const rootGetters = { openProductions: [], personMap: new Map() }
      expect(
        store.getters.canReadDaysOff(
          { user: null },
          {},
          {},
          rootGetters
        )('person-2')
      ).toBe(false)
    })
  })

  describe('firstDayOfWeek', () => {
    test('starts on Monday without a user', () => {
      expect(store.getters.firstDayOfWeek({ user: null })).toBe(1)
    })

    test('follows the saved profile', () => {
      const realStore = createStore({
        modules: {
          user: {
            state: {
              user: { id: 'person-1', locale: 'en_US', country: null }
            },
            getters: store.getters,
            mutations: store.mutations
          }
        }
      })
      const firstDay = computed(() => realStore.getters.firstDayOfWeek)
      expect(firstDay.value).toBe(0)

      realStore.commit('USER_SAVE_PROFILE_SUCCESS', {
        id: 'person-1',
        country: 'FR'
      })
      expect(firstDay.value).toBe(1)

      realStore.commit('USER_SAVE_PROFILE_SUCCESS', {
        id: 'person-1',
        first_day_of_week: 6
      })
      expect(firstDay.value).toBe(6)
    })
  })

  describe('Mutations', () => {
    test('SET_USER_PROJECT_ROLES', () => {
      const state = { projectRoles: {} }
      store.mutations.SET_USER_PROJECT_ROLES(state, {
        'production-1': 'manager'
      })
      expect(state.projectRoles).toEqual({ 'production-1': 'manager' })
      store.mutations.SET_USER_PROJECT_ROLES(state, undefined)
      expect(state.projectRoles).toEqual({})
    })

    test('SET_USER_PROJECT_ROLE', () => {
      const state = { projectRoles: { 'production-1': 'supervisor' } }
      store.mutations.SET_USER_PROJECT_ROLE(state, {
        projectId: 'production-1',
        role: 'manager'
      })
      expect(state.projectRoles['production-1']).toEqual('manager')
      store.mutations.SET_USER_PROJECT_ROLE(state, {
        projectId: 'production-1',
        role: null
      })
      expect(state.projectRoles['production-1']).toBeUndefined()
    })

    // Each code sent by email makes Zou refuse the codes of the earlier ones.
    test('USER_EMAIL_OTP_SENT counts the codes of each address', () => {
      const state = {}
      store.mutations.RESET_ALL(state)

      store.mutations.USER_EMAIL_OTP_SENT(state, 'ada@example.com')
      store.mutations.USER_EMAIL_OTP_SENT(state, 'ada@example.com')
      store.mutations.USER_EMAIL_OTP_SENT(state, 'bob@example.com')

      expect(state.emailOTPCodesSent).toEqual({
        'ada@example.com': 2,
        'bob@example.com': 1
      })

      store.mutations.RESET_ALL(state)

      expect(state.emailOTPCodesSent).toEqual({})
    })

    // The day held names the time spents held: a list that cannot be read
    // changes neither.
    test('USER_LOAD_TIME_SPENTS_END keeps the day held on an answer with no list', () => {
      const state = {}
      store.mutations.RESET_ALL(state)
      store.mutations.USER_LOAD_TIME_SPENTS_END(state, {
        date: '2026-08-05',
        timeSpents: [{ task_id: 'task-1', duration: 90 }]
      })

      expect(() =>
        store.mutations.USER_LOAD_TIME_SPENTS_END(state, {
          date: '2026-08-06',
          timeSpents: null
        })
      ).toThrow()

      expect(state.timeSpentDate).toBe('2026-08-05')
      expect(state.timeSpentTotal).toBe(1.5)
    })

    // A reload of the tasks keeps the time spents of the day held until it
    // reads them again, so their total stays with them.
    test('USER_LOAD_TODOS_START keeps the total of the day held', () => {
      const state = {}
      store.mutations.RESET_ALL(state)
      store.mutations.USER_LOAD_TIME_SPENTS_END(state, {
        date: '2026-08-05',
        timeSpents: [{ task_id: 'task-1', duration: 90 }]
      })

      store.mutations.USER_LOAD_TODOS_START(state)

      expect(state.isTodosLoading).toBe(true)
      expect(state.timeSpentDate).toBe('2026-08-05')
      expect(state.timeSpentTotal).toBe(1.5)
    })

    test('USER_LOAD_TIME_SPENTS_END keeps the day of the time spents', () => {
      const state = {}
      store.mutations.RESET_ALL(state)

      store.mutations.USER_LOAD_TIME_SPENTS_END(state, {
        date: '2026-08-05',
        timeSpents: [{ task_id: 'task-1', duration: 90 }]
      })

      expect(state.timeSpentDate).toBe('2026-08-05')
      expect(state.timeSpentMap).toEqual({
        'task-1': { task_id: 'task-1', duration: 90 }
      })
      expect(state.timeSpentTotal).toBe(1.5)
    })

    // A save answered once the timesheet shows another day belongs to the
    // day left.
    test('SET_TIME_SPENT leaves out the time of another day', () => {
      const state = {
        timeSpentDate: '2026-08-05',
        timeSpentMap: {},
        timeSpentTotal: 0,
        user: { id: 'person-1' }
      }
      const save = date =>
        store.mutations.SET_TIME_SPENT(state, {
          date,
          duration: 120,
          person_id: 'person-1',
          task_id: 'task-1'
        })

      save('2026-08-04')

      expect(state.timeSpentMap).toEqual({})
      expect(state.timeSpentTotal).toBe(0)

      save('2026-08-05')

      expect(state.timeSpentMap['task-1'].duration).toBe(120)
      expect(state.timeSpentTotal).toBe(2)
    })

    // Zou picks the next preferred method in the same order
    // (TWO_FACTOR_FALLBACKS), so the page matches it until a reload.
    describe('preferred 2FA method once one is turned off', () => {
      const userWith = (preferred, enabled) => ({
        preferred_two_factor_authentication: preferred,
        totp_enabled: enabled.includes('totp'),
        email_otp_enabled: enabled.includes('email_otp'),
        fido_enabled: enabled.includes('fido'),
        fido_devices: enabled.includes('fido') ? ['Yubikey'] : []
      })

      test('moves to FIDO, then email OTP, when TOTP goes', () => {
        const state = { user: userWith('totp', ['totp', 'fido', 'email_otp']) }
        store.mutations.USER_DISABLE_TOTP_SUCCESS(state)
        expect(state.user.preferred_two_factor_authentication).toBe('fido')
      })

      test('moves to TOTP when email OTP goes', () => {
        const state = { user: userWith('email_otp', ['email_otp', 'totp']) }
        store.mutations.USER_DISABLE_EMAIL_OTP_SUCCESS(state)
        expect(state.user.preferred_two_factor_authentication).toBe('totp')
      })

      test('moves to TOTP, then email OTP, when the last key goes', () => {
        const state = { user: userWith('fido', ['fido', 'email_otp', 'totp']) }
        store.mutations.USER_UNREGISTER_FIDO_SUCCESS(state, 'Yubikey')
        expect(state.user.preferred_two_factor_authentication).toBe('totp')

        const onlyTotp = { user: userWith('fido', ['fido', 'totp']) }
        store.mutations.USER_UNREGISTER_FIDO_SUCCESS(onlyTotp, 'Yubikey')
        expect(onlyTotp.user.preferred_two_factor_authentication).toBe('totp')
      })

      test('drops the preference when no method is left', () => {
        const state = { user: userWith('fido', ['fido']) }
        store.mutations.USER_UNREGISTER_FIDO_SUCCESS(state, 'Yubikey')
        expect(state.user.preferred_two_factor_authentication).toBeNull()
        expect(state.user.fido_enabled).toBe(false)
      })
    })

    const createAppStore = (user = {}, actions = {}) =>
      createStore({
        actions,
        modules: {
          people: {
            state: { displayedPeople: [], personMapVersion: 0 },
            mutations: peopleStore.mutations,
            actions: peopleStore.actions
          },
          user: {
            state: {
              user: {
                id: 'person-1',
                role: 'admin',
                totp_enabled: true,
                email_otp_enabled: true,
                fido_enabled: true,
                fido_devices: ['Yubikey'],
                preferred_two_factor_authentication: 'fido',
                ...user
              }
            },
            getters: store.getters,
            mutations: store.mutations,
            actions: store.actions
          }
        }
      })

    // An admin can disable their own 2FA on the People page: their profile
    // kept showing it on until a reload.
    describe('2FA disabled on the People page', () => {
      test('turns it off on the profile of an admin who disabled their own', async () => {
        const appStore = createAppStore()
        const user = computed(() => ({ ...appStore.getters.user }))

        await appStore.dispatch('disableTwoFactorAuthenticationPerson', {
          id: 'person-1'
        })

        expect(user.value).toMatchObject({
          totp_enabled: false,
          email_otp_enabled: false,
          fido_enabled: false,
          fido_devices: [],
          preferred_two_factor_authentication: null
        })
      })

      test('leaves the profile alone for another person', async () => {
        const appStore = createAppStore()

        await appStore.dispatch('disableTwoFactorAuthenticationPerson', {
          id: 'person-2'
        })

        expect(appStore.getters.user).toMatchObject({
          totp_enabled: true,
          fido_devices: ['Yubikey'],
          preferred_two_factor_authentication: 'fido'
        })
      })
    })

    // Zou tells the other sessions of the person with person:update.
    describe('2FA disabled from another session', () => {
      const answer = user => ({ authenticated: true, user })
      const artistWithout2FA = {
        id: 'person-1',
        first_name: 'Ada',
        last_name: 'Artist',
        role: 'user',
        totp_enabled: false,
        email_otp_enabled: false,
        fido_enabled: false,
        fido_devices: [],
        preferred_two_factor_authentication: null
      }

      test('turns it off on the profile of an artist', async () => {
        peopleApi.getAuthenticatedUser.mockResolvedValueOnce(
          answer(artistWithout2FA)
        )
        const appStore = createAppStore({ role: 'user' })
        const user = computed(() => ({ ...appStore.getters.user }))

        await appStore.dispatch('reloadUser')

        expect(user.value).toMatchObject({
          totp_enabled: false,
          email_otp_enabled: false,
          fido_enabled: false,
          fido_devices: [],
          preferred_two_factor_authentication: null
        })
      })

      // A client with no open production is not in the people list.
      test('leaves the people list alone', async () => {
        peopleApi.getAuthenticatedUser.mockResolvedValueOnce(
          answer(artistWithout2FA)
        )
        const appStore = createAppStore({ role: 'user' })

        await appStore.dispatch('reloadUser')

        expect(appStore.state.people.displayedPeople).toEqual([])
      })

      // The Profile form takes the user again when the object changes, and
      // would lose what is typed in it.
      test('updates the user in place', async () => {
        peopleApi.getAuthenticatedUser.mockResolvedValueOnce(
          answer(artistWithout2FA)
        )
        const appStore = createAppStore({ role: 'user' })
        const user = appStore.state.user.user

        await appStore.dispatch('reloadUser')

        expect(appStore.state.user.user).toBe(user)
      })

      test('ignores an answer after a logout', async () => {
        peopleApi.getAuthenticatedUser.mockResolvedValueOnce(
          answer(artistWithout2FA)
        )
        const leaveReplacedSession = vi.fn()
        const appStore = createAppStore(
          { role: 'user' },
          { leaveReplacedSession }
        )

        const reading = appStore.dispatch('reloadUser')
        appStore.commit('USER_LOGOUT')
        await reading

        expect(appStore.state.user.user).toBeNull()
        expect(leaveReplacedSession).not.toHaveBeenCalled()
      })

      // Another tab logged in under another account: Zou sends the requests
      // of this one under that account now.
      test('leaves a session another tab replaced', async () => {
        peopleApi.getAuthenticatedUser.mockResolvedValueOnce(
          answer({ ...artistWithout2FA, id: 'person-2' })
        )
        const leaveReplacedSession = vi.fn()
        const appStore = createAppStore(
          { role: 'user' },
          { leaveReplacedSession }
        )

        await appStore.dispatch('reloadUser')

        expect(leaveReplacedSession).toHaveBeenCalled()
        expect(appStore.getters.user).toMatchObject({
          id: 'person-1',
          totp_enabled: true,
          fido_devices: ['Yubikey']
        })
      })

      // Zou answers this route with a user: an odd answer leaves nothing.
      test('keeps the session on an answer without a user', async () => {
        peopleApi.getAuthenticatedUser.mockResolvedValueOnce(answer(null))
        const leaveReplacedSession = vi.fn()
        const appStore = createAppStore(
          { role: 'user' },
          { leaveReplacedSession }
        )

        await appStore.dispatch('reloadUser')

        expect(leaveReplacedSession).not.toHaveBeenCalled()
        expect(appStore.getters.user).toMatchObject({ id: 'person-1' })
      })
    })

    // A read can leave before a change made in this tab and answer after it,
    // with the values from before the change.
    describe('Reads of the user older than a change', () => {
      const answer = user => ({ authenticated: true, user })
      const later = () => {
        let resolve
        const promise = new Promise(_resolve => {
          resolve = _resolve
        })
        return { promise, resolve }
      }
      const oldUser = {
        id: 'person-1',
        first_name: 'Ada',
        last_name: 'Old',
        phone: '111',
        totp_enabled: true,
        email_otp_enabled: true,
        fido_enabled: true,
        fido_devices: ['Yubikey'],
        preferred_two_factor_authentication: 'fido'
      }

      // A read a test leaves unused would answer the next test.
      afterEach(() => {
        peopleApi.getAuthenticatedUser.mockReset()
        peopleApi.getPerson.mockReset()
        peopleApi.updatePerson.mockReset()
      })

      test('keeps a profile save from a read that left before it', async () => {
        const read = later()
        peopleApi.getAuthenticatedUser
          .mockReturnValueOnce(read.promise)
          .mockResolvedValueOnce(
            answer({ ...oldUser, first_name: 'Grace', phone: '222' })
          )
        peopleApi.updatePerson.mockResolvedValueOnce({})
        const appStore = createAppStore({ phone: '111' })

        const reading = appStore.dispatch('reloadUser')
        await appStore.dispatch('saveProfile', { form: { phone: '222' } })
        read.resolve(answer(oldUser))
        await reading

        expect(appStore.getters.user).toMatchObject({
          first_name: 'Grace',
          phone: '222'
        })
        expect(peopleApi.getAuthenticatedUser).toHaveBeenCalledTimes(2)
      })

      test('keeps the answer of a newer read', async () => {
        const read = later()
        peopleApi.getAuthenticatedUser
          .mockReturnValueOnce(read.promise)
          .mockResolvedValueOnce(answer({ ...oldUser, totp_enabled: false }))
        const appStore = createAppStore()

        const olderReading = appStore.dispatch('reloadUser')
        await appStore.dispatch('reloadUser')
        read.resolve(answer(oldUser))
        await olderReading

        expect(appStore.getters.user.totp_enabled).toBe(false)
        expect(peopleApi.getAuthenticatedUser).toHaveBeenCalledTimes(2)
      })

      test('takes an older answer when the newer read fails', async () => {
        const read = later()
        peopleApi.getAuthenticatedUser
          .mockReturnValueOnce(read.promise)
          .mockRejectedValueOnce(new Error('Network Error'))
        const appStore = createAppStore()

        const olderReading = appStore.dispatch('reloadUser')
        await expect(appStore.dispatch('reloadUser')).rejects.toThrow(
          'Network Error'
        )
        read.resolve(answer({ ...oldUser, totp_enabled: false }))
        await olderReading

        expect(appStore.getters.user.totp_enabled).toBe(false)
      })

      test.each([
        ['a profile save', ['USER_SAVE_PROFILE_SUCCESS', { phone: '222' }]],
        [
          'an edit on the People page',
          ['EDIT_PEOPLE_END', { ...oldUser, last_name: 'New' }]
        ],
        ['TOTP turned on', ['USER_ENABLE_TOTP_SUCCESS']],
        ['TOTP turned off', ['USER_DISABLE_TOTP_SUCCESS']],
        ['OTP via email turned on', ['USER_ENABLE_EMAIL_OTP_SUCCESS']],
        ['OTP via email turned off', ['USER_DISABLE_EMAIL_OTP_SUCCESS']],
        ['a security key added', ['USER_REGISTER_FIDO_SUCCESS', 'Key 2']],
        ['a security key removed', ['USER_UNREGISTER_FIDO_SUCCESS', 'Yubikey']],
        [
          'its 2FA disabled on the People page',
          ['DISABLE_TWO_FACTOR_AUTHENTICATION_END', 'person-1']
        ],
        ['a new avatar', ['UPLOAD_AVATAR_END', 'person-1']],
        ['its avatar removed', ['CLEAR_AVATAR', 'person-1']]
      ])('reads the user again after %s', async (_, change) => {
        const read = later()
        peopleApi.getAuthenticatedUser
          .mockReturnValueOnce(read.promise)
          .mockResolvedValueOnce(answer({ ...oldUser, first_name: 'Grace' }))
        const appStore = createAppStore()

        const reading = appStore.dispatch('reloadUser')
        appStore.commit(...change)
        read.resolve(answer(oldUser))
        await reading

        expect(peopleApi.getAuthenticatedUser).toHaveBeenCalledTimes(2)
        expect(appStore.getters.user.first_name).toBe('Grace')
      })

      test.each([
        [
          'an edit of another person',
          ['EDIT_PEOPLE_END', { id: 'person-2', first_name: 'Bob' }]
        ],
        [
          'the 2FA of another person disabled',
          ['DISABLE_TWO_FACTOR_AUTHENTICATION_END', 'person-2']
        ],
        ['the avatar of another person set', ['UPLOAD_AVATAR_END', 'person-2']],
        ['the avatar of another person removed', ['CLEAR_AVATAR', 'person-2']]
      ])('takes a read across %s', async (_, change) => {
        const read = later()
        peopleApi.getAuthenticatedUser.mockReturnValueOnce(read.promise)
        const appStore = createAppStore()

        const reading = appStore.dispatch('reloadUser')
        appStore.commit(...change)
        read.resolve(answer({ ...oldUser, first_name: 'Grace' }))
        await reading

        expect(peopleApi.getAuthenticatedUser).toHaveBeenCalledTimes(1)
        expect(appStore.getters.user.first_name).toBe('Grace')
      })

      // person:update reads the user on its own route too.
      test('leaves the user out of a person read', async () => {
        peopleApi.getPerson.mockResolvedValueOnce(oldUser)
        const appStore = createAppStore({ last_name: 'New' })

        await appStore.dispatch('loadPerson', 'person-1')

        expect(appStore.getters.user.last_name).toBe('New')
        expect(
          appStore.state.people.displayedPeople.find(
            ({ id }) => id === 'person-1'
          )
        ).toMatchObject({ last_name: 'Old' })
      })
    })

    // An admin sets the avatars of the bots on the Bots page.
    test('UPLOAD_AVATAR_END leaves the user alone for another person', () => {
      const state = {
        user: { id: 'person-1', has_avatar: false, avatarPath: '' }
      }

      store.mutations.UPLOAD_AVATAR_END(state, 'bot-1')
      expect(state.user).toMatchObject({ has_avatar: false, avatarPath: '' })

      store.mutations.UPLOAD_AVATAR_END(state, 'person-1')
      expect(state.user.has_avatar).toBe(true)
      expect(state.user.avatarPath).toMatch(
        /^\/api\/pictures\/thumbnails\/persons\/person-1\.png\?t=\d+$/
      )
    })

    test('USER_LOGOUT clears project roles', () => {
      const state = {
        user: { id: 'person-1' },
        isAuthenticated: true,
        projectRoles: { 'production-1': 'manager' }
      }
      store.mutations.USER_LOGOUT(state)
      expect(state.projectRoles).toEqual({})
    })

    // The asset list rebuilds its saved searches from the asset ones.
    test('SAVE_ASSET_SEARCH_END records the search among the asset ones', () => {
      const searchQuery = { id: 'filter-1', name: 'props', list_type: 'asset' }
      const state = { userFilters: {} }

      store.mutations.SAVE_ASSET_SEARCH_END(state, {
        searchQuery,
        production: { id: 'production-1' }
      })

      expect(state.userFilters).toEqual({
        asset: { 'production-1': [searchQuery] }
      })
    })

    // The Assets page lists the asset searches and groups of the user store.
    test('REMOVE_ASSET_SEARCH_END drops the search from the asset ones', () => {
      const kept = { id: 'filter-1', name: 'props' }
      const removed = { id: 'filter-2', name: 'chars' }
      const state = {
        userFilters: { asset: { 'production-1': [kept, removed] } }
      }
      const production = { id: 'production-1' }

      store.mutations.REMOVE_ASSET_SEARCH_END(state, {
        searchQuery: { id: 'filter-9', name: 'other' },
        production
      })
      store.mutations.REMOVE_ASSET_SEARCH_END(state, {
        searchQuery: removed,
        production
      })

      expect(state.userFilters.asset['production-1']).toEqual([kept])
    })

    test('records then drops an asset filter group among the asset ones', () => {
      const group = { id: 'group-1', name: 'Mine' }
      const state = { userFilterGroups: {} }
      const production = { id: 'production-1' }

      store.mutations.SAVE_ASSET_SEARCH_FILTER_GROUP_END(state, {
        filterGroup: group,
        production
      })
      store.mutations.SAVE_ASSET_SEARCH_FILTER_GROUP_END(state, {
        filterGroup: group,
        production
      })
      expect(state.userFilterGroups).toEqual({
        asset: { 'production-1': [group] }
      })

      store.mutations.REMOVE_ASSET_SEARCH_FILTER_GROUP_END(state, {
        filterGroup: group,
        production
      })
      expect(state.userFilterGroups.asset['production-1']).toEqual([])
    })

    // A group can come before the first search of its production, while
    // another production has searches of the same list.
    test('UPDATE_USER_FILTER_GROUP updates a group of a production without searches', () => {
      const search = { id: 'filter-1', name: 'wip', is_shared: false }
      const group = { id: 'group-1', name: 'Mine', is_shared: false }
      const state = {
        userFilters: { shot: { 'production-2': [search] } },
        userFilterGroups: { shot: { 'production-1': [group] } }
      }

      store.mutations.UPDATE_USER_FILTER_GROUP(state, {
        id: 'group-1',
        name: 'Ours',
        is_shared: true
      })

      expect(group).toMatchObject({ name: 'Ours', is_shared: true })
      expect(search.is_shared).toBe(false)
    })

    // As in Zou: a search left behind would leave its group empty for those
    // the group reaches now.
    describe('UPDATE_USER_FILTER_GROUP, departments of the searches', () => {
      const buildSearch = fields => ({
        id: 'filter-1',
        is_shared: true,
        search_filter_group_id: 'group-1',
        department_id: 'animation',
        ...fields
      })
      const updateGroup = (search, fields) => {
        const group = {
          id: 'group-1',
          is_shared: true,
          department_id: 'animation'
        }
        store.mutations.UPDATE_USER_FILTER_GROUP(
          {
            userFilters: { shot: { 'production-1': [search] } },
            userFilterGroups: { shot: { 'production-1': [group] } }
          },
          { id: 'group-1', is_shared: true, ...fields }
        )
      }

      test('moves a search on the former department of its group', () => {
        const search = buildSearch()

        updateGroup(search, { department_id: 'modeling' })

        expect(search.department_id).toBe('modeling')
      })

      test('takes a search out of the department with its group', () => {
        const search = buildSearch()

        updateGroup(search, { department_id: null })

        expect(search.department_id).toBeNull()
      })

      test('leaves a search on another department', () => {
        const search = buildSearch({ department_id: 'layout' })

        updateGroup(search, { department_id: null })

        expect(search.department_id).toBe('layout')
      })

      test('leaves a search of another group', () => {
        const search = buildSearch({ search_filter_group_id: 'group-2' })

        updateGroup(search, { department_id: null })

        expect(search.department_id).toBe('animation')
      })

      test('leaves a search when the group keeps its department', () => {
        const search = buildSearch()

        updateGroup(search, { name: 'Ours' })

        expect(search.department_id).toBe('animation')
      })
    })

    // NEW_TASK_COMMENT_END no longer rebuilds cache.doneIndex. That rebuild
    // is dead only because the done list comes from its own fetch: the same
    // task sits in both lists as two distinct objects, so commenting the todo
    // one cannot make the done index stale.
    test('NEW_TASK_COMMENT_END leaves the done list and its index alone', () => {
      const statuses = {
        wip: { id: 'status-wip', name: 'Work in progress', short_name: 'wip' },
        done: { id: 'status-done', name: 'Done', short_name: 'done' },
        retake: { id: 'status-retake', name: 'Retake', short_name: 'retake' }
      }
      Object.values(statuses).forEach(status =>
        taskStatusStore.cache.taskStatusMap.set(status.id, status)
      )
      const buildTask = status => ({
        id: 'task-1',
        entity_type_name: 'Asset',
        entity_name: 'Tree',
        entity_id: 'entity-1',
        project_id: 'production-1',
        project_name: 'Big Buck Bunny',
        full_entity_name: 'Asset / Tree',
        task_type_name: 'Modeling',
        task_status_id: status.id,
        task_status_short_name: status.short_name
      })

      const doneTask = buildTask(statuses.done)
      const state = {
        todos: [buildTask(statuses.wip)],
        displayedTodos: [],
        displayedDoneTasks: []
      }
      store.mutations.USER_LOAD_DONE_TASKS_END(state, [doneTask])

      store.mutations.NEW_TASK_COMMENT_END(state, {
        taskId: 'task-1',
        comment: { id: 'comment-1', task_status_id: statuses.retake.id }
      })

      expect(state.todos[0].task_status_short_name).toEqual('retake')
      expect(doneTask.task_status_short_name).toEqual('done')
      store.mutations.SET_TODOS_SEARCH(state, 'done')
      expect(state.displayedDoneTasks).toEqual([doneTask])
    })
  })

  // These pages list their searches straight from the user filters, through
  // the getters.
  describe.each([
    { page: 'All Tasks', type: 'AllTasks', listType: 'alltasks' },
    { page: 'Main Schedule', type: 'MainSchedule', listType: 'mainschedule' },
    { page: 'Team Schedule', type: 'TeamSchedule', listType: 'teamschedule' },
    { page: 'News Feed', type: 'NewsFeed', listType: 'newsfeed' },
    { page: 'Timesheets', type: 'Timesheets', listType: 'timesheets' },
    {
      page: 'Notifications',
      type: 'Notifications',
      listType: 'notifications'
    },
    { page: 'Bots', type: 'Bots', listType: 'bots' },
    { page: 'My Checks', type: 'MyChecks', listType: 'mychecks' },
    { page: 'Event Logs', type: 'EventLogs', listType: 'eventlogs' },
    { page: 'Login Logs', type: 'LoginLogs', listType: 'loginlogs' },
    {
      page: 'Concepts',
      type: 'Concepts',
      listType: 'concepts',
      productionId: 'production-1'
    },
    {
      page: 'Breakdown',
      type: 'BreakdownFilters',
      listType: 'breakdownfilters',
      productionId: 'production-1'
    },
    {
      page: 'Asset Type Stats',
      type: 'AssetTypeStats',
      listType: 'assettypestats',
      productionId: 'production-1'
    },
    { page: 'Asset Library', type: 'AssetLibrary', listType: 'assetlibrary' },
    {
      page: 'Sequence Stats',
      type: 'SequenceStats',
      listType: 'sequencestats',
      productionId: 'production-1'
    },
    {
      page: 'Episode Stats',
      type: 'EpisodeStats',
      listType: 'episodestats',
      productionId: 'production-1'
    },
    {
      page: 'Team',
      type: 'Team',
      listType: 'team',
      productionId: 'production-1'
    },
    {
      page: 'Quotas',
      type: 'Quotas',
      listType: 'quotas',
      productionId: 'production-1'
    },
    {
      page: 'Production Schedule',
      type: 'ProductionSchedule',
      listType: 'productionschedule',
      productionId: 'production-1'
    },
    {
      page: 'Production News Feed',
      type: 'ProductionNewsFeed',
      listType: 'newsfeed',
      productionId: 'production-1'
    }
  ])('$page searches', ({ type, listType, productionId = null }) => {
    const prefix = type.charAt(0).toLowerCase() + type.slice(1)
    // Zou files the searches under its production, if any under "all"
    const key = productionId || 'all'
    const rootGetters = { currentProduction: () => ({ id: 'production-1' }) }
    const late = {
      id: 'filter-1',
      name: 'Late',
      search_query: 'due_date=2026-11-30'
    }
    const mountStore = (userFilters = {}) =>
      createStore({
        getters: rootGetters,
        modules: {
          user: {
            state: { userFilters },
            getters: store.getters,
            mutations: store.mutations,
            actions: store.actions
          }
        }
      })

    afterEach(() => {
      vi.clearAllMocks()
    })

    test('lists the searches loaded with the context', () => {
      const realStore = mountStore()
      const queries = computed(() => realStore.getters[`${prefix}SearchQueries`])
      expect(queries.value).toEqual([])

      realStore.commit('LOAD_USER_FILTERS_END', { [listType]: { [key]: [late] } })

      expect(queries.value).toEqual([late])
    })

    test('saves a search under its production, if any', async () => {
      peopleApi.createFilter.mockResolvedValue(late)
      const realStore = mountStore()
      const queries = computed(() => realStore.getters[`${prefix}SearchQueries`])
      const searchFilter = { name: 'Late', search_query: late.search_query }

      await realStore.dispatch(`save${type}Search`, searchFilter)

      expect(peopleApi.createFilter).toHaveBeenCalledWith(
        listType,
        searchFilter,
        productionId,
        null
      )
      expect(queries.value).toEqual([late])
    })

    test('drops a removed search', async () => {
      peopleApi.removeFilter.mockResolvedValue()
      const kept = { ...late, id: 'filter-2', name: 'Mine' }
      const realStore = mountStore({ [listType]: { [key]: [late, kept] } })
      const queries = computed(() => realStore.getters[`${prefix}SearchQueries`])

      await realStore.dispatch(`remove${type}Search`, late)

      expect(peopleApi.removeFilter).toHaveBeenCalledWith(late)
      expect(queries.value).toEqual([kept])
    })

    test('saves a group under its production, if any', async () => {
      const group = { id: 'group-1', name: 'Mine', color: '#000' }
      peopleApi.createFilterGroup.mockResolvedValue(group)
      const realStore = createStore({
        getters: rootGetters,
        modules: {
          user: {
            state: { userFilters: {}, userFilterGroups: {} },
            getters: store.getters,
            mutations: store.mutations,
            actions: store.actions
          }
        }
      })
      const groups = computed(
        () => realStore.getters[`${prefix}SearchFilterGroups`]
      )
      expect(groups.value).toEqual([])

      await realStore.dispatch(`save${type}SearchFilterGroup`, {
        name: 'Mine',
        color: '#000',
        is_shared: false
      })

      expect(peopleApi.createFilterGroup).toHaveBeenCalledWith(
        listType,
        'Mine',
        '#000',
        productionId,
        false,
        undefined
      )
      expect(groups.value).toEqual([group])
    })

    test('drops a removed group', async () => {
      const group = { id: 'group-1', name: 'Mine' }
      peopleApi.removeFilterGroup.mockResolvedValue()
      const realStore = createStore({
        getters: rootGetters,
        modules: {
          user: {
            state: {
              userFilters: {},
              userFilterGroups: { [listType]: { [key]: [group] } }
            },
            getters: store.getters,
            mutations: store.mutations,
            actions: store.actions
          }
        }
      })
      const groups = computed(
        () => realStore.getters[`${prefix}SearchFilterGroups`]
      )

      await realStore.dispatch(`remove${type}SearchFilterGroup`, group)

      expect(peopleApi.removeFilterGroup).toHaveBeenCalledWith(group)
      expect(groups.value).toEqual([])
    })
  })

  describe('Actions', () => {
    afterEach(() => {
      vi.clearAllMocks()
    })

    describe('saveSearchPositions', () => {
      const row = (id, position) => ({ id, name: id, position })
      // a list of three rows, the second one already placed
      const context = list => {
        const rows = [row('a', null), row('b', 1), row('c', null)]
        const state = {
          userFilters: {},
          userFilterGroups: {},
          [list]: { shot: { 'production-1': rows } }
        }
        const commit = (type, payload) => store.mutations[type](state, payload)
        const positions = () => rows.map(({ id, position }) => [id, position])
        return { commit, positions, rows }
      }

      test('places the rows at once and saves the moved ones', async () => {
        let save
        peopleApi.updateFilter.mockReturnValue(
          new Promise(resolve => {
            save = resolve
          })
        )
        const { commit, positions, rows } = context('userFilters')
        const [a, b, c] = rows

        const saving = store.actions.saveSearchPositions(
          { commit },
          { rows: [c, b, a] }
        )

        expect(positions()).toEqual([
          ['a', 2],
          ['b', 1],
          ['c', 0]
        ])
        save()
        await saving
        // the position alone: a whole row would run the checks of an edit
        expect(peopleApi.updateFilter.mock.calls).toEqual([
          [{ id: 'c', position: 0 }],
          [{ id: 'a', position: 2 }]
        ])
        expect(peopleApi.updateFilterGroup).not.toHaveBeenCalled()
      })

      test('saves the groups as groups', async () => {
        peopleApi.updateFilterGroup.mockResolvedValue({})
        const { commit, positions, rows } = context('userFilterGroups')
        const [a, b, c] = rows

        await store.actions.saveSearchPositions(
          { commit },
          { rows: [b, a, c], isGroup: true }
        )

        expect(positions()).toEqual([
          ['a', 1],
          ['b', 0],
          ['c', 2]
        ])
        expect(peopleApi.updateFilterGroup).toHaveBeenCalledTimes(3)
        expect(peopleApi.updateFilter).not.toHaveBeenCalled()
      })

      test('puts the rows back when Zou refuses', async () => {
        const failure = new Error('Forbidden')
        peopleApi.updateFilter.mockRejectedValue(failure)
        const { commit, positions, rows } = context('userFilters')
        const [a, b, c] = rows

        await expect(
          store.actions.saveSearchPositions({ commit }, { rows: [c, b, a] })
        ).rejects.toBe(failure)

        expect(positions()).toEqual([
          ['a', null],
          ['b', 1],
          ['c', null]
        ])
      })

      // What the list shows is what Zou holds.
      test('puts back only the rows Zou refused', async () => {
        const failure = new Error('Forbidden')
        peopleApi.updateFilter.mockImplementation(({ id }) =>
          id === 'a' ? Promise.reject(failure) : Promise.resolve({})
        )
        const { commit, positions, rows } = context('userFilters')
        const [a, b, c] = rows

        await expect(
          store.actions.saveSearchPositions({ commit }, { rows: [c, b, a] })
        ).rejects.toBe(failure)

        expect(positions()).toEqual([
          ['a', null],
          ['b', 1],
          ['c', 0]
        ])
      })

      // The list loads again on a 404: a row deleted from another tab.
      // The rows c then a move, and their saves fail in that order.
      test.each([
        ['first', 'c'],
        ['last', 'a']
      ])(
        'fails on a 404 that comes %s rather than on another refusal',
        async (place, deletedId) => {
          const forbidden = Object.assign(new Error('Forbidden'), {
            status: 403
          })
          const notFound = Object.assign(new Error('Not Found'), {
            status: 404
          })
          peopleApi.updateFilter.mockImplementation(({ id }) =>
            Promise.reject(id === deletedId ? notFound : forbidden)
          )
          const { commit, rows } = context('userFilters')
          const [a, b, c] = rows

          await expect(
            store.actions.saveSearchPositions({ commit }, { rows: [c, b, a] })
          ).rejects.toBe(notFound)
        }
      )
    })

    describe('saveUserLocale', () => {
      const context = locale => {
        const state = { user: { id: 'person-1', locale, role: 'user' } }
        const commit = (type, form) => store.mutations[type](state, form)
        return { commit, state }
      }

      test('writes the language to the profile, and only that', async () => {
        peopleApi.updatePersonLocale.mockResolvedValue({})
        const { commit, state } = context('en_US')

        await store.actions.saveUserLocale({ commit, state }, 'fr_FR')

        expect(peopleApi.updatePersonLocale).toHaveBeenCalledExactlyOnceWith(
          'person-1',
          'fr_FR'
        )
        expect(state.user.locale).toBe('fr_FR')
      })

      // The people store updates its list through this id.
      test('names the person in the mutation', async () => {
        peopleApi.updatePersonLocale.mockResolvedValue({})
        const commit = vi.fn()
        const { state } = context('en_US')

        await store.actions.saveUserLocale({ commit, state }, 'fr_FR')

        expect(commit).toHaveBeenCalledExactlyOnceWith(
          'USER_SAVE_PROFILE_SUCCESS',
          { id: 'person-1', locale: 'fr_FR' }
        )
      })

      test('keeps the profile as it is when Zou refuses', async () => {
        const failure = new Error('Forbidden')
        peopleApi.updatePersonLocale.mockRejectedValue(failure)
        const { commit, state } = context('en_US')

        await expect(
          store.actions.saveUserLocale({ commit, state }, 'fr_FR')
        ).rejects.toBe(failure)

        expect(state.user.locale).toBe('en_US')
      })
    })

    // A 2xx response without a JSON body (proxy maintenance page) makes pget
    // resolve null; the actions must hand arrays to the forEach mutations.
    describe('loadDoneTasks', () => {
      test('commits an empty list when the API resolves null', async () => {
        peopleApi.loadDone.mockResolvedValue(null)
        const commit = vi.fn()

        const doneTasks = await store.actions.loadDoneTasks({ commit })

        expect(doneTasks).toEqual([])
        expect(commit).toHaveBeenCalledWith('USER_LOAD_DONE_TASKS_END', [])
        expect(commit).toHaveBeenCalledWith('REGISTER_USER_TASKS', {
          tasks: []
        })
      })

      test('passes the loaded tasks through', async () => {
        const tasks = [{ id: 'task-1' }]
        peopleApi.loadDone.mockResolvedValue(tasks)
        const commit = vi.fn()

        const doneTasks = await store.actions.loadDoneTasks({ commit })

        expect(doneTasks).toEqual(tasks)
        expect(commit).toHaveBeenCalledWith('USER_LOAD_DONE_TASKS_END', tasks)
      })
    })

    describe('unregisterFIDO', () => {
      test('sends the 2FA code, then drops the device', async () => {
        peopleApi.unregisterFIDO.mockResolvedValue({ success: true })
        const commit = vi.fn()

        await store.actions.unregisterFIDO(
          { commit },
          { deviceName: 'Yubikey', twoFactorPayload: { totp: '123456' } }
        )

        expect(peopleApi.unregisterFIDO).toHaveBeenCalledWith('Yubikey', {
          totp: '123456'
        })
        expect(commit).toHaveBeenCalledWith(
          'USER_UNREGISTER_FIDO_SUCCESS',
          'Yubikey'
        )
      })
    })

    // The 2FA code step and the setup of OTP via email both send codes: the
    // count of an address has to follow every one of them.
    describe('codes sent by email', () => {
      const context = () => ({
        commit: vi.fn(),
        state: { user: { email: 'ada@example.com' } }
      })

      test('sendEmailOTP counts the code sent to the address', async () => {
        peopleApi.sendEmailOTP.mockResolvedValue({ success: true })
        const { commit, state } = context()

        await store.actions.sendEmailOTP({ commit, state }, 'bob@example.com')

        expect(peopleApi.sendEmailOTP).toHaveBeenCalledWith('bob@example.com')
        expect(commit).toHaveBeenCalledWith(
          'USER_EMAIL_OTP_SENT',
          'bob@example.com'
        )
      })

      test('preEnableEmailOTP counts it for the address of the user', async () => {
        peopleApi.preEnableEmailOTP.mockResolvedValue({ success: true })
        const { commit, state } = context()

        await store.actions.preEnableEmailOTP({ commit, state })

        expect(commit).toHaveBeenCalledWith(
          'USER_EMAIL_OTP_SENT',
          'ada@example.com'
        )
      })

      test.each(['sendEmailOTP', 'preEnableEmailOTP'])(
        '%s counts no code when the request fails',
        async action => {
          peopleApi[action].mockRejectedValue(new Error('down'))
          const { commit, state } = context()

          await expect(
            store.actions[action]({ commit, state }, 'ada@example.com')
          ).rejects.toThrow('down')

          expect(commit).not.toHaveBeenCalled()
        }
      )

      // Zou stores the new code before it mails it: past the time limit, the
      // code of the earlier email may already be refused.
      test.each(['sendEmailOTP', 'preEnableEmailOTP'])(
        '%s counts the code of a request out of time',
        async action => {
          const timeout = Object.assign(new Error('timeout'), {
            isTimeout: true
          })
          peopleApi[action].mockRejectedValue(timeout)
          const { commit, state } = context()

          await expect(
            store.actions[action]({ commit, state }, 'ada@example.com')
          ).rejects.toBe(timeout)

          expect(commit).toHaveBeenCalledWith(
            'USER_EMAIL_OTP_SENT',
            'ada@example.com'
          )
        }
      )
    })

    // Zou asks for a factor already enabled before it adds a method.
    describe('2FA method setup', () => {
      const twoFactorPayload = { recovery_code: 'abcd' }
      const credential = {
        id: 'key',
        rawId: new Uint8Array([1]).buffer,
        type: 'public-key',
        response: { clientDataJSON: new Uint8Array([2]).buffer }
      }

      const user = { id: 'person-1' }
      const methods = [
        { action: 'enableTOTP', payload: { totp: '111111' }, sent: ['111111'] },
        {
          action: 'enableEmailOTP',
          payload: { otp: '222222' },
          sent: ['222222']
        },
        {
          action: 'registerFIDO',
          payload: { registrationResponse: credential, deviceName: 'Yubikey' },
          sent: [expect.objectContaining({ id: 'key' }), 'Yubikey']
        }
      ]

      const setUp = async ({ action, payload }) => {
        // The credential of a FIDO device is encoded with window.btoa.
        vi.stubGlobal('window', globalThis)
        peopleApi[action].mockResolvedValue(['recovery'])
        await store.actions[action](
          { commit: vi.fn(), state: { user } },
          { ...payload, twoFactorPayload }
        )
      }

      afterEach(() => {
        vi.unstubAllGlobals()
        vi.clearAllMocks()
      })

      test.each(methods)(
        '$action sends the code of an enabled factor',
        async method => {
          await setUp(method)

          expect(peopleApi[method.action]).toHaveBeenCalledWith(
            ...method.sent,
            twoFactorPayload
          )
        }
      )

      // Zou sends the session again, without the restriction of a mandatory
      // setup: the tabs waiting on that setup page can go on.
      test.each(methods)(
        '$action tells the other tabs of the session',
        async method => {
          await setUp(method)

          expect(auth.postLoginMessage).toHaveBeenCalledWith(user)
        }
      )
    })

    // Zou asks for the current password to change one's own email.
    describe('saveProfile', () => {
      const context = () => ({
        commit: vi.fn(),
        state: { user: { id: 'person-1' } }
      })

      test('sends the password and the 2FA code with a new email', async () => {
        peopleApi.updatePerson.mockResolvedValue({})
        const form = { email: 'new@example.com' }

        await store.actions.saveProfile(context(), {
          form,
          currentPassword: 'secret',
          twoFactorPayload: { totp: '123456' }
        })

        expect(peopleApi.updatePerson).toHaveBeenCalledWith(form, {
          current_password: 'secret',
          totp: '123456'
        })
      })

      test('sends no credentials with the rest of the profile', async () => {
        peopleApi.updatePerson.mockResolvedValue({})
        const form = { phone: '0102030405' }

        await store.actions.saveProfile(context(), { form })

        expect(peopleApi.updatePerson).toHaveBeenCalledWith(form, undefined)
      })

      // The form of the Profile page holds the fields it shows, not the id.
      test('sends the profile to the person of the user', async () => {
        let sentId = null
        peopleApi.updatePerson.mockImplementation(person => {
          sentId = person.id
          return Promise.resolve({})
        })

        await store.actions.saveProfile(context(), {
          form: { phone: '0102030405' }
        })

        expect(sentId).toBe('person-1')
      })
    })

    describe('loadUserTimeSpents', () => {
      test('commits an empty list when the API resolves null', async () => {
        peopleApi.loadTimeSpents.mockResolvedValue(null)
        const commit = vi.fn()

        await store.actions.loadUserTimeSpents(
          { commit },
          { date: '2026-08-06' }
        )

        expect(peopleApi.loadTimeSpents).toHaveBeenCalledWith('2026-08-06')
        expect(commit).toHaveBeenCalledWith('USER_LOAD_TIME_SPENTS_END', {
          date: '2026-08-06',
          timeSpents: []
        })
      })
    })

    // The timesheet steps from a day to the next faster than Zou answers
    describe('time spents of a day left since', () => {
      const deferred = () => {
        const handlers = {}
        const promise = new Promise(resolve => {
          handlers.resolve = resolve
        })
        return { promise, ...handlers }
      }
      const firstDayTime = { task_id: 'task-1', duration: 60 }
      const secondDayTime = { task_id: 'task-2', duration: 120 }
      const timeSpentCommits = commit =>
        commit.mock.calls.filter(
          ([type]) => type === 'USER_LOAD_TIME_SPENTS_END'
        )

      afterEach(() => {
        peopleApi.loadTimeSpents.mockReset()
        peopleApi.loadTodos.mockReset()
      })

      test('keeps the time spents of the day asked last', async () => {
        const firstDay = deferred()
        peopleApi.loadTimeSpents
          .mockReturnValueOnce(firstDay.promise)
          .mockResolvedValueOnce([secondDayTime])
        const commit = vi.fn()

        const firstLoad = store.actions.loadUserTimeSpents(
          { commit },
          { date: '2026-08-04' }
        )
        await store.actions.loadUserTimeSpents(
          { commit },
          { date: '2026-08-05' }
        )
        firstDay.resolve([firstDayTime])
        await firstLoad

        expect(timeSpentCommits(commit)).toEqual([
          [
            'USER_LOAD_TIME_SPENTS_END',
            { date: '2026-08-05', timeSpents: [secondDayTime] }
          ]
        ])
      })

      test('keeps the tasks but not the time spents of a day left meanwhile', async () => {
        const todos = deferred()
        peopleApi.loadTodos.mockReturnValueOnce(todos.promise)
        peopleApi.loadTimeSpents.mockImplementation(async date =>
          date === '2026-08-04' ? [firstDayTime] : [secondDayTime]
        )
        const commit = vi.fn()
        const context = {
          commit,
          rootGetters: { taskTypeMap: new Map(), userFilters: {} },
          state: { todos: [] }
        }

        const todoLoad = store.actions.loadTodos(context, {
          date: '2026-08-04',
          forced: true
        })
        await store.actions.loadUserTimeSpents(
          { commit },
          { date: '2026-08-05' }
        )
        todos.resolve([{ id: 'task-1' }])
        await todoLoad

        expect(commit).toHaveBeenCalledWith('USER_LOAD_TODOS_END', {
          tasks: [{ id: 'task-1' }],
          userFilters: {},
          taskTypeMap: new Map()
        })
        expect(timeSpentCommits(commit)).toEqual([
          [
            'USER_LOAD_TIME_SPENTS_END',
            { date: '2026-08-05', timeSpents: [secondDayTime] }
          ]
        ])
      })

      // The page read another day on an earlier visit
      test('reads the time spents of the day along with the tasks', async () => {
        peopleApi.loadTodos.mockResolvedValue([])
        peopleApi.loadTimeSpents.mockImplementation(async date =>
          date === '2026-08-04' ? [firstDayTime] : [secondDayTime]
        )
        const commit = vi.fn()
        const context = {
          commit,
          rootGetters: { taskTypeMap: new Map(), userFilters: {} },
          state: { todos: [] }
        }

        await store.actions.loadUserTimeSpents(
          { commit },
          { date: '2026-08-04' }
        )
        await store.actions.loadTodos(context, { date: '2026-08-05' })

        expect(timeSpentCommits(commit)).toEqual([
          [
            'USER_LOAD_TIME_SPENTS_END',
            { date: '2026-08-04', timeSpents: [firstDayTime] }
          ],
          [
            'USER_LOAD_TIME_SPENTS_END',
            { date: '2026-08-05', timeSpents: [secondDayTime] }
          ]
        ])
      })
    })

    describe('loadTasksToCheck', () => {
      test('requests page 1 by default and commits the page data', async () => {
        const result = {
          data: [{ id: 'task-1' }],
          stats: { total: 1 },
          page: 1,
          limit: 100,
          is_more: false
        }
        peopleApi.loadTasksToCheck.mockResolvedValue(result)
        const commit = vi.fn()

        const returned = await store.actions.loadTasksToCheck(
          { commit },
          { project_id: 'project-1' }
        )

        expect(peopleApi.loadTasksToCheck).toHaveBeenCalledWith({
          project_id: 'project-1',
          page: 1
        })
        expect(returned).toBe(result)
        expect(commit).toHaveBeenCalledWith('REGISTER_USER_TASKS', {
          tasks: result.data
        })
      })

      test('commits an empty page when the API resolves null', async () => {
        peopleApi.loadTasksToCheck.mockResolvedValue(null)
        const commit = vi.fn()

        const result = await store.actions.loadTasksToCheck({ commit })

        expect(result.data).toEqual([])
        expect(result.is_more).toBe(false)
        expect(commit).toHaveBeenCalledWith('REGISTER_USER_TASKS', {
          tasks: []
        })
      })
    })
  })
})
