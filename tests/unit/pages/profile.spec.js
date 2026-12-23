import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { createStore } from 'vuex'

import i18n, { loadLocaleMessages } from '@/lib/i18n'
import lang from '@/lib/lang'
import { localeLoaders } from '@/locales'

import Profile from '@/components/pages/Profile.vue'
import Card from '@/components/widgets/Card.vue'
import TextField from '@/components/widgets/TextField.vue'
import TwoFactorAuthentication from '@/components/widgets/TwoFactorAuthentication.vue'

import { mountWithI18n, shallowMountWithI18n } from '../fixtures/i18n'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

// A page left mounted renders again on each locale change of a later test.
enableAutoUnmount(afterEach)

const INFO_CARD = 0
const NOTIFICATIONS_CARD = 1
const PASSWORD_CARD = 2

const mountProfile = (saveProfile = vi.fn(), userFields = {}) => {
  const store = createStore({
    getters: {
      changePassword: () => ({ isValid: true }),
      user: () => ({
        id: 'user-1',
        full_name: 'Ada Test',
        locale: 'en_US',
        ...userFields
      })
    },
    actions: { saveProfile }
  })
  return mountWithI18n(Profile, {
    global: {
      plugins: [store],
      stubs: {
        ChangeAvatarModal: true,
        PeopleAvatar: true,
        TwoFactorAuthenticationSetup: true
      }
    }
  })
}

const tryLanguage = async (wrapper, label) => {
  const list = wrapper
    .findAll('select')
    .find(select => select.find('option[value="French (Français)"]').exists())
  await list.setValue(label)
  await flushPromises()
}

const tryFrench = wrapper => tryLanguage(wrapper, 'French (Français)')

const saveCard = async (wrapper, card) => {
  await wrapper.findAll('.save-button')[card].trigger('click')
  await flushPromises()
}

