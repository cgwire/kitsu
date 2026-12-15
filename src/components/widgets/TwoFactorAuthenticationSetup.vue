<template>
  <div class="two-factor-authentication-setup">
    <p
      class="mb2"
      v-html="$t('profile.two_factor_authentication.description')"
    />

    <div v-if="twoFA.OTPRecoveryCodes" class="recovery-codes-panel">
      <label class="label label-recovery-codes" :for="recoveryCodesId">
        {{ $t('profile.two_factor_authentication.recovery_codes.title') }}
      </label>
      <x-circle-icon
        class="action-icon"
        :size="20"
        role="button"
        tabindex="0"
        @click="closeRecoveryCodes"
        @keydown.enter.prevent="closeRecoveryCodes"
        @keydown.space.prevent="closeRecoveryCodes"
      >
        <title>{{ $t('main.close') }}</title>
      </x-circle-icon>
      <save-icon
        class="action-icon"
        :size="20"
        role="button"
        tabindex="0"
        @click="saveRecoveryCodesToFile"
        @keydown.enter.prevent="saveRecoveryCodesToFile"
        @keydown.space.prevent="saveRecoveryCodesToFile"
      >
        <title>{{ $t('main.download') }}</title>
      </save-icon>
      <copy-icon
        class="action-icon"
        :size="20"
        role="button"
        tabindex="0"
        @click="copyRecoveryCodesToClipboard"
        @keydown.enter.prevent="copyRecoveryCodesToClipboard"
        @keydown.space.prevent="copyRecoveryCodesToClipboard"
      >
        <title>{{ $t('main.copy') }}</title>
      </copy-icon>
      <textarea
        :id="recoveryCodesId"
        class="input recovery-codes"
        v-text="twoFA.OTPRecoveryCodes.join('\t')"
        readonly
      ></textarea>

      <p class="show-message error recovery-codes-warning">
        {{ $t('profile.two_factor_authentication.recovery_codes.warning') }}
      </p>
    </div>

    <template v-if="twoFA.newRecoveryCodesNeedTwoFA">
      <two-factor-authentication
        :preferred-two-fa="user.preferred_two_factor_authentication"
        :two-fas-enabled="twoFAsEnabled"
        :is-loading="twoFA.loadingAction === 'newRecoveryCodes'"
        :email="user.email"
        :text-validate-button="textValidateTwoFA"
        :is-disable-button="validateTwoFAIsDisable"
        :is-wrong-otp="twoFA.error.isWrongOTP"
        :is-profile="true"
        @validate="nextWithPayload"
        @changed-two-fa="changedTwoFA"
      />
      <div class="two-fa-flow-actions new-recovery-codes-actions">
        <button
          class="button cancel-flow-button"
          :disabled="isRequestRunning"
          @click="cancelCurrentTwoFactorAuthAction"
        >
          {{ $t('main.cancel') }}
        </button>
      </div>
    </template>

    <div class="two-fa-methods">
      <div class="two-fa-card">
        <div class="two-fa-card-head">
          <smartphone-icon class="two-fa-card-icon" :size="22" />
          <span class="two-fa-card-title">
            {{ $t('profile.two_factor_authentication.totp.name') }}
          </span>
          <span
            class="status-badge"
            :class="user.totp_enabled ? 'is-enabled' : 'is-disabled'"
          >
            <span class="status-dot" />
            {{
              user.totp_enabled
                ? $t('profile.two_factor_authentication.status_enabled')
                : $t('profile.two_factor_authentication.status_disabled')
            }}
          </span>
        </div>
        <p class="two-fa-card-description">
          {{ $t('profile.two_factor_authentication.totp.description') }}
        </p>

        <div v-if="twoFA.TOTPPreEnabled" class="two-fa-flow">
          <div class="qrcode-block">
            <p class="qrcode-instruction">
              {{ $t('profile.two_factor_authentication.scan_qrcode') }}
            </p>
            <div class="qrcode-frame">
              <qrcode-vue
                :value="twoFA.TOTPProvisionningUri"
                :size="240"
                level="M"
              />
            </div>
          </div>
          <text-field
            v-if="twoFA.OTPSecret"
            :label="$t('profile.two_factor_authentication.otp_secret')"
            :readonly="true"
            type="text"
            v-model.trim="twoFA.OTPSecret"
          />
          <div class="field">
            <p class="control has-icon">
              <input
                class="input is-medium otp-input"
                type="text"
                autocomplete="one-time-code"
                inputmode="numeric"
                v-model.trim="twoFA.validationOTP"
                @keyup.enter="nextEnable"
                :placeholder="placeholderInputEnableOTP"
                v-focus
              />
              <span class="icon">
                <lock-icon :size="20" />
              </span>
            </p>
          </div>
          <p class="show-message-2fa error" v-if="twoFA.error.isWrongOTP">
            {{ textWrongOTPError }}
          </p>
          <two-factor-authentication
            v-if="twoFA.enableNeedTwoFA"
            :preferred-two-fa="user.preferred_two_factor_authentication"
            :two-fas-enabled="twoFAsEnabled"
            :is-loading="twoFA.loadingAction === 'enableTOTP'"
            :email="user.email"
            :text-validate-button="textValidateTwoFA"
            :is-wrong-otp="twoFA.error.isWrongEnabledFactor"
            :is-profile="true"
            @validate="nextWithPayload"
            @changed-two-fa="changedTwoFA"
          />
          <div class="two-fa-flow-actions">
            <button
              class="button cancel-flow-button"
              :disabled="isRequestRunning"
              @click="cancelCurrentTwoFactorAuthAction"
            >
              {{ $t('main.cancel') }}
            </button>
            <button
              v-if="!twoFA.enableNeedTwoFA"
              class="button save-button"
              :class="{ 'is-loading': twoFA.loadingAction === 'enableTOTP' }"
              :disabled="!twoFA.validationOTP"
              @click="nextEnable()"
            >
              {{ textValidateNewTwoFA }}
            </button>
          </div>
        </div>

        <template v-else-if="twoFA.TOTPNeedTwoFA">
          <two-factor-authentication
            :preferred-two-fa="user.preferred_two_factor_authentication"
            :two-fas-enabled="twoFAsEnabled"
            :is-loading="twoFA.loadingAction === 'disableTOTP'"
            :email="user.email"
            :text-validate-button="textValidateTwoFA"
            :is-disable-button="validateTwoFAIsDisable"
            :is-wrong-otp="twoFA.error.isWrongOTP"
            :is-profile="true"
            @validate="nextWithPayload"
            @changed-two-fa="changedTwoFA"
          />
          <div class="two-fa-flow-actions">
            <button
              class="button cancel-flow-button"
              :disabled="isRequestRunning"
              @click="cancelCurrentTwoFactorAuthAction"
            >
              {{ $t('main.cancel') }}
            </button>
          </div>
        </template>

        <div v-else class="two-fa-card-actions">
          <button
            v-if="!user.totp_enabled"
            class="button two-fa-action enable-action"
            :class="{ 'is-loading': twoFA.loadingAction === 'preEnableTOTP' }"
            :disabled="isActionDisabled('preEnableTOTP')"
            @click="preEnableTOTPRequested()"
          >
            {{ $t('profile.two_factor_authentication.totp.button_enable') }}
          </button>
          <button
            v-else
            class="button two-fa-action disable-action"
            :disabled="twoFAButtonsDisabled"
            @click="disableTOTPRequested()"
          >
            {{ $t('profile.two_factor_authentication.totp.button_disable') }}
          </button>
        </div>
        <p class="card-error error" v-if="twoFA.error.enableTOTP">
          {{ $t('profile.two_factor_authentication.totp.error_enable') }}
        </p>
        <p class="card-error error" v-if="twoFA.error.disableTOTP">
          {{ $t('profile.two_factor_authentication.totp.error_disable') }}
        </p>
      </div>

      <div class="two-fa-card">
        <div class="two-fa-card-head">
          <mail-icon class="two-fa-card-icon" :size="22" />
          <span class="two-fa-card-title">
            {{ $t('profile.two_factor_authentication.email_otp.name') }}
          </span>
          <span
            class="status-badge"
            :class="user.email_otp_enabled ? 'is-enabled' : 'is-disabled'"
          >
            <span class="status-dot" />
            {{
              user.email_otp_enabled
                ? $t('profile.two_factor_authentication.status_enabled')
                : $t('profile.two_factor_authentication.status_disabled')
            }}
          </span>
        </div>
        <p class="two-fa-card-description">
          {{ $t('profile.two_factor_authentication.email_otp.description') }}
        </p>

        <div v-if="twoFA.emailOTPPreEnabled" class="two-fa-flow">
          <p
            v-if="isNewEmailCodeSent"
            :id="newCodeSentId"
            class="new-code-sent"
          >
            {{
              $t('profile.two_factor_authentication.email_otp.new_code_sent')
            }}
          </p>
          <div class="field">
            <p class="control has-icon">
              <input
                class="input is-medium otp-input"
                type="text"
                autocomplete="one-time-code"
                inputmode="numeric"
                :aria-describedby="
                  isNewEmailCodeSent ? newCodeSentId : undefined
                "
                v-model.trim="twoFA.validationOTP"
                @keyup.enter="nextEnable"
                :placeholder="placeholderInputEnableOTP"
                v-focus
              />
              <span class="icon">
                <lock-icon :size="20" />
              </span>
            </p>
          </div>
          <p class="show-message-2fa error" v-if="twoFA.error.isWrongOTP">
            {{ textWrongOTPError }}
          </p>
          <two-factor-authentication
            v-if="twoFA.enableNeedTwoFA"
            :preferred-two-fa="user.preferred_two_factor_authentication"
            :two-fas-enabled="twoFAsEnabled"
            :is-loading="twoFA.loadingAction === 'enableEmailOTP'"
            :email="user.email"
            :text-validate-button="textValidateTwoFA"
            :is-wrong-otp="twoFA.error.isWrongEnabledFactor"
            :is-profile="true"
            @validate="nextWithPayload"
            @changed-two-fa="changedTwoFA"
          />
          <div class="two-fa-flow-actions">
            <button
              class="button cancel-flow-button"
              :disabled="isRequestRunning"
              @click="cancelCurrentTwoFactorAuthAction"
            >
              {{ $t('main.cancel') }}
            </button>
            <button
              v-if="!twoFA.enableNeedTwoFA"
              class="button save-button"
              :class="{
                'is-loading': twoFA.loadingAction === 'enableEmailOTP'
              }"
              :disabled="!twoFA.validationOTP"
              @click="nextEnable()"
            >
              {{ textValidateNewTwoFA }}
            </button>
          </div>
        </div>

        <template v-else-if="twoFA.emailOTPNeedTwoFA">
          <two-factor-authentication
            :preferred-two-fa="user.preferred_two_factor_authentication"
            :two-fas-enabled="twoFAsEnabled"
            :is-loading="twoFA.loadingAction === 'disableEmailOTP'"
            :email="user.email"
            :text-validate-button="textValidateTwoFA"
            :is-disable-button="validateTwoFAIsDisable"
            :is-wrong-otp="twoFA.error.isWrongOTP"
            :is-profile="true"
            @validate="nextWithPayload"
            @changed-two-fa="changedTwoFA"
          />
          <div class="two-fa-flow-actions">
            <button
              class="button cancel-flow-button"
              :disabled="isRequestRunning"
              @click="cancelCurrentTwoFactorAuthAction"
            >
              {{ $t('main.cancel') }}
            </button>
          </div>
        </template>

        <div v-else class="two-fa-card-actions">
          <button
            v-if="!user.email_otp_enabled"
            class="button two-fa-action enable-action"
            :class="{
              'is-loading': twoFA.loadingAction === 'preEnableEmailOTP'
            }"
            :disabled="isActionDisabled('preEnableEmailOTP')"
            @click="preEnableEmailOTPRequested()"
          >
            {{
              $t('profile.two_factor_authentication.email_otp.button_enable')
            }}
          </button>
          <button
            v-else
            class="button two-fa-action disable-action"
            :disabled="twoFAButtonsDisabled"
            @click="disableEmailOTPRequested()"
          >
            {{
              $t('profile.two_factor_authentication.email_otp.button_disable')
            }}
          </button>
        </div>
        <p class="card-error error" v-if="twoFA.error.enableEmailOTP">
          {{ $t('profile.two_factor_authentication.email_otp.error_enable') }}
        </p>
        <p class="card-error error" v-if="twoFA.error.disableEmailOTP">
          {{ $t('profile.two_factor_authentication.email_otp.error_disable') }}
        </p>
      </div>

      <div class="two-fa-card">
        <div class="two-fa-card-head">
          <key-round-icon class="two-fa-card-icon" :size="22" />
          <span class="two-fa-card-title">
            {{ $t('profile.two_factor_authentication.fido.name') }}
          </span>
          <span
            class="status-badge"
            :class="user.fido_enabled ? 'is-enabled' : 'is-disabled'"
          >
            <span class="status-dot" />
            {{
              user.fido_enabled
                ? $t('profile.two_factor_authentication.status_enabled')
                : $t('profile.two_factor_authentication.status_disabled')
            }}
          </span>
        </div>
        <p class="two-fa-card-description">
          {{ $t('profile.two_factor_authentication.fido.description') }}
        </p>

        <div v-if="twoFA.FIDOPreRegistered" class="two-fa-flow">
          <div class="field">
            <p class="control has-icon">
              <input
                class="input is-medium otp-input"
                type="text"
                v-model.trim="twoFA.FIDONewDeviceName"
                :readonly="twoFA.enableNeedTwoFA"
                @keyup.enter="registerFIDORequested()"
                :placeholder="
                  $t('profile.two_factor_authentication.fido.device_name')
                "
                v-focus
              />
              <span class="icon">
                <key-icon :size="20" />
              </span>
            </p>
          </div>
          <p class="show-message-2fa error" v-if="twoFA.error.registerFIDO">
            {{ $t('profile.two_factor_authentication.fido.error_register') }}
          </p>
          <two-factor-authentication
            v-if="twoFA.enableNeedTwoFA"
            :preferred-two-fa="user.preferred_two_factor_authentication"
            :two-fas-enabled="twoFAsEnabled"
            :is-loading="twoFA.loadingAction === 'registerFIDO'"
            :email="user.email"
            :text-validate-button="textValidateTwoFA"
            :is-wrong-otp="twoFA.error.isWrongEnabledFactor"
            :is-profile="true"
            @validate="nextWithPayload"
            @changed-two-fa="changedTwoFA"
          />
          <div class="two-fa-flow-actions">
            <button
              class="button cancel-flow-button"
              :disabled="isRequestRunning"
              @click="cancelCurrentTwoFactorAuthAction"
            >
              {{ $t('main.cancel') }}
            </button>
            <button
              v-if="!twoFA.enableNeedTwoFA"
              class="button save-button"
              :class="{ 'is-loading': twoFA.loadingAction === 'registerFIDO' }"
              :disabled="!twoFA.FIDONewDeviceName"
              @click="registerFIDORequested()"
            >
              {{ $t('profile.two_factor_authentication.fido.button_register') }}
            </button>
          </div>
        </div>

        <div v-else class="two-fa-card-actions">
          <button
            class="button two-fa-action enable-action"
            :disabled="twoFAButtonsDisabled"
            @click="preRegisterFIDORequested()"
          >
            {{ $t('profile.two_factor_authentication.fido.button_register') }}
          </button>
        </div>
      </div>
    </div>

    <button
      v-if="twoFAEnabled && !twoFA.newRecoveryCodesNeedTwoFA"
      class="two-fa-button button save-button"
      :disabled="twoFAButtonsDisabled"
      @click="newRecoveryCodesRequested()"
    >
      {{ $t('profile.two_factor_authentication.recovery_codes.button_new') }}
    </button>

    <p
      class="show-message-2fa error"
      :class="{ 'is-hidden': !twoFA.error.newRecoveryCodes }"
    >
      {{ $t('profile.two_factor_authentication.recovery_codes.error_new') }}
    </p>

    <label class="label" v-if="user.fido_enabled">
      {{
        $t('profile.two_factor_authentication.fido.registered_devices_title')
      }}
    </label>

    <ul class="pa1" v-if="user.fido_devices?.length">
      <li
        :key="`${device}-${index}`"
        v-for="(device, index) in user.fido_devices"
      >
        {{ device }}
        <trash-icon
          class="action-icon pull-right"
          :size="15"
          role="button"
          :aria-disabled="twoFAButtonsDisabled"
          :tabindex="twoFAButtonsDisabled ? -1 : 0"
          @click="unregisterFIDORequested(device)"
          @keydown.enter.prevent="unregisterFIDORequested(device)"
          @keydown.space.prevent="unregisterFIDORequested(device)"
        >
          <title>{{ deleteDeviceLabel(device) }}</title>
        </trash-icon>
      </li>
    </ul>

    <template v-if="twoFA.FIDOUnregisterDeviceName">
      <two-factor-authentication
        :preferred-two-fa="user.preferred_two_factor_authentication"
        :two-fas-enabled="twoFAsEnabled"
        :is-loading="twoFA.loadingAction === 'unregisterFIDO'"
        :email="user.email"
        :text-validate-button="textValidateTwoFA"
        :is-disable-button="validateTwoFAIsDisable"
        :is-wrong-otp="twoFA.error.isWrongOTP"
        :is-profile="true"
        @validate="nextWithPayload"
        @changed-two-fa="changedTwoFA"
      />
      <div class="two-fa-flow-actions">
        <button
          class="button cancel-flow-button"
          :disabled="isRequestRunning"
          @click="cancelCurrentTwoFactorAuthAction"
        >
          {{ $t('main.cancel') }}
        </button>
      </div>
    </template>

    <p
      class="show-message-2fa error"
      :class="{ 'is-hidden': !twoFA.error.unregisterFIDO }"
    >
      {{ $t('profile.two_factor_authentication.fido.error_unregister') }}
    </p>
  </div>
