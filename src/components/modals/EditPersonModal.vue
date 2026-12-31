<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <form @submit.prevent="save('confirm')">
      <div class="warning-text mb2" v-if="isUserLimitWarning">
        {{ $t('people.user_limit_error') }}
      </div>
      <text-field
        ref="nameField"
        :errored="form.first_name && !isValidName"
        :label="isBot ? $t('bots.fields.name') : $t('people.fields.first_name')"
        :disabled="personToEdit.is_generated_from_ldap"
        v-model.trim="form.first_name"
      />
      <text-field
        :label="$t('people.fields.last_name')"
        :disabled="personToEdit.is_generated_from_ldap"
        v-model.trim="form.last_name"
        v-if="!isBot"
      />
      <text-field
        type="email"
        :errored="form.email && !isValidEmail"
        :error-text="emailErrorText"
        :label="$t('people.fields.email')"
        :description="isCurrentUser ? $t('people.own_email_hint') : ''"
        :disabled="personToEdit.is_generated_from_ldap || isCurrentUser"
        v-model.trim="form.email"
        @update:model-value="$emit('reset-error', 'email')"
        v-if="!isBot"
      />
      <text-field
        :label="$t('people.fields.phone')"
        v-model.trim="form.phone"
        v-if="!isBot"
      />
      <date-field
        :label="$t('bots.fields.expiration_date')"
        :min-date="today"
        :disabled="isEditing"
        v-model="form.expiration_date"
        v-if="isBot"
      />
      <combobox
        :label="$t('people.fields.role')"
        :options="roleOptions"
        locale-key-prefix="people.role."
        v-model="form.role"
      />
      <combobox
        :label="$t('people.fields.position')"
        :options="positionOptions"
        locale-key-prefix="people.position."
        v-model="form.position"
        v-if="!isBot"
      />
      <combobox
        :label="$t('people.fields.seniority')"
        :options="seniorityOptions"
        locale-key-prefix="people.seniority."
        v-model="form.seniority"
        v-if="!isBot"
      />
      <text-field
        type="number"
        :label="$t('people.fields.daily_salary')"
        v-model="form.daily_salary"
        v-if="!isBot"
      />
      <combobox
        :label="$t('people.fields.contract')"
        :options="contractOptions"
        locale-key-prefix="people.contract."
        v-model="form.contract_type"
        v-if="!isBot && form.role !== 'client'"
      />
      <div class="departments field">
        <label class="label">{{ $t('people.fields.departments') }}</label>
        <p
          class="empty mb1"
          v-if="form.departments && form.departments.length === 0"
        >
          {{
            isBot
              ? $t('bots.departments_empty')
              : $t('people.departments_empty')
          }}
        </p>
        <div
          class="department-element mb1 mt05"
          :key="departmentId"
          role="button"
          tabindex="0"
          @click="removeDepartment(departmentId)"
          @keydown.enter.prevent="removeDepartment(departmentId)"
          @keydown.space.prevent="removeDepartment(departmentId)"
          v-for="departmentId in form.departments"
        >
          <department-name
            :department="departmentMap.get(departmentId)"
            v-if="departmentId"
          />
        </div>
        <div class="flexrow">
          <combobox-department
            :aria-label="$t('people.fields.departments')"
            class="flexrow-item"
            :selectable-departments="selectableDepartments"
            v-model="selectedDepartment"
            v-if="selectableDepartments.length > 0"
          />
          <button
            class="button is-success flexrow-item"
            :disabled="selectedDepartment === null"
            type="button"
            @click="addDepartment"
            v-if="selectableDepartments.length > 0"
          >
            {{ $t('main.add') }}
          </button>
        </div>
      </div>
      <combobox-studio
        class="field"
        :label="$t('people.fields.studio')"
        v-model="form.studio_id"
        v-if="!isBot"
      />
      <combobox
        :label="$t('people.fields.country')"
        :options="countryOptions"
        v-model="form.country"
        v-if="showCountryField"
      />
      <combobox
        :label="$t('people.fields.active')"
        :options="activeOptions"
        :disabled="personToEdit.is_generated_from_ldap"
        v-model="form.active"
      />

      <div class="field" v-if="isEditing && !isBot && canBeInvited">
        <label class="label">Invitation</label>
        <div>
          <button-simple
            icon="send"
            :text="$t('people.invite')"
            :is-loading="isInviteLoading"
            :disabled="!isValidEmail"
            type="button"
            @click="invite"
          />
          <button-simple
            icon="link"
            :text="$t('people.copy_invite_link')"
            :is-loading="isInviteLinkLoading"
            :disabled="!isValidEmail"
            type="button"
            @click="copyInviteLink"
          />
        </div>
      </div>

      <div class="has-text-right">
        <button
          class="button is-primary"
          :class="{
            'is-loading': isCreateInviteLoading
          }"
          :disabled="!isValidForm"
          type="button"
          @click="save('confirm-invite')"
          v-if="!isEditing && !isBot && isFormActive"
        >
          {{ $t('people.create_invite') }}
        </button>
        <button
          class="button is-primary"
          :class="{
            'is-loading': isLoading
          }"
          :disabled="!isValidForm"
          type="submit"
        >
          {{
            !isEditing
              ? isBot
                ? $t('bots.create')
                : $t('people.create')
              : isBot
                ? $t('bots.confirm_edit')
                : $t('people.confirm_edit')
          }}
        </button>
        <button class="button is-link" type="button" @click="$emit('cancel')">
          {{ $t('main.cancel') }}
        </button>
      </div>

      <div class="success has-text-right mt1" v-if="isInvitationSuccess">
        {{ $t('people.invite_success') }}
      </div>
      <div class="error has-text-right mt1" v-if="isInvitationError">
        {{ $t('people.invite_error') }}
      </div>
      <div class="success has-text-right mt1" v-if="isInviteLinkCopied">
        {{ $t('people.invite_link_copied') }}
      </div>
      <div class="error has-text-right mt1" v-if="isInviteLinkError">
        {{ $t('people.invite_link_error') }}
      </div>
      <div class="error has-text-right mt1" v-if="isInviteLinkRefused">
        {{ $t('people.invite_link_refused') }}
      </div>
      <div class="error has-text-right mt1" v-if="isUserLimitError">
        {{ $t('people.user_limit_error') }}
      </div>
      <div class="error has-text-right mt1" v-if="isError">
        {{ $t('people.create_error') }}
      </div>
    </form>
  </base-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useTime } from '@/composables/time'
