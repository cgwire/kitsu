<template>
  <td>
    <div class="flexrow" v-if="person">
      <people-avatar :is-link="true" :person="person" />
      <div class="filler">
        <people-name class="name" :person="person" with-link />
        <div
          v-if="person.email && !person.is_bot && !person.is_guest"
          class="email nowrap"
        >
          {{ person.email }}
          <span
            class="copy-icon"
            :title="$t('main.copy')"
            role="button"
            tabindex="0"
            @click="copyEmail"
            @keydown.enter.prevent="copyEmail"
            @keydown.space.prevent="copyEmail"
          >
            <copy-icon :size="12" />
          </span>
        </div>
        <div
          v-else-if="person.is_guest && person.created_at"
          class="email nowrap"
          :title="$t('people.fields.created_at')"
        >
          {{ formatDisplayDate(person.created_at, dateFormat) }}
        </div>
      </div>
      <span
        class="tag"
        :title="$t('profile.two_factor_authentication.enabled')"
        v-if="isCurrentUserAdmin && twoFAEnabled"
      >
        <shield-check-icon class="mr05" :size="15" /> 2FA
      </span>
    </div>
  </td>
</template>

<script setup>
import { CopyIcon, ShieldCheckIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useStore } from 'vuex'

import { formatDisplayDate } from '@/lib/time'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'

const props = defineProps({
  person: {
    type: Object,
    required: true
  }
})

const store = useStore()

const dateFormat = computed(() => store.getters.dateFormat)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)

const twoFAEnabled = computed(
  () =>
    props.person?.email_otp_enabled ||
    props.person?.totp_enabled ||
    props.person?.fido_enabled
)

async function copyEmail() {
  await navigator.clipboard.writeText(props.person.email)
}
</script>

<style lang="scss" scoped>
.flexrow {
  column-gap: var(--space-3);
}

.name {
  font-weight: 600;
}

.email {
  display: flex;
  align-items: center;
  gap: var(--space-2);

  .copy-icon {
    opacity: 0;
    cursor: pointer;
    transition:
      opacity var(--duration-fast),
      transform var(--duration-fast);

    &:active {
      transform: scale(0.8);
    }
  }

  &:hover .copy-icon {
    opacity: 0.5;

    &:hover {
      opacity: 1;
    }
  }
}

.tag {
  background: $light-green;
  color: $white;
  font-weight: 600;
}
</style>
