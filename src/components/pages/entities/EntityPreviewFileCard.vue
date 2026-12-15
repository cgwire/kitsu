<template>
  <div class="preview-card flexcolumn">
    <entity-preview
      :entity="{
        preview_file_id: previewFile.id,
        preview_file_extension: previewFile.extension
      }"
      :empty-height="200"
      :empty-width="300"
      :height="200"
      :preview-file-status="previewFile.status"
      :width="300"
      is-rounded-top-border
      show-movie
    />
    <div class="preview-card-data">
      <div class="flexrow">
        <span class="card-revision tag strong flexrow-item">
          v{{ previewFile.revision }}
        </span>
        <span
          class="card-file-name flexrow-item"
          :title="previewFile.original_name"
        >
          {{ previewFile.original_name }}
        </span>
        <span class="filler"></span>
        <span class="card-extension flexrow-item mr0">
          {{ previewFile.extension }}
        </span>
      </div>
      <div class="flexrow mt1">
        <span
          class="preview-status mr05"
          :title="previewFile.validation_status"
          :data-status="previewFile.validation_status"
        ></span>
        <people-avatar
          class="person"
          :person="personMap.get(previewFile.person_id)"
          :size="20"
        />
        <span class="filler"></span>
        <span
          class="card-file-size flexrow-item mr05"
          v-if="previewFile.file_size"
        >
          {{ renderFileSize(previewFile.file_size) }}B
        </span>
        <a
          class="download-button"
          :href="downloadPath"
          :title="$t('playlists.actions.download_file')"
          download
          v-if="!isCurrentUserArtist"
        >
          <download-icon class="icon is-small" />
        </a>
      </div>
    </div>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { DownloadIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useStore } from 'vuex'

import { renderFileSize } from '@/lib/render'

import EntityPreview from '@/components/widgets/EntityPreview.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

const store = useStore()

// Props
// --------------------------------------------------------------------------
const props = defineProps({
  previewFile: { type: Object, required: true }
})

// Computed
// --------------------------------------------------------------------------
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
const personMap = computed(() => store.getters.personMap)

const downloadPath = computed(() => {
  const { extension, id } = props.previewFile
  const type = extension === 'mp4' ? 'movies' : 'pictures'
  return `/api/${type}/originals/preview-files/${id}/download`
})
</script>

<style lang="scss" scoped>
.preview-card {
  background: var(--background);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  margin-right: var(--space-4);
  margin-bottom: var(--space-4);
  max-width: 300px;
  overflow: hidden;

  .card-revision {
    margin-right: var(--space-2);
  }

  .preview-card-data {
    padding: var(--space-2);
  }

  .card-file-name {
    display: inline-block;
    font-size: var(--font-size-sm);
    overflow: hidden;
    max-width: 240px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .card-extension {
    background: var(--background-alt);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-2xs);
    padding: var(--space-1) var(--space-2);
    text-transform: uppercase;
  }

  .preview-status {
    background: #aaa;
    border: 2px solid $grey;
    border-radius: 50%;
    height: 20px;
    min-width: 20px;
    width: 20px;

    &[data-status='validated'] {
      background: $light-green;
    }
    &[data-status='rejected'] {
      background: $red;
    }
  }

  .card-file-size {
    color: var(--text-light);
    font-weight: 600;
    font-size: var(--font-size-sm);
  }

  .download-button {
    padding-top: var(--space-2);
    padding-right: 0.1rem;
  }
}
</style>