import { getCountryOptions } from '@/lib/countries'
import { localeCode } from '@/lib/lang'

import BaseModal from '@/components/modals/BaseModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxStudio from '@/components/widgets/ComboboxStudio.vue'
import DateField from '@/components/widgets/DateField.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'
import TextField from '@/components/widgets/TextField.vue'

const { t } = useI18n()
const { today } = useTime()
const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: false },
  isBot: { type: Boolean, default: false },
  isCreateInviteLoading: { type: Boolean, default: false },
  isEmailDomainError: { type: Boolean, default: false },
  isEmailFormatError: { type: Boolean, default: false },
  isEmailInUseError: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isInvitationError: { type: Boolean, default: false },
  isInvitationSuccess: { type: Boolean, default: false },
  isInviteLoading: { type: Boolean, default: false },
  isInviteLinkLoading: { type: Boolean, default: false },
  isInviteLinkCopied: { type: Boolean, default: false },
  isInviteLinkError: { type: Boolean, default: false },
  isInviteLinkRefused: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  isUserLimitError: { type: Boolean, default: false },
  isUserLimitReached: { type: Boolean, default: false },
  personToEdit: { type: Object, default: () => ({}) }
})

// emitForm() emits one of 'confirm' / 'confirm-invite' / 'invite' dynamically,
// so vue/no-unused-emit-declarations can't statically prove they're used.
/* eslint-disable vue/no-unused-emit-declarations */
const emit = defineEmits([
  'cancel',
  'confirm',
  'confirm-invite',
  'copy-invite-link',
  'invite',
  'reset-error'
])
/* eslint-enable vue/no-unused-emit-declarations */

