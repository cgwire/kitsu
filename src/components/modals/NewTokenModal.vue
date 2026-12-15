<template>
  <div class="modal" :class="{ 'is-active': active }">
    <!--
      Background click intentionally has no @click handler — accidental
      dismissal would lose an unrecoverable token. Escape still cancels
      via useModal.
    -->
    <div class="modal-background"></div>
    <div class="modal-content">
      <div class="box">
        <h2 class="title">
          {{ $t('bots.new_token_title', { name: person.full_name }) }}
        </h2>

        <form class="form" @submit.prevent v-if="!person.access_token">
          <p class="mb2 warning-text">
            <alert-triangle-icon class="icon mr05 warning" />
            {{ $t('bots.new_token_warning') }}
          </p>
          <date-field
            :label="$t('bots.fields.expiration_date')"
            :min-date="today"
            v-model="form.expiration_date"
          />
          <div class="flexrow right">
            <button
              class="button flexrow-item is-primary"
              :disabled="!isValidExpirationDate"
              @click="generateToken"
            >
              {{ $t('bots.generate') }}
            </button>
            <button
              class="button flexrow-item is-link"
              @click="$emit('cancel')"
            >
              {{ $t('main.cancel') }}
            </button>
          </div>
        </form>

        <template v-else>
          <p class="mb2 warning-text">
            <alert-triangle-icon class="icon mr05 warning" />
            {{ $t('bots.copy_token_warning') }}
          </p>
          <div class="token">
            <text-field
              :disabled="!visible"
              input-class=" token-input"
              :readonly="true"
              :type="visible ? 'text' : 'password'"
              :model-value="person.access_token"
            />
            <button
              type="button"
              class="visibility-toggle"
              :aria-label="visible ? 'Hide token' : 'Show token'"
              @click="visible = !visible"
            >
              <eye-off-icon v-if="visible" class="icon" />
              <eye-icon v-else class="icon" />
            </button>
          </div>
          <div class="flexrow right">
            <Transition name="fade">
              <p class="success has-text-right mr05" v-if="message">
                {{ message }}
              </p>
            </Transition>
            <button
              class="button flexrow-item is-primary"
              @click="copyClicked"
              :disabled="!person.access_token"
            >
              {{ $t('main.copy') }}
            </button>
            <button class="button flexrow-item is-link" @click="$emit('close')">
              {{ $t('main.close') }}
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { AlertTriangleIcon, EyeIcon, EyeOffIcon } from '@lucide/vue'
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useModal } from '@/composables/modal'
import { useTime } from '@/composables/time'

import DateField from '@/components/widgets/DateField.vue'
import TextField from '@/components/widgets/TextField.vue'

const { t } = useI18n()
const { today } = useTime()

const props = defineProps({
  active: { type: Boolean, default: false },
  person: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['cancel', 'close', 'generate-token'])

useModal(toRef(props, 'active'), emit)

const form = ref({ expiration_date: null })
const message = ref(null)
const visible = ref(false)

const isValidExpirationDate = computed(
  () =>
    !form.value.expiration_date ||
    new Date(form.value.expiration_date) > new Date()
)

const generateToken = () => {
  emit('generate-token', {
    id: props.person.id,
    expiration_date: form.value.expiration_date
  })
}

const copyClicked = async () => {
  message.value = null
  await navigator.clipboard.writeText(props.person.access_token)
  message.value = t('bots.token_copied')
  setTimeout(() => {
    message.value = null
  }, 5000)
}

const resetForm = () => {
  form.value = { expiration_date: props.person.expiration_date }
  message.value = null
  visible.value = false
}

watch(
  () => props.active,
  active => {
    if (active) resetForm()
  }
)
</script>

<style lang="scss" scoped>
.warning {
  color: $orange;
}

.token {
  position: relative;

  :deep(.token-input) {
    padding-right: 50px;

    &[type='text'] {
      text-overflow: ellipsis;
    }
  }

  .visibility-toggle {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    opacity: 0.5;
    position: absolute;
    right: 15px;
    top: 15px;

    &:hover {
      opacity: 1;
    }
  }
}

.right {
  justify-content: flex-end;
}

.fade-enter-active {
  transition: var(--duration-slow) ease;
  transition-property: opacity, transform;
}
.fade-leave-active {
  transition: opacity 0.8s ease;
}
.fade-enter {
  transform: translateX(20px);
  opacity: 0;
}
.fade-leave-to {
  opacity: 0;
}
</style>