</template>

<script setup>
import {
  CopyIcon,
  KeyIcon,
  KeyRoundIcon,
  LockIcon,
  MailIcon,
  SaveIcon,
  SmartphoneIcon,
  TrashIcon,
  XCircleIcon
} from '@lucide/vue'
import QrcodeVue from 'qrcode.vue'
import { computed, onMounted, onUnmounted, reactive, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { downloadBlob } from '@/lib/download'

import TextField from '@/components/widgets/TextField.vue'
import TwoFactorAuthentication from '@/components/widgets/TwoFactorAuthentication.vue'

const { t } = useI18n()
const store = useStore()

const user = computed(() => store.getters.user)

const twoFA = reactive({
  TOTPProvisionningUri: '',
  OTPSecret: '',
  OTPRecoveryCodes: null,
  // Name of the action currently in flight (e.g. 'enableTOTP',
  // 'preEnableEmailOTP') or null when idle. Each button checks for its own
  // name so clicking on one TOTP action doesn't spin the rest. The request
  // handlers return while it is set: a spinner only stops the mouse.
  loadingAction: null,
  TOTPPreEnabled: false,
  TOTPNeedTwoFA: false,
  emailOTPPreEnabled: false,
  emailOTPNeedTwoFA: false,
  FIDONewDeviceName: '',
  FIDOPreRegistered: false,
  FIDOUnregisterDeviceName: '',
  newRecoveryCodesNeedTwoFA: false,
  // Zou asks for a factor already enabled before it adds a method.
  enableNeedTwoFA: false,
  validationOTP: '',
  error: {
    isWrongOTP: false,
    // The factor already enabled, asked next to the code of a new method.
    isWrongEnabledFactor: false,
    enableTOTP: false,
    disableTOTP: false,
    enableEmailOTP: false,
    disableEmailOTP: false,
    registerFIDO: false,
    unregisterFIDO: false,
    newRecoveryCodes: false
  }
})
const newCodeSentId = useId()
const recoveryCodesId = useId()

// Computed

const twoFAsEnabled = computed(() => {
  const enabled = []
  if (user.value.fido_enabled) enabled.push('fido')
  if (user.value.totp_enabled) enabled.push('totp')
  if (user.value.email_otp_enabled) enabled.push('email_otp')
  if (enabled.length) enabled.push('recovery_code')
  return enabled
})

const twoFAEnabled = computed(
  () =>
    user.value.totp_enabled ||
    user.value.email_otp_enabled ||
    user.value.fido_enabled
)

// The answer of a request canceled midway landed on the next action.
const isRequestRunning = computed(() => twoFA.loadingAction !== null)

const twoFAButtonsDisabled = computed(
  () =>
    isRequestRunning.value ||
    twoFA.TOTPPreEnabled ||
    twoFA.TOTPNeedTwoFA ||
    twoFA.emailOTPPreEnabled ||
    twoFA.emailOTPNeedTwoFA ||
    twoFA.FIDOPreRegistered ||
    twoFA.FIDOUnregisterDeviceName !== '' ||
    twoFA.newRecoveryCodesNeedTwoFA
)

const textValidateNewTwoFA = computed(() => {
  if (twoFA.TOTPPreEnabled) {
    return t('profile.two_factor_authentication.totp.button_validate')
  } else if (twoFA.emailOTPPreEnabled) {
    return t('profile.two_factor_authentication.email_otp.button_validate')
  }
  return ''
})

const textValidateTwoFA = computed(() => {
  if (twoFA.enableNeedTwoFA) {
    return twoFA.FIDOPreRegistered
      ? t('profile.two_factor_authentication.fido.button_register')
      : textValidateNewTwoFA.value
  }
  if (twoFA.TOTPNeedTwoFA) {
    return t('profile.two_factor_authentication.totp.button_validate_disable')
  } else if (twoFA.emailOTPNeedTwoFA) {
    return t(
      'profile.two_factor_authentication.email_otp.button_validate_disable'
    )
  } else if (twoFA.newRecoveryCodesNeedTwoFA) {
    return t('profile.two_factor_authentication.recovery_codes.button_validate')
  } else if (twoFA.FIDOUnregisterDeviceName) {
    return t('profile.two_factor_authentication.fido.button_unregister')
  }
  return ''
})

const validateTwoFAIsDisable = computed(
  () =>
    twoFA.TOTPNeedTwoFA ||
    twoFA.emailOTPNeedTwoFA ||
    twoFA.FIDOUnregisterDeviceName !== ''
)

const placeholderInputEnableOTP = computed(() => {
  if (twoFA.TOTPPreEnabled) return t('login.fields.totp')
  if (twoFA.emailOTPPreEnabled) return t('login.fields.email_otp')
  return ''
})

const textWrongOTPError = computed(() => {
  if (twoFA.TOTPPreEnabled) return t('login.wrong_totp')
  if (twoFA.emailOTPPreEnabled) return t('login.wrong_email_otp')
  return ''
})

const isNewEmailCodeSent = computed(
  () => (store.getters.emailOTPCodesSent[user.value.email] ?? 0) > 1
)

// Methods

// Disabled, the button that started a request lost the keyboard focus, and a
// failed request never gave it back. Its handler ignores a second press.
const isActionDisabled = action =>
  twoFAButtonsDisabled.value && twoFA.loadingAction !== action

const removeTwoFactorErrors = () => {
  twoFA.error.isWrongOTP = false
  twoFA.error.isWrongEnabledFactor = false
  twoFA.error.enableTOTP = false
  twoFA.error.disableTOTP = false
  twoFA.error.enableEmailOTP = false
  twoFA.error.disableEmailOTP = false
  twoFA.error.newRecoveryCodes = false
  twoFA.error.unregisterFIDO = false
  twoFA.error.registerFIDO = false
}

// The setup of a method stops here until a factor already enabled is given.
const askEnabledFactor = twoFactorPayload => {
  if (!twoFAEnabled.value || twoFactorPayload) return false
  removeTwoFactorErrors()
  twoFA.enableNeedTwoFA = true
  return true
}

// Zou tells the code of the new method (wrong_OTP) from the factor already
// enabled (wrong_existing_OTP): only the refused one is asked again.
const showSetupError = (err, action) => {
  twoFA.error.isWrongOTP = Boolean(err.body?.wrong_OTP)
  twoFA.error.isWrongEnabledFactor = Boolean(err.body?.wrong_existing_OTP)
  twoFA.error[action] =
    !twoFA.error.isWrongOTP && !twoFA.error.isWrongEnabledFactor
}

// Zou shows the recovery codes once, so their panel stays until its close
// icon, with only the codes Zou still accepts: it deletes the one that
// confirmed an action, and all of them with the last method.
const keepValidRecoveryCodes = twoFactorPayload => {
  if (!twoFA.OTPRecoveryCodes) return
  if (!twoFAEnabled.value) {
    twoFA.OTPRecoveryCodes = null
  } else if (twoFactorPayload?.recovery_code) {
    const codes = twoFA.OTPRecoveryCodes.filter(
      code => code !== twoFactorPayload.recovery_code
    )
    // The panel closes once every code it showed is used up.
    twoFA.OTPRecoveryCodes = codes.length ? codes : null
  }
}

const enableTOTPRequested = twoFactorPayload => {
  if (askEnabledFactor(twoFactorPayload)) return
  removeTwoFactorErrors()
  twoFA.loadingAction = 'enableTOTP'
  store
    .dispatch('enableTOTP', { totp: twoFA.validationOTP, twoFactorPayload })
    .then(OTPRecoveryCodes => {
      keepValidRecoveryCodes(twoFactorPayload)
      if (OTPRecoveryCodes) twoFA.OTPRecoveryCodes = OTPRecoveryCodes
      twoFA.TOTPPreEnabled = false
      twoFA.enableNeedTwoFA = false
      twoFA.validationOTP = ''
      twoFA.error.isWrongOTP = false
      twoFA.OTPSecret = ''
    })
    .catch(err => showSetupError(err, 'enableTOTP'))
    .finally(() => {
      twoFA.loadingAction = null
    })
}

const preEnableTOTPRequested = () => {
  if (twoFA.loadingAction) return
  removeTwoFactorErrors()
  twoFA.loadingAction = 'preEnableTOTP'
  twoFA.TOTPPreEnabled = false
  store
    .dispatch('preEnableTOTP')
    .then(body => {
      twoFA.TOTPProvisionningUri = body.totp_provisionning_uri
      twoFA.OTPSecret = body.otp_secret
      twoFA.TOTPPreEnabled = true
    })
    .catch(() => {
      twoFA.error.enableTOTP = true
    })
    .finally(() => {
      twoFA.loadingAction = null
    })
}

const disableTOTPRequested = payload => {
  removeTwoFactorErrors()
  if (!twoFA.TOTPNeedTwoFA) {
    twoFA.TOTPNeedTwoFA = true
  } else {
    twoFA.loadingAction = 'disableTOTP'
    store
      .dispatch('disableTOTP', payload)
      .then(() => {
        keepValidRecoveryCodes(payload)
        twoFA.TOTPNeedTwoFA = false
        twoFA.validationOTP = ''
        twoFA.error.isWrongOTP = false
      })
      .catch(err => {
        if (err.body && err.body.wrong_OTP) twoFA.error.isWrongOTP = true
        else twoFA.error.disableTOTP = true
      })
      .finally(() => {
        twoFA.loadingAction = null
      })
  }
}

const enableEmailOTPRequested = twoFactorPayload => {
  if (askEnabledFactor(twoFactorPayload)) return
  removeTwoFactorErrors()
  twoFA.loadingAction = 'enableEmailOTP'
  store
    .dispatch('enableEmailOTP', { otp: twoFA.validationOTP, twoFactorPayload })
    .then(OTPRecoveryCodes => {
      keepValidRecoveryCodes(twoFactorPayload)
      if (OTPRecoveryCodes) twoFA.OTPRecoveryCodes = OTPRecoveryCodes
      twoFA.emailOTPPreEnabled = false
      twoFA.enableNeedTwoFA = false
      twoFA.validationOTP = ''
      twoFA.error.isWrongOTP = false
    })
    .catch(err => showSetupError(err, 'enableEmailOTP'))
    .finally(() => {
      twoFA.loadingAction = null
    })
}

const preEnableEmailOTPRequested = () => {
  if (twoFA.loadingAction) return
  removeTwoFactorErrors()
  twoFA.loadingAction = 'preEnableEmailOTP'
  twoFA.emailOTPPreEnabled = false
  store
    .dispatch('preEnableEmailOTP')
    .then(() => {
      twoFA.emailOTPPreEnabled = true
    })
    .catch(() => {
      twoFA.error.enableEmailOTP = true
    })
    .finally(() => {
      twoFA.loadingAction = null
    })
}

const disableEmailOTPRequested = payload => {
  removeTwoFactorErrors()
  if (!twoFA.emailOTPNeedTwoFA) {
    twoFA.emailOTPNeedTwoFA = true
  } else {
    twoFA.loadingAction = 'disableEmailOTP'
    store
      .dispatch('disableEmailOTP', payload)
      .then(() => {
        keepValidRecoveryCodes(payload)
        twoFA.emailOTPNeedTwoFA = false
        twoFA.validationOTP = ''
        twoFA.error.isWrongOTP = false
      })
      .catch(err => {
        if (err.body && err.body.wrong_OTP) twoFA.error.isWrongOTP = true
        else twoFA.error.disableEmailOTP = true
      })
      .finally(() => {
        twoFA.loadingAction = null
      })
  }
}

const preRegisterFIDORequested = () => {
  removeTwoFactorErrors()
  twoFA.FIDOPreRegistered = true
}

const registerFIDORequested = twoFactorPayload => {
  if (!twoFA.FIDONewDeviceName || twoFA.loadingAction) return
  if (askEnabledFactor(twoFactorPayload)) return

  removeTwoFactorErrors()
  twoFA.loadingAction = 'registerFIDO'
  store
    .dispatch('preRegisterFIDO')
    .then(publicKey => navigator.credentials.create({ publicKey }))
    .then(newCredentialResponse =>
      store.dispatch('registerFIDO', {
        registrationResponse: newCredentialResponse,
        deviceName: twoFA.FIDONewDeviceName,
        twoFactorPayload
      })
    )
    .then(OTPRecoveryCodes => {
      keepValidRecoveryCodes(twoFactorPayload)
      if (OTPRecoveryCodes) twoFA.OTPRecoveryCodes = OTPRecoveryCodes
    })
    .catch(err => {
      if (err instanceof DOMException) console.error(err)
      showSetupError(err, 'registerFIDO')
    })
    .finally(() => {
      twoFA.loadingAction = null
      // A refused factor leaves the registration open for another one.
      if (twoFA.error.isWrongEnabledFactor) return
      twoFA.FIDOPreRegistered = false
      twoFA.enableNeedTwoFA = false
      twoFA.FIDONewDeviceName = ''
    })
}

// A <title> keeps its text as written, line breaks included: a short call
// keeps the name on one line.
const deleteDeviceLabel = deviceName =>
  t('profile.two_factor_authentication.fido.delete_device', {
    name: deviceName
  })

const unregisterFIDORequested = deviceName => {
  if (twoFAButtonsDisabled.value) return
  removeTwoFactorErrors()
  twoFA.FIDOUnregisterDeviceName = deviceName
}

const unregisterFIDOConfirmed = payload => {
  removeTwoFactorErrors()
  twoFA.loadingAction = 'unregisterFIDO'
  store
    .dispatch('unregisterFIDO', {
      deviceName: twoFA.FIDOUnregisterDeviceName,
      twoFactorPayload: payload
    })
    .then(() => {
      keepValidRecoveryCodes(payload)
      twoFA.FIDOUnregisterDeviceName = ''
      twoFA.validationOTP = ''
      twoFA.error.isWrongOTP = false
    })
    .catch(err => {
      if (err.body && err.body.wrong_OTP) twoFA.error.isWrongOTP = true
      else twoFA.error.unregisterFIDO = true
    })
    .finally(() => {
      twoFA.loadingAction = null
    })
}

const newRecoveryCodesRequested = payload => {
  removeTwoFactorErrors()
  if (!twoFA.newRecoveryCodesNeedTwoFA) {
    twoFA.newRecoveryCodesNeedTwoFA = true
  } else {
    twoFA.loadingAction = 'newRecoveryCodes'
    store
      .dispatch('newRecoveryCodes', payload)
      .then(OTPRecoveryCodes => {
        twoFA.OTPRecoveryCodes = OTPRecoveryCodes
        twoFA.newRecoveryCodesNeedTwoFA = false
        twoFA.validationOTP = ''
        twoFA.error.isWrongOTP = false
      })
      .catch(err => {
        if (err.body && err.body.wrong_OTP) twoFA.error.isWrongOTP = true
        else twoFA.error.newRecoveryCodes = true
      })
      .finally(() => {
        twoFA.loadingAction = null
      })
  }
}

// The release of Enter on an Enable button lands in the code field when the
// server answers first.
const nextEnable = () => {
  if (!twoFA.validationOTP || twoFA.loadingAction) return
  if (twoFA.TOTPPreEnabled) enableTOTPRequested()
  else if (twoFA.emailOTPPreEnabled) enableEmailOTPRequested()
}

const nextWithPayload = payload => {
  if (twoFA.enableNeedTwoFA) {
    if (twoFA.TOTPPreEnabled) enableTOTPRequested(payload)
    else if (twoFA.emailOTPPreEnabled) enableEmailOTPRequested(payload)
    else if (twoFA.FIDOPreRegistered) registerFIDORequested(payload)
  } else if (twoFA.TOTPNeedTwoFA) disableTOTPRequested(payload)
  else if (twoFA.emailOTPNeedTwoFA) disableEmailOTPRequested(payload)
  else if (twoFA.newRecoveryCodesNeedTwoFA) newRecoveryCodesRequested(payload)
  else if (twoFA.FIDOUnregisterDeviceName) unregisterFIDOConfirmed(payload)
}

const copyRecoveryCodesToClipboard = () => {
  navigator.clipboard.writeText(twoFA.OTPRecoveryCodes.join('\n'))
}

const saveRecoveryCodesToFile = () => {
  const blob = new Blob([twoFA.OTPRecoveryCodes.join('\n')], {
    type: 'text/plain;charset=utf-8'
  })
  downloadBlob(blob, 'kitsu-recovery-codes.txt')
}

const closeRecoveryCodes = () => {
  twoFA.OTPRecoveryCodes = null
}

const changedTwoFA = () => {
  twoFA.error.isWrongOTP = false
  twoFA.error.isWrongEnabledFactor = false
}

const cancelCurrentTwoFactorAuthAction = () => {
  if (isRequestRunning.value) return
  twoFA.TOTPPreEnabled = false
  twoFA.TOTPNeedTwoFA = false
  twoFA.emailOTPPreEnabled = false
  twoFA.emailOTPNeedTwoFA = false
  twoFA.newRecoveryCodesNeedTwoFA = false
  twoFA.enableNeedTwoFA = false
  twoFA.FIDOPreRegistered = false
  twoFA.FIDONewDeviceName = ''
  twoFA.FIDOUnregisterDeviceName = ''
  twoFA.validationOTP = ''
  twoFA.error.isWrongOTP = false
  twoFA.error.isWrongEnabledFactor = false
  twoFA.error.enableTOTP = false
  twoFA.error.disableTOTP = false
  twoFA.error.enableEmailOTP = false
  twoFA.error.disableEmailOTP = false
  twoFA.error.newRecoveryCodes = false
  twoFA.error.unregisterFIDO = false
  twoFA.error.registerFIDO = false
}

const onKeyDown = event => {
  if (event.key === 'Escape') cancelCurrentTwoFactorAuthAction()
}

// Lifecycle

onMounted(() => {
  window.addEventListener('keydown', onKeyDown, false)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown, false)
})
</script>