const activeOptions = computed(() => [
  { label: t('main.yes'), value: 'true' },
  { label: t('main.no'), value: 'false' }
])

const countryOptions = computed(() => getCountryOptions(localeCode.value))

const contractOptions = [
  { label: 'open-ended', value: 'open-ended' },
  { label: 'fixed-term', value: 'fixed-term' },
  { label: 'short-term', value: 'short-term' },
  { label: 'freelance', value: 'freelance' },
  { label: 'apprentice', value: 'apprentice' },
  { label: 'internship', value: 'internship' }
]

const roleOptions = [
  { label: 'user', value: 'user' },
  { label: 'supervisor', value: 'supervisor' },
  { label: 'manager', value: 'manager' },
  { label: 'client', value: 'client' },
  { label: 'vendor', value: 'vendor' },
  { label: 'admin', value: 'admin' }
]

const positionOptions = [
  { label: '', value: null },
  { label: 'artist', value: 'artist' },
  { label: 'supervisor', value: 'supervisor' },
  { label: 'lead', value: 'lead' }
]

const seniorityOptions = [
  { label: '', value: null },
  { label: 'senior', value: 'senior' },
  { label: 'mid', value: 'mid' },
  { label: 'junior', value: 'junior' }
]

const form = ref({
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  role: 'user',
  position: 'artist',
  seniority: 'mid',
  daily_salary: 0,
  contract_type: 'open-ended',
  active: 'true',
  departments: [],
  studio_id: null,
  country: null,
  expiration_date: null,
  is_bot: false
})
const nameField = ref(null)
const selectedDepartment = ref(null)

const departments = computed(() => store.getters.departments)
const departmentMap = computed(() => store.getters.departmentMap)
const people = computed(() => store.getters.people)
const user = computed(() => store.getters.user)

const isEditing = computed(() => Boolean(props.personToEdit?.id))

const isFormActive = computed(
  () => form.value.active === 'true' || form.value.active === true
)

// Zou refuses an active account past the seat limit, on creation and on
// reactivation. After a refused save, the error next to the buttons says it.
// Hidden during a save: Create and invite counts the new account before the
// form closes, so its last seat would read as a refusal.
const isUserLimitWarning = computed(
  () =>
    props.isUserLimitReached &&
    !props.isUserLimitError &&
    !props.isLoading &&
    !props.isCreateInviteLoading &&
    isFormActive.value &&
    !(isEditing.value && props.personToEdit.active)
)

// An inactive account cannot log in, and an LDAP account logs in with the
// password of its directory: an invitation would lead them nowhere. The
// invitation buttons do not save the form, hence the stored account.
const canBeInvited = computed(
  () => props.personToEdit.active && !props.personToEdit.is_generated_from_ldap
)

// Zou asks for the current password to change one's own email: the profile
// page does that.
const isCurrentUser = computed(
  () => isEditing.value && props.personToEdit.id === user.value.id
)

// Country feeds the carbon footprint calculation; hidden for bots/clients (guests never reach this modal).
const showCountryField = computed(
  () => !props.isBot && form.value.role !== 'client'
)

const modalTitle = computed(() => {
  if (isEditing.value) {
    const prefix = props.isBot ? t('bots.edit_title') : t('people.edit_title')
    return `${prefix} ${props.personToEdit.full_name}`
  }
  return props.isBot ? t('bots.new_bot') : t('people.new_person')
})

const selectableDepartments = computed(() =>
  departments.value.filter(d => !form.value.departments.includes(d.id))
)

const isValidName = computed(() => Boolean(form.value.first_name?.length))

const isUniqEmail = computed(
  () =>
    !people.value.some(
      person =>
        !person.is_bot &&
        person.email === form.value.email &&
        (!props.personToEdit || props.personToEdit.email !== person.email)
    )
)

