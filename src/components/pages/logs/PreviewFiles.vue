<template>
  <panel-layout class="preview-files">
    <template #tabs>
      <slot />
    </template>
    <template #filters>
      <p class="flexrow">
        <em class="flexrow-item">{{ $t('logs.preview_files.explanation') }}</em>
        <span class="filler"></span>
        <button-simple
          icon="refresh"
          :is-loading="loading.previewFiles"
          :title="$t('main.reload')"
          @click="reload"
        />
      </p>
    </template>
    <template #list>
      <list-loading-skeleton
        :cells="5"
        :with-actions="false"
        v-if="loading.previewFiles"
      />
      <p class="empty" v-else-if="!previewFiles.length">
        {{ $t('logs.preview_files.empty_list') }}
      </p>
      <template v-else>
        <preview-file-list
          :preview-files="previewFiles"
          :is-loading="loading.previewFiles"
          @mark-broken-clicked="markBrokenClicked"
        />
        <div class="has-text-centered" v-if="hasMorePreviewFiles">
          <button-simple
            :is-loading="loading.morePreviewFiles"
            :text="$t('main.load_more')"
            @click="loadMorePreviewFiles"
          />
        </div>
      </template>
    </template>
  </panel-layout>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useStore } from 'vuex'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import PreviewFileList from '@/components/lists/PreviewFileList.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ListLoadingSkeleton from '@/components/widgets/ListLoadingSkeleton.vue'

const PAGE_SIZE = 100

const store = useStore()

// State

const hasMorePreviewFiles = ref(false)
const previewFiles = ref([])
const loading = reactive({
  previewFiles: false,
  morePreviewFiles: false
})

// Functions

const reload = async () => {
  previewFiles.value = []
  loading.previewFiles = true
  try {
    const result = await store.dispatch('getRunningPreviewFiles', {
      limit: PAGE_SIZE
    })
    previewFiles.value = result
    hasMorePreviewFiles.value = result.length >= PAGE_SIZE
  } catch (err) {
    console.error(err)
  } finally {
    loading.previewFiles = false
  }
}

const loadMorePreviewFiles = async () => {
  if (!previewFiles.value.length) return

  loading.morePreviewFiles = true
  const lastPreviewFileId = previewFiles.value[previewFiles.value.length - 1].id
  try {
    const result = await store.dispatch('getRunningPreviewFiles', {
      limit: PAGE_SIZE,
      lastPreviewFileId
    })
    previewFiles.value = [...previewFiles.value, ...result]
    hasMorePreviewFiles.value = result.length >= PAGE_SIZE
  } catch (err) {
    console.error(err)
  } finally {
    loading.morePreviewFiles = false
  }
}

const markBrokenClicked = async previewFileId => {
  const previewFile = previewFiles.value.find(p => p.id === previewFileId)
  previewFile.status = 'broken'
  await store.dispatch('markPreviewFileAsBroken', previewFileId)
}

// Lifecycle

onMounted(reload)
</script>

<style lang="scss" scoped>
// the list has no scrolling frame of its own: the panel scrolls it, with the
// button that loads more
.preview-files :deep(.list-panel) {
  overflow-y: auto;
}

.empty {
  color: var(--text);
  font-size: var(--font-size-lg);
  font-weight: 500;
  margin-top: var(--space-4);
  text-align: center;
}

em {
  color: var(--text);
}

// on a phone the message has the size of the text
@media screen and (max-width: 768px) {
  .empty {
    font-size: var(--font-size-md);
  }
}
</style>
