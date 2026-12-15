<template>
  <div class="has-text-centered">
    <p class="info">
      <img :src="illustration" alt="" />
    </p>
    <p class="info">{{ message }}</p>
    <button-simple
      class="level-item big-button"
      :text="buttonText"
      @click="$emit('create')"
      v-if="isCurrentUserManager && buttonText"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useStore } from 'vuex'

import emptyListIllustration from '@/assets/illustrations/empty_list.png'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'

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
  isCurrentUserManager.value ? props.text : props.readOnlyText
)
</script>

<style lang="scss" scoped>
.level-item {
  align-items: center;
  display: flex;
  flex-basis: auto;
  flex-grow: 0;
  flex-shrink: 0;
  justify-content: center;

  @media screen and (max-width: 768px) {
    &:not(:last-child) {
      margin-bottom: var(--space-3);
    }
  }
}

.info img {
  max-width: 80vh;
}

// on a phone the message has the size of the text
@media screen and (max-width: 768px) {
  .info {
    font-size: 1em;
  }
}
</style>
