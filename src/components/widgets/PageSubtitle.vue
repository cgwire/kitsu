<template>
  <h2 class="subtitle">{{ text }}</h2>
</template>

<script setup>
defineProps({
  text: {
    default: '',
    type: String
  }
})
</script>

<style lang="scss" scoped>
h2.subtitle {
  border: 0;
  margin-top: var(--space-10);
  margin-bottom: var(--space-5);
}
</style>
