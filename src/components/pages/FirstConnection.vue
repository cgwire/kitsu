<template>
  <div class="auth-page hero is-fullheight">
    <div class="container has-text-centered">
      <div class="box has-text-left">
        <div class="has-text-centered login-header">
          <img
            src="../../assets/kitsu-text-dark.svg"
            alt="Kitsu"
            v-if="isDarkTheme"
          />
          <img src="../../assets/kitsu-text.svg" alt="Kitsu" v-else />
        </div>

        <div class="has-text-centered">
          <h1 class="title">
            {{ $t('login.first_connection_title') }}
          </h1>
          <p>
            {{ $t('login.first_connection') }}
          </p>
          <p class="mt1">
            {{ $t('login.first_connection_2') }}
          </p>
        </div>

        <div class="field mt2">
          <p class="control has-icon">
            <input
              ref="emailFieldRef"
              class="input is-medium email"
              type="email"
              autocomplete="email"
              :placeholder="$t('login.fields.email')"
              @keydown.enter="onEmailEnter"
              v-model="email"
              v-focus
            />
            <span class="icon">
              <mail-icon :size="20" />
            </span>
          </p>
        </div>

        <p class="control">
          <a
            class="button main-button is-fullwidth"
            :class="{
              'is-loading': isLoading
            }"
            role="button"
            tabindex="0"
            @click="confirmResetPassword"
            @keydown.enter.prevent="onButtonKeydown"
            @keydown.space.prevent="onButtonKeydown"
            v-if="!isSuccess"
          >
            {{ $t('login.reset_password') }}
          </a>
        </p>
        <p class="error" v-if="isError">
          {{ $t('login.reset_password_failed') }}
        </p>
        <p class="success" v-if="isSuccess">
          {{ $t('login.reset_password_succeed') }}
        </p>
        <p class="has-text-centered">
          <router-link :to="{ name: 'login' }">
            <span v-if="isSuccess">
              {{ $t('login.back_to_login') }}
            </span>
          </router-link>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { MailIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { isSendingEnter } from '@/lib/keyboard'

// Composables
// --------------------------------------------------------------------------

const { t } = useI18n()
const store = useStore()

// State
// --------------------------------------------------------------------------

const email = ref('')
const emailFieldRef = ref(null)
const isError = ref(false)
const isLoading = ref(false)
const isSuccess = ref(false)

// Computed
// --------------------------------------------------------------------------

const isDarkTheme = computed(() => store.getters.isDarkTheme)

// Functions
// --------------------------------------------------------------------------

const confirmResetPassword = async () => {
  if (!email.value) {
    emailFieldRef.value.focus()
    return
  }
  isLoading.value = true
  isError.value = false
  isSuccess.value = false
  try {
    await store.dispatch('resetPassword', email.value)
    isSuccess.value = true
  } catch {
    isError.value = true
  }
  isLoading.value = false
}

const onEmailEnter = event => {
  if (isSendingEnter(event)) {
    confirmResetPassword()
  }
}

const onButtonKeydown = event => {
  if (!event.repeat) {
    confirmResetPassword()
  }
}

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  email.value = store.state.login.email
})

// Head
// --------------------------------------------------------------------------

useHead({ title: computed(() => t('login.first_connection_title')) })
</script>

<style lang="scss" scoped>
.input {
  height: 3em;
  padding: var(--space-6);
  border-radius: var(--radius-lg);

  &::placeholder {
    color: var(--text-placeholder);
  }

  &:focus {
    border: 1px solid $green;
  }
}

.button {
  border-radius: var(--radius-lg);
}

// The corners of the login and reset password boxes.
.hero .container .box {
  border-radius: var(--radius-lg);
}

img {
  width: 150px;
}
</style>
