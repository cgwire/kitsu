<template>
  <div
    class="markdown-viewer"
    :style="{
      height: defaultHeight ? `${defaultHeight}px` : '100%'
    }"
  >
    <div class="markdown-wrapper" v-show="!isLoading">
      <div class="markdown-content" v-html="renderedHtml"></div>
    </div>
    <div class="overlay" v-if="isLoading">
      <spinner is-white class="spinner" />
    </div>
    <div class="overlay" v-else-if="hasError">
      {{ t('preview.broken') }}
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { renderMarkdown } from '@/lib/render'

import Spinner from '@/components/widgets/Spinner.vue'

const { t } = useI18n()
const store = useStore()

const props = defineProps({
  preview: {
    type: Object,
    required: true
  },
  defaultHeight: {
    type: Number,
    default: 600
  },
  urlPrefix: {
    type: String,
    default: null
  }
})

// State

const isLoading = ref(true)
const hasError = ref(false)
const rawContent = ref('')

// Computed

const renderedHtml = computed(() =>
  renderMarkdown(rawContent.value, { allowChecklist: true })
)

// Functions

const loadContent = async () => {
  if (!props.preview?.id) return
  isLoading.value = true
  hasError.value = false
  try {
    rawContent.value = await store.dispatch('loadPreviewFileText', {
      previewId: props.preview.id,
      extension: 'md',
      urlPrefix: props.urlPrefix
    })
  } catch (err) {
    console.error('Failed to load markdown preview', err)
    hasError.value = true
  }
  isLoading.value = false
}

// Watchers

watch(() => props.preview?.id, loadContent, { immediate: true })
</script>

<style lang="scss" scoped>
.markdown-viewer {
  position: relative;
  display: flex;
  overflow: hidden;
  width: 100%;
}

.markdown-wrapper {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
  background: var(--background);
  color: var(--text);
  width: 100%;
}

.markdown-content {
  max-width: 800px;
  margin: 0 auto;
  line-height: 1.6;
  text-align: left;

  :deep(h1),
  :deep(h2),
  :deep(h3) {
    margin-top: var(--space-5);
    margin-bottom: var(--space-2);
    border-bottom: 1px solid var(--text-alt);
    padding-bottom: var(--space-1);
    color: var(--text);
  }

  :deep(h1) {
    font-size: var(--font-size-2xl);
  }

  :deep(h2) {
    font-size: var(--font-size-xl);
  }

  :deep(h3) {
    font-size: var(--font-size-lg);
    border-bottom: 0;
  }

  :deep(p) {
    margin-bottom: var(--space-4);
  }

  :deep(code) {
    background: var(--background-alt);
    padding: var(--space-1) var(--space-1);
    border-radius: var(--radius-xs);
    font-size: var(--font-size-sm);
  }

  :deep(pre) {
    background: var(--background-alt);
    padding: var(--space-4);
    border-radius: var(--radius-sm);
    overflow-x: auto;
    margin-bottom: var(--space-4);

    code {
      background: none;
      padding: 0;
    }
  }

  :deep(blockquote) {
    border-left: 4px solid var(--text-alt);
    padding-left: var(--space-4);
    margin-left: 0;
    color: var(--text-alt);
  }

  :deep(table) {
    border-collapse: collapse;
    width: 100%;
    margin-bottom: var(--space-4);

    th,
    td {
      border: 1px solid var(--text-alt);
      padding: var(--space-2);
      color: var(--text);
    }

    th {
      background: transparent;
      color: var(--text);
      font-weight: 600;
    }
  }

  :deep(img) {
    max-width: 100%;
    border-radius: var(--radius-sm);
  }

  :deep(a) {
    color: $green;
  }

  :deep(ul),
  :deep(ol) {
    padding-left: var(--space-7);
    margin-bottom: var(--space-4);
  }

  :deep(li):has(> input[type='checkbox']) {
    list-style: none;
    margin-left: calc(var(--space-5) * -1);
  }

  :deep(input[type='checkbox']) {
    margin-right: var(--space-1);
  }

  :deep(hr) {
    border: 0;
    border-top: 1px solid var(--text-alt);
    margin: var(--space-7) 0;
  }
}

.overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
  color: $white;
}
</style>
