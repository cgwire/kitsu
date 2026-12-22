<template>
  <empty-section :illustration="illustration" :text="message">
    <button-simple
      :text="buttonText"
      @click="$emit('create')"
      v-if="isCurrentUserManager && buttonText"
    />
  </empty-section>
</template>

<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'

import emptyListIllustration from '@/assets/illustrations/empty_list.png'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'

// Props / Emits

const props = defineProps({
  text: { type: String, default: '' },
  readOnlyText: { type: String, default: '' },
  buttonText: { type: String, default: '' },
  illustration: { type: String, default: emptyListIllustration }
})

defineEmits(['create'])

// Composables

const store = useStore()

// Computed

// Only admins and managers can create entities, so they are the only ones
// invited to do it. The others get a plain statement instead.
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)

const message = computed(() =>
  isCurrentUserManager.value ? props.text : props.readOnlyText || props.text
)
</script>
