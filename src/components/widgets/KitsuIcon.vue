<template>
  <span
    class="kitsu-icon"
    :class="{ active }"
    :aria-hidden="title ? undefined : 'true'"
    :aria-label="title"
    :role="title ? 'img' : undefined"
    :style="style"
    :title="title"
  ></span>
</template>

<script setup>
import { computed } from 'vue'

import addThumbnail from '@/assets/icons/add-thumbnail.svg'
import annotations from '@/assets/icons/annotations.svg'
import assetTypeStats from '@/assets/icons/asset-stats.svg'
import automations from '@/assets/icons/automations.svg'
import bigThumbnail from '@/assets/icons/big-thumbnail.svg'
import breakdown from '@/assets/icons/breakdown.svg'
import edits from '@/assets/icons/edits.svg'
import search from '@/assets/icons/entity-search.svg'
import episodeStats from '@/assets/icons/episode-stats.svg'
import episodes from '@/assets/icons/episodes.svg'
import exportLines from '@/assets/icons/export-lines.svg'
import importIcon from '@/assets/icons/import-csv.svg'
import importEdl from '@/assets/icons/import-edl.svg'
import importFiles from '@/assets/icons/import-files.svg'
import laser from '@/assets/icons/laser.svg'
import myProductions from '@/assets/icons/my-productions.svg'
import newsFeed from '@/assets/icons/news.svg'
import playlists from '@/assets/icons/playlists.svg'
import quota from '@/assets/icons/quotas.svg'
import sequenceStats from '@/assets/icons/sequence-stats.svg'
import sequences from '@/assets/icons/sequences.svg'
import shots from '@/assets/icons/shots.svg'
import taskStatus from '@/assets/icons/task-status.svg'
import taskTypes from '@/assets/icons/task-types.svg'
import teamSchedule from '@/assets/icons/team-schedule.svg'
import textIcon from '@/assets/icons/text.svg'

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
  active: {
    default: false,
    type: Boolean
  }
})

const style = computed(() => ({ '--icon': `url("${icons[props.name]}")` }))
</script>

<style lang="scss" scoped>
// The drawing is a mask over the color of the text: the icon follows its
// label in both themes, as a Lucide icon does. Its size is in app.scss.
.kitsu-icon {
  background-color: currentColor;
  display: inline-block;
  flex-shrink: 0;
  mask: var(--icon) center / contain no-repeat;
}

.active {
  color: var(--text-selected);
}
</style>
