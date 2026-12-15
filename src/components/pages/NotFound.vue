<template>
  <div class="not-found page has-text-centered">
    <img class="illustration" src="@/assets/illustrations/404.png" alt="" />
    <h1 class="title">{{ $t('not_found.title') }}</h1>
    <p>
      {{ $t('not_found.text') }}
    </p>
    <p>
      <a href="/">{{ $t('main.home') }}</a>
    </p>
  </div>
</template>

<style lang="scss" scoped>
.illustration {
  max-width: 1000px;
  margin: auto;
}

p {
  color: var(--text);
  font-size: var(--font-size-xl);
  padding-bottom: var(--space-5);

  a {
    text-decoration: underline;
  }
}

.title {
  color: var(--text);
  font-weight: 600;
  font-size: var(--font-size-2xl);
}
</style>
