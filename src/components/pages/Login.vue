<template>
  <div class="login hero is-fullheight" v-if="!isAuthenticated">
    <div class="container has-text-centered">
      <div
        class="box has-text-left"
        :class="{
          'xyz-out': fadeAway
        }"
        xyz="fade"
      >
        <div class="has-text-centered login-header">
          <img
            src="../../assets/kitsu-text-dark.svg"
            alt="Kitsu"
            v-if="isDarkTheme"
          />
          <img src="../../assets/kitsu-text.svg" alt="Kitsu" v-else />
        </div>
        <form v-if="!(isMissingOTP || isWrongOTP)">
          <div class="field" v-if="mainConfig?.saml_enabled">
            <p class="control">
              <a
                class="button is-fullwidth"
                href="/api/auth/saml/login"
                @click="saveSSORedirect"
              >
                {{ loginSAMLButtonInfo }}
              </a>
            </p>
          </div>
          <div class="field" v-if="mainConfig?.oidc_enabled">
            <p class="control">
              <a
                class="button is-fullwidth"
                href="/api/auth/oidc/login"
                @click="saveSSORedirect"
              >
                {{ loginOIDCButtonInfo }}
              </a>
            </p>
          </div>
          <div class="field mt2">
            <p class="control has-icon">
              <input
                ref="emailFieldRef"
                class="input is-medium email"
                type="email"
                autocomplete="username"
                :placeholder="$t('login.fields.email')"
                @input="updateEmail"
                @keydown.enter="onEmailEnter"
                v-model="email"
                v-focus
              />
              <span class="icon">
                <mail-icon :size="20" />
              </span>
            </p>
          </div>
          <div class="field">
            <p class="control has-icon">
              <input
                ref="passwordFieldRef"
                class="input is-medium password"
                type="password"
                autocomplete="current-password"
                :placeholder="$t('login.fields.password')"
                @input="updatePassword"
                @keydown.enter="onPasswordEnter"
                v-model="password"
              />
              <span class="icon">
                <lock-icon :size="20" />
              </span>
            </p>
          </div>
        </form>
        <two-factor-authentication
          v-if="isMissingOTP || isWrongOTP"
          :key="twoFAStepCount"
          :preferred-two-fa="preferredTwoFA"
          :two-fas-enabled="twoFAsEnabled"
          :is-loading="isLoginLoading"
          :email="email"
          :is-wrong-otp="isWrongOTP"
          @validate="confirmLogIn"
          @changed-two-fa="changedTwoFA"
        />
        <p v-if="!(isMissingOTP || isWrongOTP)" class="control">
          <a
            class="button main-button is-fullwidth"
            :class="{
              'is-loading': isLoginLoading
            }"
            role="button"
            tabindex="0"
            @click="confirmLogIn()"
            @keydown.enter.prevent="onButtonKeydown"
            @keydown.space.prevent="onButtonKeydown"
          >
            {{ $t('login.login') }}
          </a>
        </p>
        <p class="control error" v-if="isNetworkError">
          {{ $t('login.login_network_failed') }}
        </p>
        <p class="control error" v-else-if="isServerError">
          {{ $t('login.login_server_failed') }}
        </p>
        <p class="control error" v-else-if="isTooMuchLoginFailedAttemps">
          {{ $t('login.too_many_failed_login_attemps') }}
        </p>
        <p class="control error" v-else-if="isInactiveUserError">
          {{ $t('login.login_inactive') }}
        </p>
        <p
          class="control error"
          v-else-if="isLoginError && !isMissingOTP && !isWrongOTP"
        >
          {{ $t('login.login_failed') }}
        </p>

        <p v-if="!(isMissingOTP || isWrongOTP)" class="has-text-centered">
          <router-link :to="{ name: 'reset-password' }">
            {{ $t('login.forgot_password') }}
          </router-link>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { LockIcon, MailIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import auth from '@/lib/auth'
import { isSendingEnter } from '@/lib/keyboard'

import TwoFactorAuthentication from '@/components/widgets/TwoFactorAuthentication.vue'

// Composables
// --------------------------------------------------------------------------

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------

const email = ref('')
const emailFieldRef = ref(null)
const password = ref('')
const passwordFieldRef = ref(null)
const fadeAway = ref(false)
const isInactiveUserError = ref(false)
const isMissingOTP = ref(false)
const isNetworkError = ref(false)
const isServerError = ref(false)
const isTooMuchLoginFailedAttemps = ref(false)
const isWrongOTP = ref(false)
const preferredTwoFA = ref('')
const twoFAsEnabled = ref([])
const twoFAStepCount = ref(0)

// Computed
// --------------------------------------------------------------------------

const isAuthenticated = computed(() => store.getters.isAuthenticated)
const isDarkTheme = computed(() => store.getters.isDarkTheme)
const isLoginError = computed(() => store.getters.isLoginError)
const isLoginLoading = computed(() => store.getters.isLoginLoading)
const mainConfig = computed(() => store.getters.mainConfig)

const loginSAMLButtonInfo = computed(() =>
  mainConfig.value?.saml_idp_name
    ? t('login.login_with_saml', {
        saml_idp_name: mainConfig.value.saml_idp_name
      })
    : t('login.saml')
)

const loginOIDCButtonInfo = computed(() =>
  mainConfig.value?.oidc_idp_name
    ? t('login.login_with_oidc', {
        oidc_idp_name: mainConfig.value.oidc_idp_name
      })
    : t('login.oidc')
)

// Functions
// --------------------------------------------------------------------------

const updateEmail = event => {
  store.dispatch('changeEmail', event.target.value)
}

const updatePassword = event => {
  store.dispatch('changePassword', event.target.value)
}

const confirmLogIn = async twoFactorPayload => {
  // The login request sends the email of the store.
  if (!store.state.login.email) {
    emailFieldRef.value?.focus()
    return
  }
  isInactiveUserError.value = false
  isTooMuchLoginFailedAttemps.value = false
  isWrongOTP.value = false
  // A code keeps the 2FA step on screen while it is checked and after a
  // refusal: mounted again, the step went back to the preferred method and
  // mailed a new code.
  if (!twoFactorPayload) isMissingOTP.value = false
  isNetworkError.value = false
  isServerError.value = false
  try {
    await store.dispatch('logIn', twoFactorPayload)
    fadeAway.value = true
    setTimeout(() => {
      router.push(route.query.redirect || '/')
    }, 500)
  } catch (err) {
    if (err.default_password) {
      router.push({
        name: 'reset-change-password',
        query: { email: email.value, token: err.token }
      })
    } else if (err.too_many_failed_login_attemps) {
      isTooMuchLoginFailedAttemps.value = true
    } else if (err.wrong_OTP) {
      isWrongOTP.value = true
    } else if (err.missing_OTP) {
      isMissingOTP.value = true
      preferredTwoFA.value = err.preferred_two_factor_authentication
      twoFAsEnabled.value = err.two_factor_authentication_enabled
      // The method of the code sent was disabled meanwhile: the step starts
      // again on the one Zou names.
      if (twoFactorPayload) twoFAStepCount.value += 1
    } else if (err.two_factor_authentication_required) {
      router.push({ name: 'login-2fa' })
    } else if (err.unactive) {
      isInactiveUserError.value = true
    } else if (err.network_error) {
      isNetworkError.value = true
    } else if (err.server_error) {
      isServerError.value = true
    } else {
      // A refusal of the login itself, not of the code (most often the
      // password): its form shows the error.
      isMissingOTP.value = false
      console.error(err)
    }
  }
}

// No password required: a Zou set up with auth_local_no_password logs people
// in without one, so the button still sends an empty password.
const onEmailEnter = event => {
  if (!isSendingEnter(event)) return
  if (store.state.login.email && !store.state.login.password) {
    passwordFieldRef.value?.focus()
    return
  }
  confirmLogIn()
}

const onPasswordEnter = event => {
  if (isSendingEnter(event)) {
    confirmLogIn()
  }
}

const onButtonKeydown = event => {
  if (!event.repeat) {
    confirmLogIn()
  }
}

const saveSSORedirect = () => {
  auth.saveSSORedirect(route.query.redirect)
}

const changedTwoFA = () => {
  isWrongOTP.value = false
}

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  email.value = store.state.login.email
  password.value = store.state.login.password
  // Back with the email filled in, the user only has the password to type.
  if (email.value) passwordFieldRef.value?.focus()
})