<style lang="scss" scoped>
.otp-input {
  border-radius: var(--radius-md);
  height: 3em !important;
}

.field {
  margin-bottom: var(--space-7);
}

.save-button {
  width: 100%;
  background: $green;
  border-color: $green;
  color: $white;

  &:hover:not([disabled]) {
    background: $light-green;
    border-color: $light-green;
  }
}

.qrcode-block {
  text-align: center;
  margin-bottom: var(--space-4);
}

.qrcode-frame {
  display: inline-block;
  margin: var(--space-2) 0;
  padding: var(--space-4);
  background: $white;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  line-height: 0;
}

.qrcode-instruction {
  margin-bottom: var(--space-2);
}

.recovery-codes {
  resize: none;
  height: 13em !important;
  font-size: var(--font-size-xl);
  padding-left: var(--space-12);
  padding-top: var(--space-3);
  font-family:
    ui-monospace,
    SFMono-Regular,
    SF Mono,
    Menlo,
    Consolas,
    Liberation Mono,
    monospace;
}

.action-icon {
  cursor: pointer;
  float: right;
  margin: 0 5px 5px;
  color: $light-grey;

  &:hover {
    color: var(--text);
  }

  &[aria-disabled='true'] {
    opacity: 0.5;
    pointer-events: none;
  }
}