describe('pages/Profile', () => {
  describe('language', () => {
    let wrapper = null

    // Loaded ahead, so that applying them only takes a promise flush.
    beforeAll(() =>
      Promise.all([loadLocaleMessages('fr'), loadLocaleMessages('de')])
    )

    beforeEach(() => lang.setLocale('en_US'))

    afterEach(async () => {
      wrapper = null
      await lang.setLocale('en_US')
      localStorage.removeItem('locale')
    })

    test('lays its header and its cards in the panel of the layout', () => {
      wrapper = mountProfile()

      expect(wrapper.classes()).toContain('panel-layout')
      expect(wrapper.find('.list-panel .profile-header').exists()).toBe(true)
      expect(wrapper.findAll('.list-panel .card')).toHaveLength(
        wrapper.findAll('.card').length
      )
      expect(wrapper.findAll('.card').length).toBeGreaterThan(0)
    })

    test('shows a language tried in the list without remembering it', async () => {
      wrapper = mountProfile()

      await tryFrench(wrapper)

      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem('locale')).toBe('en_US')
    })

    test.each([
      ['info', INFO_CARD],
      ['notifications', NOTIFICATIONS_CARD]
    ])('remembers it once saved from the %s card', async (_, card) => {
      wrapper = mountProfile()
      await tryFrench(wrapper)

      await saveCard(wrapper, card)

      expect(i18n.global.locale.value).toBe('fr')
      expect(localStorage.getItem('locale')).toBe('fr_FR')
    })

    test('does not remember it when the save fails', async () => {
      const saveProfile = vi.fn().mockRejectedValue(new Error('refused'))
      wrapper = mountProfile(saveProfile)
      await tryFrench(wrapper)

      await saveCard(wrapper, INFO_CARD)

      expect(saveProfile).toHaveBeenCalled()
      expect(wrapper.find('.card .error').exists()).toBe(true)
      expect(localStorage.getItem('locale')).toBe('en_US')
    })

    test('keeps the language sent, not one tried during the save', async () => {
      let answer = null
      const saveProfile = vi.fn(
        () =>
          new Promise(resolve => {
            answer = resolve
          })
      )
      wrapper = mountProfile(saveProfile)
      await tryFrench(wrapper)
      await wrapper.findAll('.save-button')[INFO_CARD].trigger('click')

      await tryLanguage(wrapper, 'German (Deutsch)')
      answer()
      await flushPromises()

      expect(i18n.global.locale.value).toBe('de')
      expect(saveProfile.mock.calls[0][1].form.locale).toBe('fr_FR')
      expect(localStorage.getItem('locale')).toBe('fr_FR')
    })
  })

  // Zou asks for the current password to change one's own email, and for a
  // 2FA code when the account has a method enabled.
  describe('email', () => {
    const EMAIL = 'people.fields.email'
    const CURRENT_PASSWORD = 'people.fields.old_password'

    const mountPage = (user = {}, saveProfile = vi.fn()) => {
      const store = createStore({
        getters: {
          changePassword: () => ({ isValid: true }),
          user: () => ({
            id: 'person-1',
            email: 'ada@example.com',
            preferred_two_factor_authentication: null,
            ...user
          })
        },
        actions: { saveProfile }
      })
      const wrapper = shallowMountWithI18n(Profile, {
        global: {
          plugins: [store],
          renderStubDefaultSlot: true,
          stubs: { PanelLayout: false }
        }
      })
      return { wrapper, saveProfile }
    }

    const findFields = (wrapper, label) =>
      wrapper
        .findAllComponents(TextField)
        .filter(field => field.props('label') === i18n.global.t(label))

    const type = (wrapper, label, value) =>
      findFields(wrapper, label)[0].vm.$emit('update:modelValue', value)

    const save = (wrapper, card) =>
      wrapper.findAllComponents(Card)[card].vm.$emit('save')

    test('asks for the current password once the email is edited', async () => {
      const { wrapper, saveProfile } = mountPage()
      // The password card has a current password field of its own.
      expect(findFields(wrapper, CURRENT_PASSWORD)).toHaveLength(1)

      await type(wrapper, EMAIL, 'new@example.com')
      expect(findFields(wrapper, CURRENT_PASSWORD)).toHaveLength(2)
      await type(wrapper, CURRENT_PASSWORD, 'secret')
      await save(wrapper, INFO_CARD)
      await flushPromises()

      expect(saveProfile.mock.calls[0][1]).toEqual({
        form: expect.objectContaining({ email: 'new@example.com' }),
        currentPassword: 'secret',
        twoFactorPayload: undefined
      })
    })

    test('asks for a 2FA code too when a method is enabled', async () => {
      const { wrapper, saveProfile } = mountPage({ totp_enabled: true })
      await type(wrapper, EMAIL, 'new@example.com')
      await type(wrapper, CURRENT_PASSWORD, 'secret')

      await save(wrapper, INFO_CARD)

      expect(saveProfile).not.toHaveBeenCalled()
      const codeCheck = wrapper.findComponent(TwoFactorAuthentication)
      expect(codeCheck.props('twoFasEnabled')).toEqual([
        'totp',
        'recovery_code'
      ])

      codeCheck.vm.$emit('validate', { totp: '123456' })
      await flushPromises()

      expect(saveProfile.mock.calls[0][1]).toMatchObject({
        currentPassword: 'secret',
        twoFactorPayload: { totp: '123456' }
      })
      expect(wrapper.findComponent(TwoFactorAuthentication).exists()).toBe(
        false
      )
    })

    // Only a code accepted by Zou closed the 2FA prompt of an email change.
    describe('its 2FA prompt', () => {
      const findCancel = wrapper =>
        wrapper
          .findAll('button')
          .find(button => button.text() === i18n.global.t('main.cancel'))

      const openPrompt = async saveProfile => {
        const page = mountPage({ totp_enabled: true }, saveProfile)
        await type(page.wrapper, EMAIL, 'new@example.com')
        await save(page.wrapper, INFO_CARD)
        return page
      }

      test('closes on Cancel and saves nothing', async () => {
        const { wrapper, saveProfile } = await openPrompt()

        await findCancel(wrapper).trigger('click')

        expect(wrapper.findComponent(TwoFactorAuthentication).exists()).toBe(
          false
        )
        expect(saveProfile).not.toHaveBeenCalled()
      })

      test('closes once the saved email is put back', async () => {
        const { wrapper } = await openPrompt()

        await type(wrapper, EMAIL, 'ada@example.com')
        await flushPromises()

        expect(wrapper.findComponent(TwoFactorAuthentication).exists()).toBe(
          false
        )
      })

      test('stays open while its code is checked', async () => {
        const { wrapper } = await openPrompt(() => new Promise(() => {}))

        wrapper
          .findComponent(TwoFactorAuthentication)
          .vm.$emit('validate', { totp: '123456' })
        await flushPromises()
        // Closed now, it would show Zou's late answer at its next opening.
        await type(wrapper, EMAIL, 'ada@example.com')
        await flushPromises()

        expect(findCancel(wrapper).element.disabled).toBe(true)
        expect(wrapper.findComponent(TwoFactorAuthentication).exists()).toBe(
          true
        )
      })

      test('closes after a refused code once the saved email is back', async () => {
        let refuse = null
        const { wrapper } = await openPrompt(
          () =>
            new Promise((resolve, reject) => {
              refuse = () => reject({ body: { data: { wrong_OTP: true } } })
            })
        )
        wrapper
          .findComponent(TwoFactorAuthentication)
          .vm.$emit('validate', { totp: '123456' })
        await flushPromises()
        await type(wrapper, EMAIL, 'ada@example.com')
        await flushPromises()

        refuse()
        await flushPromises()

        expect(wrapper.findComponent(TwoFactorAuthentication).exists()).toBe(
          false
        )
      })
    })

    test('tells when the email is refused', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const refused = vi.fn(() => Promise.reject({ body: {} }))
      const { wrapper } = mountPage({}, refused)
      await type(wrapper, EMAIL, 'new@example.com')

      await save(wrapper, INFO_CARD)
      await flushPromises()

      expect(wrapper.findAllComponents(Card)[INFO_CARD].props('error')).toBe(
        i18n.global.t('profile.save.error_email')
      )
    })

    // Zou names the cause in English only, in the message of its 400.
    test.each([
      [
        'a domain that takes no email',
        { message: 'The domain name example.com does not accept email.' },
        'people.email_domain_error'
      ],
      [
        'a domain that does not exist',
        { message: 'The domain name gmial.com does not exist.' },
        'people.email_domain_error'
      ],
      [
        'a reserved name',
        {
          message:
            'The part after the @-sign is a special-use or reserved name ' +
            'that cannot be used with email.'
        },
        'people.email_domain_error'
      ],
      [
        'an unknown top-level domain',
        {
          message:
            'The part after the @-sign is not valid. It is not within a ' +
            'valid top-level domain.'
        },
        'people.email_domain_error'
      ],
      [
        'a domain without a dot',
        {
          message:
            'The part after the @-sign is not valid. It should have a period.'
        },
        'people.email_domain_error'
      ],
      [
        'an address without an @-sign',
        { message: 'An email address must have an @-sign.' },
        'playlists.share_modal.invite_invalid_email'
      ],
      [
        'two periods in a row',
        { message: 'An email address cannot have two periods in a row.' },
        'playlists.share_modal.invite_invalid_email'
      ],
      [
        'a second @-sign',
        {
          message:
            "The part after the @-sign contains invalid characters: '@'."
        },
        'playlists.share_modal.invite_invalid_email'
      ],
      [
        'a pasted display name',
        {
          message:
            "The display name contains invalid characters when not quoted: ','."
        },
        'playlists.share_modal.invite_invalid_email'
      ],
      [
        'a character after a quote',
        { message: "Extra character(s) found after close quote: 'b'" },
        'playlists.share_modal.invite_invalid_email'
      ],
      [
        'a DNS fault of the server',
        {
          message:
            'There was an error while checking if the domain name in the ' +
            'email address is deliverable: The DNS query name is too long ' +
            'after DNAME substitution.'
        },
        'profile.save.error'
      ],
      [
        'an address in use',
        { message: 'Email already in use.' },
        'people.email_exist_error'
      ],
      [
        'too many failed attempts',
        {
          message: 'Too many failed login attempts.',
          data: { too_many_failed_login_attemps: true }
        },
        'login.too_many_failed_login_attemps'
      ],
      [
        'a wrong password',
        { message: 'Current password is wrong.' },
        'profile.save.error_email'
      ],
      [
        'a missing password',
        { message: 'Validation error.' },
        'profile.save.error_email'
      ]
    ])('tells the email is refused for %s', async (_, body, key) => {
      const refused = vi.fn(() => Promise.reject({ body }))
      const { wrapper } = mountPage({}, refused)
      await type(wrapper, EMAIL, 'new@example.com')

      await save(wrapper, INFO_CARD)
      await flushPromises()

      expect(wrapper.findAllComponents(Card)[INFO_CARD].props('error')).toBe(
        i18n.global.t(key)
      )
    })

    test('clears a refusal once the email is saved', async () => {
      const answers = [
        () => Promise.reject({ body: { message: 'Email already in use.' } }),
        () => Promise.resolve()
      ]
      const saveProfile = vi.fn(() => answers.shift()())
      const { wrapper } = mountPage({}, saveProfile)
      await type(wrapper, EMAIL, 'new@example.com')
      await save(wrapper, INFO_CARD)
      await flushPromises()

      await type(wrapper, EMAIL, 'other@example.com')
      await save(wrapper, INFO_CARD)
      await flushPromises()

      expect(wrapper.findAllComponents(Card)[INFO_CARD].props('error')).toBe(
        ''
      )
    })

    test('clears a refusal when the 2FA prompt opens again', async () => {
      const refused = vi.fn(() =>
        Promise.reject({ body: { message: 'Email already in use.' } })
      )
      const { wrapper } = mountPage({ totp_enabled: true }, refused)
      await type(wrapper, EMAIL, 'new@example.com')
      await save(wrapper, INFO_CARD)
      wrapper
        .findComponent(TwoFactorAuthentication)
        .vm.$emit('validate', { totp: '123456' })
      await flushPromises()

      await type(wrapper, EMAIL, 'other@example.com')
      await save(wrapper, INFO_CARD)

      expect(refused).toHaveBeenCalledTimes(1)
      expect(wrapper.findAllComponents(Card)[INFO_CARD].props('error')).toBe(
        ''
      )
    })

    test('tells why the last save of the card failed', async () => {
      const refusals = [{ message: 'Email already in use.' }, {}]
      const refused = vi.fn(() => Promise.reject({ body: refusals.shift() }))
      const { wrapper } = mountPage({}, refused)
      await type(wrapper, EMAIL, 'new@example.com')
      await save(wrapper, INFO_CARD)
      await flushPromises()
      await type(wrapper, EMAIL, 'ada@example.com')
      await save(wrapper, INFO_CARD)
      await flushPromises()

      await type(wrapper, EMAIL, 'other@example.com')

      expect(wrapper.findAllComponents(Card)[INFO_CARD].props('error')).toBe(
        i18n.global.t('profile.save.error')
      )
    })

    test('keeps the email refusal when the other card fails', async () => {
      const refusals = [
        { message: 'The domain name example.com does not accept email.' },
        {}
      ]
      const refused = vi.fn(() => Promise.reject({ body: refusals.shift() }))
      const { wrapper } = mountPage({}, refused)
      await type(wrapper, EMAIL, 'new@example.com')
      await save(wrapper, INFO_CARD)
      await flushPromises()

      await save(wrapper, NOTIFICATIONS_CARD)
      await flushPromises()

      expect(wrapper.findAllComponents(Card)[INFO_CARD].props('error')).toBe(
        i18n.global.t('people.email_domain_error')
      )
    })

    // The store updates the user in place, as the user module does: the
    // form follows a user loaded again, not its own save.
    test('keeps an unsaved email when the other card is saved', async () => {
      const store = createStore({
        state: { user: { id: 'person-1', email: 'ada@example.com' } },
        getters: {
          changePassword: () => ({ isValid: true }),
          user: state => state.user
        },
        mutations: {
          save(state, form) {
            Object.assign(state.user, form)
          }
        },
        actions: {
          saveProfile: ({ commit }, { form }) => commit('save', form)
        }
      })
      const wrapper = shallowMountWithI18n(Profile, {
        global: {
          plugins: [store],
          renderStubDefaultSlot: true,
          stubs: { PanelLayout: false }
        }
      })
      await type(wrapper, EMAIL, 'new@example.com')

      await save(wrapper, NOTIFICATIONS_CARD)
      await flushPromises()

      expect(store.state.user.email).toBe('ada@example.com')
      expect(findFields(wrapper, EMAIL)[0].props('modelValue')).toBe(
        'new@example.com'
      )
    })

    test('leaves the email out of the notification settings', async () => {
      const { wrapper, saveProfile } = mountPage()
      await type(wrapper, EMAIL, 'new@example.com')

      await save(wrapper, NOTIFICATIONS_CARD)
      await flushPromises()

      expect(saveProfile.mock.calls[0][1]).toMatchObject({
        form: { email: 'ada@example.com' },
        currentPassword: undefined
      })
    })
  })

  // Password managers file a changed password under the username of its
  // form, which the password card does not show.
  describe('password', () => {
    test('names the account in a hidden field', () => {
      const store = createStore({
        getters: {
          changePassword: () => ({ isValid: true }),
          user: () => ({ id: 'person-1', email: 'ada@example.com' })
        }
      })
      const wrapper = shallowMountWithI18n(Profile, {
        global: {
          plugins: [store],
          renderStubDefaultSlot: true,
          stubs: { PanelLayout: false }
        }
      })

      const card = wrapper.findAllComponents(Card)[PASSWORD_CARD]
      const username = card.find('input[autocomplete="username"]')
      expect(username.element.value).toBe('ada@example.com')
      expect(username.element.hidden).toBe(true)
    })
  })

  // A save puts what it sent back in the user: a copy of the whole user
  // brought back a 2FA method turned off since the page opened.
  describe('saved fields', () => {
    test('sends the fields of the profile only', async () => {
      const saveProfile = vi.fn()
      const store = createStore({
        getters: {
          changePassword: () => ({ isValid: true }),
          user: () => ({
            id: 'person-1',
            first_name: 'Ada',
            email: 'ada@example.com',
            phone: '0601020304',
            role: 'admin',
            departments: ['department-1'],
            daily_salary: 300,
            totp_enabled: true,
            fido_devices: ['Yubikey'],
            preferred_two_factor_authentication: 'totp'
          })
        },
        actions: { saveProfile }
      })
      const wrapper = shallowMountWithI18n(Profile, {
        global: {
          plugins: [store],
          renderStubDefaultSlot: true,
          stubs: { PanelLayout: false }
        }
      })

      wrapper.findAllComponents(Card)[INFO_CARD].vm.$emit('save')
      await flushPromises()

      const { form } = saveProfile.mock.calls[0][1]
      // The user has no time zone: the form keeps its default.
      expect(form).toMatchObject({
        first_name: 'Ada',
        email: 'ada@example.com',
        phone: '0601020304',
        timezone: 'Europe/Paris'
      })
      expect(Object.keys(form).sort()).toEqual([
        'country',
        'display_date_format',
        'email',
        'first_day_of_week',
        'first_name',
        'last_name',
        'locale',
        'notifications_discord_enabled',
        'notifications_discord_userid',
        'notifications_enabled',
        'notifications_mattermost_enabled',
        'notifications_mattermost_userid',
        'notifications_slack_enabled',
        'notifications_slack_userid',
        'phone',
        'timezone',
        'use_12_hour_clock'
      ])
    })
  })

  // The user can change in another session: a reload merges it in place.
  describe('changes made elsewhere', () => {
    const CURRENT_PASSWORD = 'people.fields.old_password'
    const FIRST_NAME = 'people.fields.first_name'
    const PHONE = 'people.fields.phone'
    const SLACK_USER = 'profile.notifications_slack_user'

    const mountWithUser = (saveProfile = vi.fn(), user = {}) => {
      const store = createStore({
        state: {
          user: {
            id: 'person-1',
            first_name: 'Ada',
            email: 'ada@example.com',
            phone: '0601020304',
            preferred_two_factor_authentication: null,
            ...user
          }
        },
        getters: {
          changePassword: () => ({ isValid: true }),
          user: state => state.user
        },
        mutations: {
          RELOAD_USER: (state, changes) => Object.assign(state.user, changes)
        },
        actions: { saveProfile }
      })
      const wrapper = shallowMountWithI18n(Profile, {
        global: {
          plugins: [store],
          renderStubDefaultSlot: true,
          stubs: { PanelLayout: false }
        }
      })
      return { store, wrapper, saveProfile }
    }

    const fields = (wrapper, label) =>
      wrapper
        .findAllComponents(TextField)
        .filter(field => field.props('label') === i18n.global.t(label))

    const saveInfo = async wrapper => {
      wrapper.findAllComponents(Card)[INFO_CARD].vm.$emit('save')
      await flushPromises()
    }

    // The old email read as one typed: the page asked for the password,
    // and a save sent the old email back.
    test('takes an email changed elsewhere', async () => {
      const { store, wrapper, saveProfile } = mountWithUser()

      store.commit('RELOAD_USER', { email: 'new@example.com' })
      await flushPromises()

      // The password card has a current password field of its own.
      expect(fields(wrapper, CURRENT_PASSWORD)).toHaveLength(1)
      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[0][1]).toMatchObject({
        form: { email: 'new@example.com' },
        currentPassword: undefined
      })
    })

    test('keeps a field being edited', async () => {
      const { store, wrapper, saveProfile } = mountWithUser()
      await fields(wrapper, PHONE)[0].vm.$emit('update:modelValue', '0700')

      store.commit('RELOAD_USER', { first_name: 'Adele', phone: '0611' })
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[0][1].form).toMatchObject({
        first_name: 'Adele',
        phone: '0700'
      })
    })

    // The save puts the saved value back in the user once it is over: a field
    // put back to its old value meanwhile is being edited too.
    test('keeps a field put back during a save', async () => {
      let finishSave = null
      const saveProfile = vi.fn().mockImplementationOnce(
        ({ commit }, { form }) =>
          new Promise(resolve => {
            finishSave = () => {
              commit('RELOAD_USER', { first_name: form.first_name })
              resolve()
            }
          })
      )
      const { wrapper } = mountWithUser(saveProfile)
      const typeFirstName = value =>
        fields(wrapper, FIRST_NAME)[0].vm.$emit('update:modelValue', value)

      await typeFirstName('Ava')
      wrapper.findAllComponents(Card)[INFO_CARD].vm.$emit('save')
      await flushPromises()
      await typeFirstName('Ada')
      finishSave()
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[1][1].form.first_name).toBe('Ada')
    })

    // Zou can send a boolean or the date format as null.
    test('takes a value set elsewhere over an empty one', async () => {
      const { store, wrapper, saveProfile } = mountWithUser(vi.fn(), {
        notifications_enabled: null,
        display_date_format: null
      })

      store.commit('RELOAD_USER', {
        notifications_enabled: true,
        display_date_format: 'DD/MM/YYYY'
      })
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[0][1].form).toMatchObject({
        notifications_enabled: true,
        display_date_format: 'DD/MM/YYYY'
      })
    })

    // A refused save puts nothing back in the user: the changes made
    // elsewhere during it were left out of the form.
    test('takes a change made elsewhere during a failed save', async () => {
      let failSave = null
      const saveProfile = vi.fn().mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            failSave = reject
          })
      )
      const { store, wrapper } = mountWithUser(saveProfile)
      await fields(wrapper, FIRST_NAME)[0].vm.$emit('update:modelValue', 'Ava')

      wrapper.findAllComponents(Card)[INFO_CARD].vm.$emit('save')
      await flushPromises()
      store.commit('RELOAD_USER', { email: 'new@example.com', phone: '0611' })
      await flushPromises()
      failSave(new Error('Request has been terminated'))
      await flushPromises()

      // The password card has a current password field of its own.
      expect(fields(wrapper, CURRENT_PASSWORD)).toHaveLength(1)
      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[1][1].form).toMatchObject({
        first_name: 'Ava',
        email: 'new@example.com',
        phone: '0611'
      })
    })

    // A cleared field holds '' where the user has null.
    test('takes a value set elsewhere over a field typed then cleared', async () => {
      const { store, wrapper, saveProfile } = mountWithUser(vi.fn(), {
        phone: null
      })
      await fields(wrapper, PHONE)[0].vm.$emit('update:modelValue', '0')
      await fields(wrapper, PHONE)[0].vm.$emit('update:modelValue', '')

      store.commit('RELOAD_USER', { phone: '0611' })
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[0][1].form.phone).toBe('0611')
    })

    test('takes a change made elsewhere during a failed save over a field typed then cleared', async () => {
      let failSave = null
      const saveProfile = vi.fn().mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            failSave = reject
          })
      )
      const { store, wrapper } = mountWithUser(saveProfile, { phone: null })
      await fields(wrapper, PHONE)[0].vm.$emit('update:modelValue', '0')
      await fields(wrapper, PHONE)[0].vm.$emit('update:modelValue', '')

      wrapper.findAllComponents(Card)[INFO_CARD].vm.$emit('save')
      await flushPromises()
      store.commit('RELOAD_USER', { phone: '0611' })
      await flushPromises()
      failSave(new Error('Request has been terminated'))
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[1][1].form.phone).toBe('0611')
    })

    // Zou can send a boolean or the date format as null. This user also lacks
    // the Discord id field: the form keeps its own value.
    test('takes a toggle and a date format changed elsewhere during a failed save', async () => {
      let failSave = null
      const saveProfile = vi.fn().mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            failSave = reject
          })
      )
      const { store, wrapper } = mountWithUser(saveProfile, {
        notifications_enabled: null,
        display_date_format: null
      })

      wrapper.findAllComponents(Card)[INFO_CARD].vm.$emit('save')
      await flushPromises()
      store.commit('RELOAD_USER', {
        notifications_enabled: true,
        display_date_format: 'DD/MM/YYYY'
      })
      await flushPromises()
      failSave(new Error('Request has been terminated'))
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[1][1].form).toMatchObject({
        notifications_enabled: true,
        display_date_format: 'DD/MM/YYYY',
        notifications_discord_userid: ''
      })
    })

    test('takes a toggle and a date format emptied elsewhere during a failed save of the notifications', async () => {
      let failSave = null
      const saveProfile = vi.fn().mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            failSave = reject
          })
      )
      const { store, wrapper } = mountWithUser(saveProfile, {
        notifications_enabled: true,
        display_date_format: 'DD/MM/YYYY'
      })
      const saveNotifications = async () => {
        wrapper.findAllComponents(Card)[NOTIFICATIONS_CARD].vm.$emit('save')
        await flushPromises()
      }

      await saveNotifications()
      store.commit('RELOAD_USER', {
        notifications_enabled: null,
        display_date_format: null
      })
      await flushPromises()
      failSave(new Error('Request has been terminated'))
      await flushPromises()

      await saveNotifications()
      expect(saveProfile.mock.calls[1][1].form).toMatchObject({
        notifications_enabled: false,
        display_date_format: 'YYYY-MM-DD'
      })
    })

    test('keeps the value of a field the user does not have', async () => {
      const { store, wrapper, saveProfile } = mountWithUser()

      store.commit('RELOAD_USER', { first_name: 'Adele' })
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[0][1].form).toMatchObject({
        first_name: 'Adele',
        notifications_discord_userid: ''
      })
    })

    test('keeps a notification field put back during a save', async () => {
      let finishSave = null
      const saveProfile = vi.fn().mockImplementationOnce(
        ({ commit }, { form }) =>
          new Promise(resolve => {
            finishSave = () => {
              commit('RELOAD_USER', {
                notifications_slack_userid: form.notifications_slack_userid
              })
              resolve()
            }
          })
      )
      const { wrapper } = mountWithUser(saveProfile, {
        notifications_slack_enabled: true,
        notifications_slack_userid: 'U0'
      })
      const typeSlackUser = value =>
        fields(wrapper, SLACK_USER)[0].vm.$emit('update:modelValue', value)
      const saveNotifications = async () => {
        wrapper.findAllComponents(Card)[NOTIFICATIONS_CARD].vm.$emit('save')
        await flushPromises()
      }

      await typeSlackUser('U1')
      await saveNotifications()
      await typeSlackUser('U0')
      finishSave()
      await flushPromises()

      await saveNotifications()
      expect(saveProfile.mock.calls[1][1].form.notifications_slack_userid).toBe(
        'U0'
      )
    })

    test('takes an empty value set elsewhere as the form shows it', async () => {
      const { store, wrapper, saveProfile } = mountWithUser(vi.fn(), {
        notifications_enabled: true,
        display_date_format: 'DD/MM/YYYY'
      })

      store.commit('RELOAD_USER', {
        notifications_enabled: null,
        display_date_format: null
      })
      await flushPromises()

      await saveInfo(wrapper)
      expect(saveProfile.mock.calls[0][1].form).toMatchObject({
        notifications_enabled: false,
        display_date_format: 'YYYY-MM-DD'
      })
    })
  })

  describe('first day of the week', () => {
    let wrapper = null

    beforeAll(() => loadLocaleMessages('fr'))

    afterEach(async () => {
      vi.restoreAllMocks()
      wrapper = null
      await lang.setLocale('en_US')
      localStorage.removeItem('locale')
    })

    const findList = optionLabel =>
      wrapper
        .findAll('select')
        .find(select => select.find(`option[value="${optionLabel}"]`).exists())
    const dayLabels = () =>
      findList('Saturday')
        .findAll('option')
        .map(option => option.text())

    test('offers the day of the language first, then the days to pick', () => {
      wrapper = mountProfile()

      expect(dayLabels()).toEqual([
        'Automatic (Sunday)',
        'Monday',
        'Sunday',
        'Saturday'
      ])
      expect(findList('Saturday').element.value).toBe('Automatic (Sunday)')
    })

    test('names the days in the language tried in the list', async () => {
      wrapper = mountProfile()

      await tryFrench(wrapper)

      expect(
        findList('Samedi')
          .findAll('option')
          .map(option => option.text())
      ).toEqual(['Automatique (lundi)', 'Lundi', 'Dimanche', 'Samedi'])
    })

    test('names the days in the language shown when a tried one fails to load', async () => {
      vi.spyOn(localeLoaders, 'it').mockRejectedValue(new Error('offline'))
      // The page leaves the failure to the global handler: catch it here.
      const applyLocale = lang.applyLocale
      const tries = []
      vi.spyOn(lang, 'applyLocale').mockImplementation(locale => {
        const promise = applyLocale(locale)
        tries.push(promise.catch(error => error))
        return promise
      })
      wrapper = mountProfile()
      const dayList = findList('Saturday')

      await tryLanguage(wrapper, 'Italian (Italiano)')

      const [error] = await Promise.all(tries)
      expect(error.message).toBe('offline')
      expect(dayList.findAll('option').map(option => option.text())).toEqual([
        'Automatic (Monday)',
        'Monday',
        'Sunday',
        'Saturday'
      ])
    })

    test('names the day of the country picked in the form', async () => {
      wrapper = mountProfile()

      await findList('France').setValue('France')

      expect(dayLabels()[0]).toBe('Automatic (Monday)')
    })

    test('saves the day picked', async () => {
      const saveProfile = vi.fn()
      wrapper = mountProfile(saveProfile)

      await findList('Saturday').setValue('Saturday')
      await saveCard(wrapper, INFO_CARD)

      expect(saveProfile.mock.calls[0][1].form.first_day_of_week).toBe(6)
    })

    // Sunday is day 0, which must not read as automatic.
    test('keeps a Sunday saved before', async () => {
      const saveProfile = vi.fn()
      wrapper = mountProfile(saveProfile, { first_day_of_week: 0 })
      expect(findList('Saturday').element.value).toBe('Sunday')

      await saveCard(wrapper, INFO_CARD)

      expect(saveProfile.mock.calls[0][1].form.first_day_of_week).toBe(0)
    })

    test('saves the automatic day as no day', async () => {
      const saveProfile = vi.fn()
      wrapper = mountProfile(saveProfile, { first_day_of_week: 6 })
      expect(findList('Saturday').element.value).toBe('Saturday')

      await findList('Saturday').setValue('Automatic (Sunday)')
      await saveCard(wrapper, INFO_CARD)

      expect(saveProfile.mock.calls[0][1].form.first_day_of_week).toBeNull()
    })
  })
})
