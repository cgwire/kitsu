<template>
  <base-modal :active="active" :title="title" @cancel="$emit('cancel')">
    <linked-productions
      :links="links"
      :section="section"
      :tab="tab"
      v-if="links"
    />
    <p class="unrestricted" v-if="nbUnrestricted > 0">
      {{ $t('productions.usage.empty_selection', { count: nbUnrestricted }) }}
    </p>
    <div class="has-text-right">
      <button class="button is-link" @click="$emit('cancel')">
        {{ $t('main.close') }}
      </button>
    </div>
  </base-modal>
</template>

<script setup>
import BaseModal from '@/components/modals/BaseModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'

// Props / Emits
// --------------------------------------------------------------------------
defineProps({
  active: { type: Boolean, default: false },
  // the productions and templates of one item, see useLinkedProductions
  links: { type: Object, default: null },
  // the productions without selection, which use the item without a link
  nbUnrestricted: { type: Number, default: 0 },
  // see LinkedProductions
  section: { type: String, default: '' },
  tab: { type: String, required: true },
  title: { type: String, default: '' }
})

defineEmits(['cancel'])
</script>

<style lang="scss" scoped>
.unrestricted {
  color: var(--text-alt);
  margin-bottom: var(--space-4);
}
</style>
