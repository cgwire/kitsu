<template>
  <h1
    :class="{
      title: true,
      'hide-small-screen': true,
      bold
    }"
  >
    {{ text }}
  </h1>
</template>

<script setup>
defineProps({
  text: {
    default: '',
    type: String
  },
  bold: {
    default: false,
    type: Boolean
  }
})
</script>

<style lang="scss" scoped>
.bold {
  font-weight: 600;
}
.title {
  color: var(--text-alt);
  font-weight: 500;
  margin-bottom: 0;
}

@media screen and (max-width: 768px) {
  .title {
    font-size: var(--font-size-xl);
    letter-spacing: 0;
  }
}
</style>
