import { flushPromises, mount } from '@vue/test-utils'
import { vi } from 'vitest'
import { reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

// The user store imports it, and it imports the whole app store.
vi.mock('@/lib/auth', () => ({ default: {} }))
vi.mock('@/store/api/people', () => ({
  default: { preEnableEmailOTP: vi.fn(), sendEmailOTP: vi.fn() }
}))

import peopleApi from '@/store/api/people'
import userStore from '@/store/modules/user'
import { USER_EMAIL_OTP_SENT } from '@/store/mutation-types'

import TwoFactorAuthentication from '@/components/widgets/TwoFactorAuthentication.vue'
import TwoFactorAuthenticationSetup from '@/components/widgets/TwoFactorAuthenticationSetup.vue'

// Only the message that takes a name: the other keys show their path.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {
    en: {
      profile: {
        two_factor_authentication: { fido: { delete_device: 'Delete {name}' } }
      }
    }
  },
  missingWarn: false,
  fallbackWarn: false
})

// The store actions commit the new 2FA state: a fake one sets it on
// getters.user. The codes sent by email are counted by the user store, as in
// the app.
const mountSetup = (user, actions = {}, stubs = {}) => {
  const currentUser = reactive({
    email: 'ada@example.com',
    preferred_two_factor_authentication: null,
    ...user
  })
  const store = createStore({
    state: () => ({ user: currentUser, emailOTPCodesSent: {} }),
    getters: {
      user: state => state.user,
      emailOTPCodesSent: userStore.getters.emailOTPCodesSent
    },
    mutations: {
      [USER_EMAIL_OTP_SENT]: userStore.mutations[USER_EMAIL_OTP_SENT]
    },
    actions: {
      preEnableEmailOTP: userStore.actions.preEnableEmailOTP,
      preEnableTOTP: () => ({
        totp_provisionning_uri: 'otpauth://totp/Kitsu:ada?secret=ABC',
        otp_secret: 'ABC'
      }),
      sendEmailOTP: userStore.actions.sendEmailOTP,
      ...actions
    }
  })
  return mount(TwoFactorAuthenticationSetup, {
    global: {
      plugins: [store, i18n],
      stubs: {
        QrcodeVue: true,
        TextField: true,
        TwoFactorAuthentication: true,
        ...stubs
      }
    }
  })
}

const label = key => `profile.two_factor_authentication.${key}`

const findButton = (wrapper, text) =>
  wrapper.findAll('button').find(button => button.text() === text)

const findCodeCheck = wrapper => wrapper.findComponent(TwoFactorAuthentication)

// The method buttons and the recovery codes one, not those of an open flow.
const actionStates = wrapper =>
  wrapper
    .findAll('.two-fa-card-actions button, .two-fa-button')
    .map(button => [button.text(), button.element.disabled])

