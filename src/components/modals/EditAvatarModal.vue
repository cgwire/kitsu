<template>
  <change-avatar-modal
    :active="active"
    :error-text="errorText"
    :is-error="isError"
    :is-loading="isUpdating"
    :title="$t('profile.avatar.title')"
    @cancel="close"
    @confirm="emit('update', $event)"
  >
    <p class="has-text-centered mt1" v-if="person.has_avatar">
      <button
        class="button is-link remove-avatar"
        :disabled="isUpdating || isDeleting"
        type="button"
        @click="emit('delete')"
      >
        <template v-if="isDeleting">
          <spinner class="mr05" :size="20" />
          {{ $t('profile.avatar.removing') }}
        </template>
        <template v-else>{{ $t('profile.clear_avatar') }}</template>
      </button>
    </p>
  </change-avatar-modal>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import ChangeAvatarModal from '@/components/modals/ChangeAvatarModal.vue'
import Spinner from '@/components/widgets/Spinner.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  active: { type: Boolean, default: false },
  errorText: { type: String, default: '' },
  isDeleting: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isUpdating: { type: Boolean, default: false },
  person: { type: Object, required: true }
})

const emit = defineEmits(['close', 'delete', 'update'])

// Functions
// --------------------------------------------------------------------------
const close = () => {
  if (props.isUpdating || props.isDeleting) return
  emit('close')
}
</script>