// Head
// --------------------------------------------------------------------------

useHead({ title: computed(() => t('login.title')) })
</script>

<style lang="scss" scoped>
.box {
  border-radius: var(--radius-lg);

  h1.title {
    color: #6a6a6a;
    font-weight: 400;
    font-size: var(--font-size-2xl);
    margin-bottom: var(--space-7);
  }

  h2.subtitle {
    color: #4a4a4a;
    margin-bottom: var(--space-4);
  }
}

.login-header img {
  border-radius: 20%;
  padding: var(--space-4);
  margin: var(--space-8) 0;
  width: 200px;
}

.field {
  margin-bottom: var(--space-4);
}

.input {
  height: 3em;
  padding: var(--space-6);
  border-radius: var(--radius-sm);

  &::placeholder {
    color: var(--text-placeholder);
  }

  &:focus {
    border: 1px solid $green;
  }
}

.error {
  text-align: center;
}

@media (max-width: 1600px) {
  .box {
    margin-top: var(--space-14);
  }
}

// The width of the reset password page: the fields alone would shrink the
// box around them.
@media (min-width: 500px) {
  .container {
    margin: 0 auto;
    width: 100%;
  }
}

@media (max-width: 500px) {
  .login .container {
    flex: 1;
    width: 100%;
    max-width: 100%;
    display: flex;
  }

  .login .box {
    flex: 1;
  }

  .hero {
    display: flex;
    flex-direction: column;
  }

  .box {
    margin: 0;
    width: 100%;
    min-width: 100%;
  }
}
</style>