const isValidEmail = computed(() => {
  if (!form.value.email?.length) return false
  // A dotless domain, like "jdoe@studio", is left to Zou: it accepts one
  // where the instance does not check deliverability.
  const emailRegex =
    /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,})|([a-zA-Z\-0-9]+))$/
  if (!emailRegex.test(form.value.email)) return false
  if (form.value.is_bot) return true
  return (
    isUniqEmail.value &&
    !props.isEmailDomainError &&
    !props.isEmailFormatError &&
    !props.isEmailInUseError
  )
})

const isValidForm = computed(() => isValidName.value && isValidEmail.value)

const emailErrorText = computed(() => {
  if (props.isEmailDomainError) return t('people.email_domain_error')
  if (props.isEmailFormatError) {
    return t('playlists.share_modal.invite_invalid_email')
  }
  if (props.isEmailInUseError || !isUniqEmail.value) {
    return t('people.email_exist_error')
  }
  return ''
})

const emitForm = event => {
  if (!isValidForm.value) return
  emit(event, {
    ...form.value,
    last_name: form.value.last_name || '',
    active: isFormActive.value,
    // Don't store a country for excluded roles (field hidden but value kept).
    country: showCountryField.value ? form.value.country : null
  })
}

// A button that spins only stops the mouse, and on itself: Enter or the other
// button would create the person again.
const save = event => {
  if (!props.isLoading && !props.isCreateInviteLoading) emitForm(event)
}

const invite = () => {
  if (!props.isInviteLoading) emitForm('invite')
}

const copyInviteLink = () => {
  if (!props.isInviteLinkLoading) emitForm('copy-invite-link')
}

const addDepartment = () => {
  form.value.departments.push(selectedDepartment.value)
  selectedDepartment.value = null
}

const removeDepartment = idToRemove => {
  const index = form.value.departments.indexOf(idToRemove)
  if (index >= 0) form.value.departments.splice(index, 1)
}

const resetForm = () => {
  if (isEditing.value) {
    const p = props.personToEdit
    form.value = {
      first_name: p.first_name,
      last_name: p.last_name,
      email: p.email,
      phone: p.phone,
      role: p.role,
      position: p.position,
      seniority: p.seniority,
      daily_salary: p.daily_salary,
      contract_type: p.contract_type,
      active: p.active ? 'true' : 'false',
      departments: [...(p.departments || [])],
      studio_id: p.studio_id,
      country: p.country || null,
      expiration_date: p.expiration_date,
      is_bot: p.is_bot,
      notifications_enabled: p.notifications_enabled ? 'true' : 'false',
      notifications_slack_enabled: p.notifications_slack_enabled
        ? 'true'
        : 'false',
      notifications_mattermost_enabled: p.notifications_mattermost_enabled
        ? 'true'
        : 'false',
      notifications_discord_enabled: p.notifications_discord_enabled
        ? 'true'
        : 'false'
    }
  } else {
    form.value = {
      role: 'user',
      position: 'artist',
      seniority: 'mid',
      daily_salary: 0,
      contract_type: 'open-ended',
      active: 'true',
      departments: [],
      studio_id: null,
      country: null,
      expiration_date: null,
      is_bot: props.isBot,
      email: props.isBot ? user.value.email : null
    }
  }
}

watch(() => props.personToEdit, resetForm, { immediate: true })

watch(
  () => props.active,
  active => {
    if (active) {
      setTimeout(() => {
        nameField.value?.focus()
      }, 100)
    }
  },
  { immediate: true }
)
</script>

<style lang="scss" scoped>
.department-element {
  display: inline-block;
  margin-right: var(--space-1);
  cursor: pointer;
}

.empty {
  color: var(--text);
  font-style: italic;
}

@media screen and (max-width: 768px) {
  // the list of the departments, then its button
  .flexrow {
    flex-wrap: wrap;
    row-gap: var(--space-2);
  }

  // a select is as wide as its longest option
  :deep(.select),
  :deep(select) {
    max-width: 100%;
  }
}
</style>