.label-recovery-codes {
  float: left;
}

.recovery-codes-panel,
.new-recovery-codes-actions {
  margin-bottom: var(--space-5);
}

.two-fa-flow {
  border-top: 1px dashed var(--border);
  margin-top: var(--space-2);
  padding-top: var(--space-4);

  .field {
    margin-bottom: var(--space-4);
  }
}

.new-code-sent {
  color: var(--text);
  font-size: var(--font-size-sm);
  margin-bottom: var(--space-2);
}

.two-fa-flow-actions {
  display: flex;
  gap: var(--space-2);
  justify-content: flex-end;

  .button {
    flex: 0 0 auto;
  }

  .save-button {
    width: auto;
    min-width: 140px;
  }
}

.cancel-flow-button {
  border-radius: var(--radius-md);
  background: transparent;
  border-color: var(--border);
  color: var(--text);

  &:hover {
    background: var(--background-hover);
  }
}

.recovery-codes-warning {
  margin-bottom: var(--space-4);
}

.two-fa-methods {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

.two-fa-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: var(--space-4) var(--space-4);
  background: var(--background);
}

.two-fa-card-head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-1);
}

.two-fa-card-icon {
  color: var(--text);
  flex-shrink: 0;
}

.two-fa-card-title {
  font-weight: 600;
  color: var(--text-strong);
  flex: 1;
  min-width: 0;
}

.two-fa-card-description {
  color: var(--text);
  font-size: var(--font-size-sm);
  margin: 0 0 var(--space-3);
}

.two-fa-card-actions {
  display: flex;
  justify-content: flex-end;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-2xs);
  color: var(--text);

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: $light-grey;
  }

  &.is-enabled .status-dot {
    background: $green;
  }
}

.two-fa-action {
  border-radius: var(--radius-md);
  font-weight: 500;
  min-width: 140px;

  &.enable-action {
    background: $green;
    border-color: $green;
    color: $white;

    &:hover:not([disabled]) {
      background: $light-green;
      border-color: $light-green;
    }
  }

  &.disable-action {
    background: transparent;
    border-color: $red;
    color: $red;

    &:hover:not([disabled]) {
      background: $red;
      color: $white;
    }
  }
}

.card-error {
  margin-top: var(--space-2);
  margin-bottom: 0;
  font-size: var(--font-size-xs);
}

.show-message {
  margin-top: var(--space-4);
}

.show-message-2fa {
  margin-bottom: var(--space-4);
}

.two-fa-button {
  margin-bottom: var(--space-4);
}
</style>