// The grayed look only stopped the mouse: Tab and Enter started a second
// action in the middle of the first one.
describe('widgets/TwoFactorAuthenticationSetup', () => {
  beforeEach(() => {
    peopleApi.preEnableEmailOTP.mockReset()
    peopleApi.preEnableEmailOTP.mockResolvedValue({ success: true })
    peopleApi.sendEmailOTP.mockReset()
    peopleApi.sendEmailOTP.mockResolvedValue({ success: true })
  })

  it.each([
    {
      name: 'a TOTP setup',
      user: {},
      open: 'totp.button_enable',
      others: ['email_otp.button_enable', 'fido.button_register']
    },
    {
      name: 'a FIDO registration',
      user: {},
      open: 'fido.button_register',
      others: ['totp.button_enable', 'email_otp.button_enable']
    },
    {
      name: 'a TOTP removal',
      user: {
        totp_enabled: true,
        preferred_two_factor_authentication: 'totp'
      },
      open: 'totp.button_disable',
      others: [
        'email_otp.button_enable',
        'fido.button_register',
        'recovery_codes.button_new'
      ]
    },
    {
      name: 'a FIDO registration next to the OTPs',
      user: {
        totp_enabled: true,
        email_otp_enabled: true,
        preferred_two_factor_authentication: 'totp'
      },
      open: 'fido.button_register',
      others: [
        'totp.button_disable',
        'email_otp.button_disable',
        'recovery_codes.button_new'
      ]
    }
  ])('disables the other actions during $name', async ({ user, open, others }) => {
    const wrapper = mountSetup(user)

    await findButton(wrapper, label(open)).trigger('click')
    await flushPromises()

    expect(actionStates(wrapper)).toEqual(others.map(key => [label(key), true]))
  })

  it('enables them again once the setup is canceled', async () => {
    const wrapper = mountSetup({})
    await findButton(wrapper, label('totp.button_enable')).trigger('click')
    await flushPromises()

    await findButton(wrapper, 'main.cancel').trigger('click')

    expect(actionStates(wrapper)).toEqual([
      [label('totp.button_enable'), false],
      [label('email_otp.button_enable'), false],
      [label('fido.button_register'), false]
    ])
  })

  // The release of Enter on Enable TOTP lands in the code field when the
  // server answers before it.
  it('checks no empty setup code', async () => {
    const enableTOTP = vi.fn()
    const wrapper = mountSetup({}, { enableTOTP })
    await findButton(wrapper, label('totp.button_enable')).trigger('click')
    await flushPromises()

    await wrapper.find('.otp-input').trigger('keyup', { key: 'Enter' })

    expect(enableTOTP).not.toHaveBeenCalled()
  })

  // A click with the field empty did nothing and said nothing.
  it.each([
    { name: 'TOTP setup', open: 'totp.button_enable', value: '123456' },
    {
      name: 'OTP via email setup',
      open: 'email_otp.button_enable',
      value: '123456'
    },
    { name: 'FIDO registration', open: 'fido.button_register', value: 'Key' }
  ])('disables the $name button while its field is empty', async scenario => {
    const { open, value } = scenario
    const wrapper = mountSetup({}, { preEnableEmailOTP: () => {} })
    await findButton(wrapper, label(open)).trigger('click')
    await flushPromises()
    const saveButton = () => wrapper.find('.two-fa-flow-actions .save-button')

    expect(saveButton().element.disabled).toBe(true)

    await wrapper.find('.otp-input').setValue(value)

    expect(saveButton().element.disabled).toBe(false)
  })

  // Emptied while its 2FA code was asked, the name sent nothing.
  it('keeps the FIDO key name while its 2FA code is asked', async () => {
    const wrapper = mountSetup({
      totp_enabled: true,
      preferred_two_factor_authentication: 'totp'
    })
    await findButton(wrapper, label('fido.button_register')).trigger('click')
    await flushPromises()
    await wrapper.find('.otp-input').setValue('Key')
    await wrapper.find('.two-fa-flow-actions .save-button').trigger('click')

    expect(findCodeCheck(wrapper).exists()).toBe(true)
    expect(wrapper.find('.otp-input').attributes('readonly')).toBeDefined()
  })

  // Safari then offers the code that Mail received, or the one its Passwords
  // app generates, and phones open their numeric keypad.
  it.each([
    { name: 'TOTP', open: 'totp.button_enable' },
    { name: 'OTP via email', open: 'email_otp.button_enable' }
  ])(
    'marks the $name setup field as a numeric one-time code',
    async ({ open }) => {
      const wrapper = mountSetup({}, { preEnableEmailOTP: () => {} })

      await findButton(wrapper, label(open)).trigger('click')
      await flushPromises()
      const input = wrapper.find('.otp-input')

      expect(input.attributes('autocomplete')).toBe('one-time-code')
      expect(input.attributes('inputmode')).toBe('numeric')
    }
  )

  // Each Enable makes Zou send a new code and refuse the earlier ones: the
  // code of the first email, typed after a Cancel and a second Enable, was
  // refused with no word on why. Nothing said either that the first Enable
  // sends an email.
  describe('codes sent by email', () => {
    const information = 'login.information_email_otp'
    const notice = label('email_otp.new_code_sent')
    const startSetup = async wrapper => {
      await findButton(wrapper, label('email_otp.button_enable')).trigger(
        'click'
      )
      await flushPromises()
    }
    const codeFieldDescription = wrapper => {
      const id = wrapper.find('.otp-input').attributes('aria-describedby')
      return id && wrapper.find(`[id="${id}"]`).text()
    }

    it('tells to check the emails once the first code is sent', async () => {
      const wrapper = mountSetup({})

      expect(wrapper.text()).not.toContain(information)

      await startSetup(wrapper)

      expect(codeFieldDescription(wrapper)).toBe(information)
    })

    it('says that only the latest email code works once a new one is sent', async () => {
      const wrapper = mountSetup({})

      await startSetup(wrapper)

      expect(wrapper.text()).not.toContain(notice)

      await findButton(wrapper, 'main.cancel').trigger('click')
      await startSetup(wrapper)

      expect(wrapper.text()).not.toContain(information)
      expect(codeFieldDescription(wrapper)).toBe(notice)
    })

    // The 2FA code step that confirms a removal mails its code to the same
    // address: enabling OTP via email again mails a second one.
    it('counts the codes sent by the 2FA code step of the page', async () => {
      const wrapper = mountSetup(
        {
          email_otp_enabled: true,
          preferred_two_factor_authentication: 'email_otp'
        },
        {
          disableEmailOTP: ({ getters }) => {
            Object.assign(getters.user, {
              email_otp_enabled: false,
              preferred_two_factor_authentication: null
            })
          }
        },
        { TwoFactorAuthentication: false }
      )
      await findButton(wrapper, label('email_otp.button_disable')).trigger(
        'click'
      )
      await flushPromises()
      const codeStep = findCodeCheck(wrapper)
      await codeStep.find('input').setValue('123456')
      await codeStep.find('button').trigger('click')
      await flushPromises()

      await startSetup(wrapper)

      expect(peopleApi.sendEmailOTP).toHaveBeenCalledWith('ada@example.com')
      expect(codeFieldDescription(wrapper)).toBe(notice)
    })

    it('counts no code when the setup fails to start', async () => {
      peopleApi.preEnableEmailOTP.mockRejectedValueOnce(new Error('down'))
      const wrapper = mountSetup({})

      await startSetup(wrapper)

      expect(wrapper.text()).toContain(label('email_otp.error_enable'))

      await startSetup(wrapper)

      expect(codeFieldDescription(wrapper)).toBe(information)
    })
  })

  describe('while a request runs', () => {
    // Spinners only stop the mouse: Enter in a field, or on a focused
    // button, reached the handlers again.
    const pending = () => new Promise(() => {})

    it.each([
      {
        name: 'the TOTP code',
        open: 'totp.button_enable',
        action: 'enableTOTP',
        value: '123456'
      },
      {
        name: 'the email code',
        open: 'email_otp.button_enable',
        action: 'enableEmailOTP',
        value: '123456'
      },
      {
        name: 'the FIDO device',
        open: 'fido.button_register',
        action: 'preRegisterFIDO',
        value: 'Yubikey'
      }
    ])('sends $name once', async ({ open, action, value }) => {
      const request = vi.fn(pending)
      const wrapper = mountSetup(
        {},
        { preEnableEmailOTP: () => {}, [action]: request }
      )
      await findButton(wrapper, label(open)).trigger('click')
      await flushPromises()
      const field = wrapper.find('.otp-input')
      await field.setValue(value)

      await field.trigger('keyup', { key: 'Enter' })
      await field.trigger('keyup', { key: 'Enter' })

      expect(request).toHaveBeenCalledTimes(1)
    })

    it.each([
      { name: 'TOTP', open: 'totp.button_enable', action: 'preEnableTOTP' },
      {
        name: 'OTP via email',
        open: 'email_otp.button_enable',
        action: 'preEnableEmailOTP'
      }
    ])('starts the $name setup once', async ({ open, action }) => {
      const request = vi.fn(pending)
      const wrapper = mountSetup({}, { [action]: request })
      const button = findButton(wrapper, label(open))

      await button.trigger('click')
      await button.trigger('click')

      expect(request).toHaveBeenCalledTimes(1)
    })

    // A removal opened while a setup started: the end of the first request
    // let Escape close the removal while its code was checked. The button
    // that starts the setup stays enabled: disabled, it lost the keyboard
    // focus, which a failed start never gave back.
    it.each([
      {
        name: 'TOTP',
        user: { email_otp_enabled: true },
        start: 'totp.button_enable',
        action: 'preEnableTOTP',
        states: [
          ['totp.button_enable', false],
          ['email_otp.button_disable', true]
        ]
      },
      {
        name: 'OTP via email',
        user: { totp_enabled: true },
        start: 'email_otp.button_enable',
        action: 'preEnableEmailOTP',
        states: [
          ['totp.button_disable', true],
          ['email_otp.button_enable', false]
        ]
      }
    ])(
      'disables the other 2FA actions while the $name setup starts',
      async ({ user, start, action, states }) => {
        const wrapper = mountSetup(
          { ...user, fido_enabled: true, fido_devices: ['Yubikey'] },
          { [action]: vi.fn(pending) }
        )

        await findButton(wrapper, label(start)).trigger('click')

        expect(actionStates(wrapper)).toEqual([
          ...states.map(([text, disabled]) => [label(text), disabled]),
          [label('fido.button_register'), true],
          [label('recovery_codes.button_new'), true]
        ])
        expect(
          wrapper.find('ul li .action-icon').attributes('aria-disabled')
        ).toBe('true')
      }
    )

    const emitCode = wrapper =>
      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
    const typeAndSave = (value, button) => async wrapper => {
      await wrapper.find('.otp-input').setValue(value)
      await findButton(wrapper, label(button)).trigger('click')
    }
    const clickButton = text => wrapper =>
      findButton(wrapper, label(text)).trigger('click')

    it.each([
      {
        name: 'TOTP removal',
        user: { totp_enabled: true },
        action: 'disableTOTP',
        open: clickButton('totp.button_disable'),
        send: emitCode
      },
      {
        name: 'email OTP removal',
        user: { email_otp_enabled: true },
        action: 'disableEmailOTP',
        open: clickButton('email_otp.button_disable'),
        send: emitCode
      },
      {
        name: 'FIDO key removal',
        user: { fido_enabled: true, fido_devices: ['Yubikey'] },
        action: 'unregisterFIDO',
        open: wrapper => wrapper.find('ul li .action-icon').trigger('click'),
        send: emitCode
      },
      {
        name: 'new recovery codes prompt',
        user: { totp_enabled: true },
        action: 'newRecoveryCodes',
        open: clickButton('recovery_codes.button_new'),
        send: emitCode
      },
      {
        name: 'TOTP setup',
        user: {},
        action: 'enableTOTP',
        open: clickButton('totp.button_enable'),
        send: typeAndSave('123456', 'totp.button_validate')
      },
      {
        name: 'email OTP setup',
        user: {},
        action: 'enableEmailOTP',
        open: clickButton('email_otp.button_enable'),
        send: typeAndSave('123456', 'email_otp.button_validate')
      },
      {
        name: 'FIDO registration',
        user: {},
        action: 'preRegisterFIDO',
        open: clickButton('fido.button_register'),
        send: typeAndSave('Yubikey', 'fido.button_register')
      }
    ])(
      'keeps the $name until its request answers',
      async ({ user, action, open, send }) => {
        const wrapper = mountSetup(user, {
          preEnableEmailOTP: () => {},
          [action]: vi.fn(pending)
        })
        await open(wrapper)
        await flushPromises()
        await send(wrapper)
        await flushPromises()

        expect(findButton(wrapper, 'main.cancel').element.disabled).toBe(true)
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
        await flushPromises()
        expect(findButton(wrapper, 'main.cancel')).toBeDefined()
      }
    )
  })

  // Zou asks for a factor already enabled before it adds a method.
  describe('with a method already enabled', () => {
    const twoFactorPayload = { recovery_code: 'abcd' }

    const fillSetup = async (wrapper, open, value) => {
      await findButton(wrapper, label(open)).trigger('click')
      await flushPromises()
      const field = wrapper.find('.otp-input')
      await field.setValue(value)
      await field.trigger('keyup', { key: 'Enter' })
    }

    afterEach(() => vi.unstubAllGlobals())

    it.each([
      {
        name: 'TOTP',
        user: { email_otp_enabled: true },
        open: 'totp.button_enable',
        action: 'enableTOTP',
        sent: { totp: '123456' }
      },
      {
        name: 'OTP via email',
        user: { totp_enabled: true },
        open: 'email_otp.button_enable',
        action: 'enableEmailOTP',
        sent: { otp: '123456' }
      }
    ])('asks for its code before it enables $name', async scenario => {
      const { user, open, action, sent } = scenario
      const enable = vi.fn()
      const wrapper = mountSetup(user, {
        preEnableEmailOTP: () => {},
        [action]: enable
      })

      await fillSetup(wrapper, open, '123456')

      expect(enable).not.toHaveBeenCalled()
      expect(findCodeCheck(wrapper).props('textValidateButton')).toBe(
        label(open.replace('button_enable', 'button_validate'))
      )

      findCodeCheck(wrapper).vm.$emit('validate', twoFactorPayload)
      await flushPromises()

      expect(enable.mock.calls[0][1]).toEqual({ ...sent, twoFactorPayload })
      expect(findCodeCheck(wrapper).exists()).toBe(false)
    })

    it('asks for its code before it registers a FIDO device', async () => {
      vi.stubGlobal('navigator', {
        credentials: { create: () => Promise.resolve('credential') }
      })
      const preRegisterFIDO = vi.fn(() => 'publicKey')
      const registerFIDO = vi.fn()
      const wrapper = mountSetup(
        { totp_enabled: true },
        { preRegisterFIDO, registerFIDO }
      )

      await fillSetup(wrapper, 'fido.button_register', 'Yubikey')

      expect(preRegisterFIDO).not.toHaveBeenCalled()

      findCodeCheck(wrapper).vm.$emit('validate', twoFactorPayload)
      await flushPromises()

      expect(registerFIDO.mock.calls[0][1]).toEqual({
        registrationResponse: 'credential',
        deviceName: 'Yubikey',
        twoFactorPayload
      })
      expect(findCodeCheck(wrapper).exists()).toBe(false)
    })

    // Zou tells which of the two codes it refused: only that one is wrong.
    it.each([
      { name: 'new code', flag: 'wrong_OTP', isNewCodeWrong: true },
      { name: 'enabled factor', flag: 'wrong_existing_OTP' }
    ])('keeps the setup open when the $name is refused', async scenario => {
      const { flag, isNewCodeWrong = false } = scenario
      const enableTOTP = vi.fn(() => Promise.reject({ body: { [flag]: true } }))
      const wrapper = mountSetup({ email_otp_enabled: true }, { enableTOTP })
      await fillSetup(wrapper, 'totp.button_enable', '123456')

      findCodeCheck(wrapper).vm.$emit('validate', twoFactorPayload)
      await flushPromises()

      expect(wrapper.find('.two-fa-flow > .show-message-2fa').exists()).toBe(
        isNewCodeWrong
      )
      expect(findCodeCheck(wrapper).props('isWrongOtp')).toBe(!isNewCodeWrong)
      expect(wrapper.find('.otp-input').element.value).toBe('123456')
    })

    it('keeps a FIDO registration open when the factor is refused', async () => {
      vi.stubGlobal('navigator', {
        credentials: { create: () => Promise.resolve('credential') }
      })
      const registerFIDO = vi.fn(() =>
        Promise.reject({ body: { wrong_existing_OTP: true } })
      )
      const wrapper = mountSetup(
        { totp_enabled: true },
        { preRegisterFIDO: () => 'publicKey', registerFIDO }
      )
      await fillSetup(wrapper, 'fido.button_register', 'Yubikey')

      findCodeCheck(wrapper).vm.$emit('validate', twoFactorPayload)
      await flushPromises()

      expect(findCodeCheck(wrapper).props('isWrongOtp')).toBe(true)
      expect(wrapper.find('.otp-input').element.value).toBe('Yubikey')
    })

    // A removal clicked while a setup loaded opened beside that setup, which
    // then had to be kept from the code typed for the removal.
    it('opens no removal while the setup of another one loads', async () => {
      let openSetup = null
      const preEnableTOTP = () =>
        new Promise(resolve => {
          openSetup = resolve
        })
      const wrapper = mountSetup({ email_otp_enabled: true }, { preEnableTOTP })
      await findButton(wrapper, label('totp.button_enable')).trigger('click')
      await findButton(wrapper, label('email_otp.button_disable')).trigger(
        'click'
      )

      expect(findCodeCheck(wrapper).exists()).toBe(false)

      openSetup({ totp_provisionning_uri: 'otpauth://x', otp_secret: 'ABC' })
      await flushPromises()

      expect(wrapper.find('.otp-input').exists()).toBe(true)
      expect(findCodeCheck(wrapper).exists()).toBe(false)
    })
  })

  // Zou checks a 2FA code before it removes a key.
  describe('FIDO key removal', () => {
    const user = {
      fido_enabled: true,
      // A key whose name starts like another one's is listed first.
      fido_devices: ['Yubikey 2', 'Yubikey', 'Phone'],
      totp_enabled: true,
      preferred_two_factor_authentication: 'totp'
    }

    // Each trash icon is named after its key, as a screen reader reads it.
    const findTrash = (wrapper, device) =>
      wrapper
        .findAll('ul li .action-icon')
        .find(icon => icon.find('title').text() === `Delete ${device}`)

    it('removes a key with the 2FA code typed for it', async () => {
      const unregisterFIDO = vi.fn()
      const wrapper = mountSetup(user, { unregisterFIDO })

      await findTrash(wrapper, 'Yubikey').trigger('click')
      await findTrash(wrapper, 'Yubikey').trigger('click')

      expect(unregisterFIDO).not.toHaveBeenCalled()
      expect(findCodeCheck(wrapper).props('textValidateButton')).toBe(
        label('fido.button_unregister')
      )

      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()

      expect(unregisterFIDO).toHaveBeenCalledTimes(1)
      expect(unregisterFIDO.mock.calls[0][1]).toEqual({
        deviceName: 'Yubikey',
        twoFactorPayload: { totp: '123456' }
      })
      expect(findCodeCheck(wrapper).exists()).toBe(false)
    })

    it('disables the other actions while the code is asked', async () => {
      const unregisterFIDO = vi.fn()
      const wrapper = mountSetup(user, { unregisterFIDO })

      await findTrash(wrapper, 'Yubikey').trigger('click')
      await findTrash(wrapper, 'Phone').trigger('click')

      expect(actionStates(wrapper)).toEqual([
        [label('totp.button_disable'), true],
        [label('email_otp.button_enable'), true],
        [label('fido.button_register'), true],
        [label('recovery_codes.button_new'), true]
      ])
      const phone = findTrash(wrapper, 'Phone')
      expect(phone.attributes('aria-disabled')).toBe('true')
      expect(phone.attributes('tabindex')).toBe('-1')

      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()

      expect(unregisterFIDO.mock.calls[0][1].deviceName).toBe('Yubikey')
    })

    it('keeps the key when the removal is canceled', async () => {
      const unregisterFIDO = vi.fn()
      const wrapper = mountSetup(user, { unregisterFIDO })
      await findTrash(wrapper, 'Yubikey').trigger('click')

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()

      expect(findCodeCheck(wrapper).exists()).toBe(false)
      expect(findTrash(wrapper, 'Yubikey').attributes('tabindex')).toBe('0')
      expect(unregisterFIDO).not.toHaveBeenCalled()
    })
  })

  // Zou shows the recovery codes once: the next action used to hide them.
  describe('new recovery codes', () => {
    const codes = ['AAAA', 'BBBB', 'CCCC']

    // The FIDO setup reads navigator.credentials, which jsdom lacks.
    afterEach(() => {
      vi.unstubAllGlobals()
    })
    const findPanel = wrapper => wrapper.find('.recovery-codes-panel')
    const shownCodes = wrapper =>
      findPanel(wrapper).find('textarea').element.value.split('\t')

    // The first method: Zou answers with the codes.
    const enableFirstTOTP = async (actions = {}) => {
      const wrapper = mountSetup(
        {},
        {
          enableTOTP: ({ getters }) => {
            getters.user.totp_enabled = true
            return [...codes]
          },
          ...actions
        }
      )
      await findButton(wrapper, label('totp.button_enable')).trigger('click')
      await flushPromises()
      const field = wrapper.find('.otp-input')
      await field.setValue('123456')
      await field.trigger('keyup', { key: 'Enter' })
      await flushPromises()
      return wrapper
    }

    it('keeps them while another action runs', async () => {
      const wrapper = await enableFirstTOTP()

      await findButton(wrapper, label('totp.button_disable')).trigger('click')

      expect(findCodeCheck(wrapper).exists()).toBe(true)
      expect(findPanel(wrapper).exists()).toBe(true)
      expect(shownCodes(wrapper)).toEqual(codes)
    })

    it('keeps them when a setup is canceled, until their close icon', async () => {
      const wrapper = await enableFirstTOTP({ preEnableEmailOTP: () => {} })
      const openEmailSetup = async () => {
        await findButton(wrapper, label('email_otp.button_enable')).trigger(
          'click'
        )
        await flushPromises()
      }

      await openEmailSetup()
      await findButton(wrapper, 'main.cancel').trigger('click')
      await openEmailSetup()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()

      expect(wrapper.find('.two-fa-flow').exists()).toBe(false)
      expect(findPanel(wrapper).exists()).toBe(true)

      await findPanel(wrapper).find('.action-icon').trigger('click')

      expect(findPanel(wrapper).exists()).toBe(false)
    })

    it('asks for new codes next to the shown ones', async () => {
      const wrapper = await enableFirstTOTP({ newRecoveryCodes: () => ['DDDD'] })

      await findButton(wrapper, label('recovery_codes.button_new')).trigger(
        'click'
      )

      expect(findPanel(wrapper).exists()).toBe(true)
      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()

      expect(shownCodes(wrapper)).toEqual(['DDDD'])
    })

    it('forgets the code used to confirm an action', async () => {
      const wrapper = mountSetup(
        { totp_enabled: true, email_otp_enabled: true },
        {
          newRecoveryCodes: () => [...codes],
          disableTOTP: ({ getters }) => {
            getters.user.totp_enabled = false
          }
        }
      )
      await findButton(wrapper, label('recovery_codes.button_new')).trigger(
        'click'
      )
      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()
      await findButton(wrapper, label('totp.button_disable')).trigger('click')

      findCodeCheck(wrapper).vm.$emit('validate', { recovery_code: 'BBBB' })
      await flushPromises()

      expect(shownCodes(wrapper)).toEqual(['AAAA', 'CCCC'])
    })

    // A setup next to the shown codes can be confirmed with one of them.
    it.each([
      {
        name: 'TOTP',
        user: { email_otp_enabled: true },
        open: 'totp.button_enable',
        field: '123456',
        actions: {
          enableTOTP: ({ getters }) => {
            getters.user.totp_enabled = true
          }
        }
      },
      {
        name: 'OTP via email',
        user: { totp_enabled: true },
        open: 'email_otp.button_enable',
        field: '123456',
        actions: {
          preEnableEmailOTP: () => {},
          enableEmailOTP: ({ getters }) => {
            getters.user.email_otp_enabled = true
          }
        }
      },
      {
        name: 'a FIDO key',
        user: { totp_enabled: true },
        open: 'fido.button_register',
        field: 'Key',
        actions: {
          preRegisterFIDO: () => ({}),
          registerFIDO: ({ getters }) => {
            getters.user.fido_enabled = true
          }
        }
      }
    ])('forgets the code that confirms the setup of $name', async scenario => {
      const { user, open, field, actions } = scenario
      vi.stubGlobal('navigator', {
        credentials: { create: () => Promise.resolve('credential') }
      })
      const wrapper = mountSetup(user, {
        newRecoveryCodes: () => [...codes],
        ...actions
      })
      await findButton(wrapper, label('recovery_codes.button_new')).trigger(
        'click'
      )
      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()
      await findButton(wrapper, label(open)).trigger('click')
      await flushPromises()
      await wrapper.find('.otp-input').setValue(field)
      await wrapper.find('.two-fa-flow-actions .save-button').trigger('click')

      findCodeCheck(wrapper).vm.$emit('validate', { recovery_code: 'BBBB' })
      await flushPromises()

      expect(shownCodes(wrapper)).toEqual(['AAAA', 'CCCC'])
    })

    it('closes their panel once every code shown is used up', async () => {
      const wrapper = mountSetup(
        { totp_enabled: true, email_otp_enabled: true },
        {
          newRecoveryCodes: () => ['AAAA'],
          disableTOTP: ({ getters }) => {
            getters.user.totp_enabled = false
          }
        }
      )
      await findButton(wrapper, label('recovery_codes.button_new')).trigger(
        'click'
      )
      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()
      await findButton(wrapper, label('totp.button_disable')).trigger('click')

      findCodeCheck(wrapper).vm.$emit('validate', { recovery_code: 'AAAA' })
      await flushPromises()

      expect(findPanel(wrapper).exists()).toBe(false)
    })

    it.each([
      {
        name: 'TOTP',
        user: { totp_enabled: true },
        action: 'disableTOTP',
        open: wrapper => findButton(wrapper, label('totp.button_disable')),
        removed: { totp_enabled: false }
      },
      {
        name: 'OTP via email',
        user: { email_otp_enabled: true },
        action: 'disableEmailOTP',
        open: wrapper => findButton(wrapper, label('email_otp.button_disable')),
        removed: { email_otp_enabled: false }
      },
      {
        name: 'the last FIDO key',
        user: { fido_enabled: true, fido_devices: ['Key'] },
        action: 'unregisterFIDO',
        open: wrapper => wrapper.find('ul.pa1 .action-icon'),
        removed: { fido_enabled: false, fido_devices: [] }
      }
    ])('drops them with $name, as Zou does', async scenario => {
      const { user, action, open, removed } = scenario
      const wrapper = mountSetup(user, {
        newRecoveryCodes: () => [...codes],
        [action]: ({ getters }) => {
          Object.assign(getters.user, removed)
        }
      })
      await findButton(wrapper, label('recovery_codes.button_new')).trigger(
        'click'
      )
      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()
      await open(wrapper).trigger('click')

      findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
      await flushPromises()

      expect(findPanel(wrapper).exists()).toBe(false)
    })
  })

  // Screen readers announced a bare "button", and the mouse got no tooltip.
  it('names its icon buttons', async () => {
    const wrapper = mountSetup(
      { totp_enabled: true, fido_enabled: true, fido_devices: ['Key'] },
      { newRecoveryCodes: () => ['AAAA'] }
    )
    await findButton(wrapper, label('recovery_codes.button_new')).trigger(
      'click'
    )
    findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
    await flushPromises()

    const names = wrapper
      .findAll('[role="button"]')
      .map(icon => icon.element.querySelector('title')?.textContent ?? null)

    expect(names).toEqual([
      'main.close',
      'main.download',
      'main.copy',
      'Delete Key'
    ])
  })

  // Its title was a label tied to nothing: screen readers announced a bare
  // read-only text field.
  it('names the recovery codes field after its title', async () => {
    const wrapper = mountSetup(
      { totp_enabled: true },
      { newRecoveryCodes: () => ['AAAA'] }
    )
    await findButton(wrapper, label('recovery_codes.button_new')).trigger(
      'click'
    )
    findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
    await flushPromises()

    const field = wrapper.find('textarea.recovery-codes')
    expect(
      Array.from(field.element.labels, item => item.textContent.trim())
    ).toEqual([label('recovery_codes.title')])
  })

  // Only Escape closed these code prompts, and every other 2FA action stayed
  // disabled until then.
  it.each([
    {
      name: 'a TOTP removal',
      user: { totp_enabled: true },
      open: wrapper =>
        findButton(wrapper, label('totp.button_disable')).trigger('click')
    },
    {
      name: 'an email OTP removal',
      user: { email_otp_enabled: true },
      open: wrapper =>
        findButton(wrapper, label('email_otp.button_disable')).trigger('click')
    },
    {
      name: 'a FIDO key removal',
      user: { fido_enabled: true, fido_devices: ['Yubikey'] },
      open: wrapper => wrapper.find('ul li .action-icon').trigger('click')
    },
    {
      name: 'new recovery codes',
      user: { totp_enabled: true },
      open: wrapper =>
        findButton(wrapper, label('recovery_codes.button_new')).trigger('click')
    }
  ])('closes the code prompt of $name on Cancel', async ({ user, open }) => {
    const wrapper = mountSetup(user)
    const actionsBefore = actionStates(wrapper)
    await open(wrapper)
    expect(findCodeCheck(wrapper).exists()).toBe(true)

    const cancel = findButton(wrapper, 'main.cancel')
    expect(cancel).toBeDefined()
    await cancel.trigger('click')

    expect(findCodeCheck(wrapper).exists()).toBe(false)
    expect(actionStates(wrapper)).toEqual(actionsBefore)
  })

  // A late answer went to the next action: a refusal showed as a wrong code
  // in the next prompt before anything was typed.
  it('keeps a code prompt until Zou answers its code', async () => {
    let refuse = null
    const wrapper = mountSetup(
      { totp_enabled: true },
      {
        disableTOTP: () =>
          new Promise((resolve, reject) => {
            refuse = () => reject({ body: { wrong_OTP: true } })
          })
      }
    )
    await findButton(wrapper, label('totp.button_disable')).trigger('click')
    findCodeCheck(wrapper).vm.$emit('validate', { totp: '123456' })
    await flushPromises()

    const cancel = findButton(wrapper, 'main.cancel')
    expect(cancel.element.disabled).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(findCodeCheck(wrapper).exists()).toBe(true)

    refuse()
    await flushPromises()

    expect(findCodeCheck(wrapper).props('isWrongOtp')).toBe(true)
    expect(cancel.element.disabled).toBe(false)
  })
})
