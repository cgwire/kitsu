<template>
  <combobox-options
    :options="options"
    thin
    :title="$t('entities.display_options')"
  >
    <template #icon>
      <sliders-horizontal-icon
        class="display-icon"
        :size="16"
        :stroke-width="1.5"
        aria-hidden="true"
      />
    </template>
  </combobox-options>
</template>

<script setup>
import { SlidersHorizontalIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import ComboboxOptions from '@/components/widgets/ComboboxOptions.vue'

const props = defineProps({
  type: {
    type: String,
    required: true
  },
  hasLinkedAssets: {
    type: Boolean,
    default: false
  },
  isAllEpisodes: {
    type: Boolean,
    default: false
  }
})

const { t } = useI18n()
const store = useStore()

const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)

const options = computed(() => {
  const isTaskType = props.type.includes('tasktype-')

  return [
    {
      label: t('tasks.show_assignations'),
      value: 'showAssignations',
      when: !isTaskType && !isCurrentUserClient.value
    },
    {
      label: t('tasks.show_infos'),
      value: 'showInfos',
      when: !isTaskType
    },
    {
      label: t('tasks.big_thumbnails'),
      value: 'bigThumbnails',
      when: !isTaskType
    },
    {
      label: t('tasks.show_contact_sheet'),
      value: 'contactSheetMode'
    },
    {
      label: t('tasks.full_task_type_names'),
      value: 'fullTaskTypeNames',
      when: !isTaskType && !isCurrentUserClient.value
    },
    {
      label: t('tasks.show_section_stats'),
      value: 'showSectionStats',
      when: ['asset', 'shot'].includes(props.type)
    },
    {
      label: t('shots.show_timecode'),
      value: 'inOutTimecode',
      when: props.type === 'shot'
    },
    {
      label: t('breakdown.show_library'),
      value: 'showSharedAssets',
      when: props.type === 'asset' && !isCurrentUserClient.value
    },
    {
      label: t('assets.show_linked'),
      value: 'showLinkedAssets',
      when:
        (props.type === 'asset' || props.type === 'tasktype-asset') &&
        props.hasLinkedAssets &&
        !props.isAllEpisodes
    }
  ]
    .filter(opt => opt.when !== false)
    .map(({ label, value }) => ({ label, value }))
})
</script>

<style lang="scss" scoped>
.display-icon {
  margin-right: var(--icon-gap);
}
</style>
