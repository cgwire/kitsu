<template>
  <img :class="{ active }" :src="imgUrl" :title="title" :alt="alt" />
</template>

<script setup>
import { computed } from 'vue'

import assetTypeStats from '@/assets/icons/fi-asset-stats.svg'
import addThumbnail from '@/assets/icons/fi-add-thumbnail.svg'
import automations from '@/assets/icons/fi-automations.svg'
import bigThumbnail from '@/assets/icons/fi-big-thumbnail.svg'
import breakdown from '@/assets/icons/fi-breakdown.svg'
import importEdl from '@/assets/icons/fi-import-edl.svg'
import importFiles from '@/assets/icons/fi-import-files.svg'
import episodes from '@/assets/icons/fi-episodes.svg'
import edits from '@/assets/icons/fi-edits.svg'
import episodeStats from '@/assets/icons/fi-episode-stats.svg'
import myProductions from '@/assets/icons/fi-my-productions.svg'
import newsFeed from '@/assets/icons/fi-news.svg'
import playlists from '@/assets/icons/fi-playlists.svg'
import quota from '@/assets/icons/fi-quotas.svg'
import search from '@/assets/icons/fi-entity-search.svg'
import shots from '@/assets/icons/fi-shots.svg'
import sequences from '@/assets/icons/fi-sequences.svg'
import sequenceStats from '@/assets/icons/fi-sequence-stats.svg'
import taskStatus from '@/assets/icons/fi-task-status.svg'
import taskTypes from '@/assets/icons/fi-task-types.svg'
import teamSchedule from '@/assets/icons/fi-team-schedule.svg'

// Player icons

import annotations from '@/assets/icons/fi-annotations.svg'
import exportLines from '@/assets/icons/fi-export-lines.svg'
import importIcon from '@/assets/icons/fi-import-csv.svg'
import textIcon from '@/assets/icons/fi-text.svg'
import laser from '@/assets/icons/fi-laser.svg'

const icons = {
  'add-thumbnail': addThumbnail,
  assetTypes: assetTypeStats,
  automations,
  'big-thumbnail': bigThumbnail,
  breakdown,
  episodes,
  'episode-stats': episodeStats,
  edits,
  'export-lines': exportLines,
  import: importIcon,
  'import-edl': importEdl,
  'import-files': importFiles,
  laser,
  'my-productions': myProductions,
  newsFeed,
  playlists,
  quota,
  pen: annotations,
  'sequence-stats': sequenceStats,
  search,
  shots,
  sequences,
  'task-status': taskStatus,
  'task-types': taskTypes,
  'team-schedule': teamSchedule,
  type: textIcon
}

const props = defineProps({
  name: {
    required: true,
    type: String
  },
  title: {
    type: String
  },
  alt: {
    type: String
  },
  active: {
    default: false,
    type: Boolean
  }
})

const imgUrl = computed(() => {
  return icons[props.name]
})
</script>

<style lang="scss" scoped>
.dark {
  img {
    filter: brightness(90);
  }
}

img {
  filter: brightness(1.5);
}

img.active {
  filter: invert(59%) sepia(38%) saturate(660%) hue-rotate(201deg)
    brightness(95%) contrast(93%);
  box-shadow: none;
}
</style>
