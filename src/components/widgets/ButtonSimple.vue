<template>
  <button
    class="button"
    :class="{
      active,
      'is-on': isOn,
      'is-loading': isLoading,
      'is-primary': isPrimary,
      'is-big': isBig,
      'is-medium': isMedium,
      'is-thin': isThin
    }"
    :disabled="disabled"
    :title="title"
    :type="type"
    @click="$emit('click', $event)"
  >
    <bell-icon class="icon" v-if="icon === 'bell'" />
    <briefcase-icon class="icon" v-else-if="icon === 'briefcase'" />
    <chart-line-icon class="icon" v-else-if="icon === 'chart'" />
    <chart-column-icon class="icon" v-else-if="icon === 'chart-column'" />
    <grid-icon class="icon" v-else-if="icon === 'grid'" />
    <send-icon class="icon" v-else-if="icon === 'send'" />
    <paperclip-icon class="icon" v-else-if="icon === 'attach'" />
    <corner-left-down-icon class="icon" v-else-if="icon === 'undo'" />
    <corner-right-down-icon class="icon" v-else-if="icon === 'redo'" />
    <save-icon class="icon" v-else-if="icon === 'save'" />
    <shapes-icon class="icon" v-else-if="icon === 'shapes'" />
    <plus-icon class="icon" v-else-if="icon === 'plus'" />
    <minus-icon class="icon" v-else-if="icon === 'minus'" />
    <message-square-icon class="icon" v-else-if="icon === 'comment'" />
    <download-icon class="icon" v-else-if="icon === 'download'" />
    <film-icon class="icon" v-else-if="icon === 'film'" />
    <pause-icon class="icon" v-else-if="icon === 'pause'" />
    <edit-icon class="icon" v-else-if="icon === 'edit'" />
    <image-icon class="icon" v-else-if="icon === 'image'" />
    <maximize-icon class="icon" v-else-if="icon === 'maximize'" />
    <skip-back-icon class="icon" v-else-if="icon === 'back'" />
    <skip-forward-icon class="icon" v-else-if="icon === 'forward'" />
    <chevron-down-icon class="icon" v-else-if="icon === 'down'" />
    <chevron-left-icon class="icon" v-else-if="icon === 'left'" />
    <chevron-right-icon class="icon" v-else-if="icon === 'right'" />
    <x-icon class="icon" v-else-if="icon === 'remove'" />
    <edit2-icon class="icon" v-else-if="icon === 'pencil'" />
    <list-icon class="icon" v-else-if="icon === 'list'" />
    <triangle-icon class="icon" v-else-if="icon === 'triangle'" />
    <eraser-icon class="icon" v-else-if="icon === 'eraser'" />
    <zoom-in-icon class="icon" v-else-if="icon === 'loupe'" />
    <link-icon class="icon" v-else-if="icon === 'link'" />
    <clock-icon class="icon" v-else-if="icon === 'clock'" />
    <rotate-ccw-icon class="icon" v-else-if="icon === 'refresh'" />
    <funnel-icon
      class="icon"
      :stroke-width="1.5"
      v-else-if="icon === 'funnel'"
    />
    <file-down-icon
      class="icon"
      :stroke-width="1.5"
      v-else-if="icon === 'export'"
    />
    <calendar-icon
      class="icon"
      :stroke-width="1.5"
      v-else-if="icon === 'calendar'"
    />
    <calendar-plus-icon
      class="icon"
      :stroke-width="1.5"
      v-else-if="icon === 'calendar-plus'"
    />
    <smile-icon class="icon" v-else-if="icon === 'smile'" />
    <file-digit-icon
      class="icon"
      :stroke-width="1.2"
      v-else-if="icon === 'file-digit'"
    />
    <boxes-icon class="icon" v-else-if="icon === 'assets'" />
    <box-icon class="icon" v-else-if="icon === 'box'" />
    <check-square-icon class="icon" v-else-if="icon === 'check'" />
    <copy-icon class="icon" v-else-if="icon === 'compare'" />
    <delete-icon class="icon" v-else-if="icon === 'delete'" />
    <play-icon class="icon" v-else-if="icon === 'play'" />
    <repeat-icon class="icon" v-else-if="icon === 'repeat'" />
    <trash-icon class="icon" v-else-if="icon === 'trash'" />
    <user-check-icon class="icon" v-else-if="icon === 'user-check'" />
    <volume-2-icon class="icon" v-else-if="icon === 'soundon'" />
    <volume-x-icon class="icon" v-else-if="icon === 'soundoff'" />
    <audio-lines-icon class="icon" v-else-if="icon === 'waveform'" />
    <kitsu-icon
      class="icon"
      :name="icon"
      :title="title"
      :active="active"
      v-else-if="icon !== ''"
    />
    <span
      :class="{
        'visuallyhidden-touch': isResponsive
      }"
      v-if="text"
    >
      {{ text }}
    </span>
  </button>
</template>

<script setup>
import {
  AudioLinesIcon,
  BellIcon,
  BoxIcon,
  BoxesIcon,
  BriefcaseIcon,
  CalendarIcon,
  CalendarPlusIcon,
  ChartColumnIcon,
  ChartLineIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  CornerLeftDownIcon,
  CornerRightDownIcon,
  DeleteIcon,
  DownloadIcon,
  Edit2Icon,
  EditIcon,
  EraserIcon,
  FileDigitIcon,
  FileDownIcon,
  FilmIcon,
  FunnelIcon,
  GridIcon,
  ImageIcon,
  LinkIcon,
  ListIcon,
  MaximizeIcon,
  MessageSquareIcon,
  MinusIcon,
  PaperclipIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RepeatIcon,
  RotateCcwIcon,
  SaveIcon,
  SendIcon,
  ShapesIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SmileIcon,
  TrashIcon,
  TriangleIcon,
  UserCheckIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
  ZoomInIcon
} from '@lucide/vue'

import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

defineProps({
  active: {
    default: false,
    type: Boolean
  },
  disabled: {
    default: false,
    type: Boolean
  },
  icon: {
    default: '',
    type: String
  },
  isBig: {
    default: false,
    type: Boolean
  },
  isMedium: {
    default: false,
    type: Boolean
  },
  isOn: {
    default: false,
    type: Boolean
  },
  isLoading: {
    default: false,
    type: Boolean
  },
  isPrimary: {
    default: false,
    type: Boolean
  },
  isResponsive: {
    default: false,
    type: Boolean
  },
  isThin: {
    default: false,
    type: Boolean
  },
  text: {
    type: String
  },
  title: {
    type: String
  },
  type: {
    type: String,
    validator: value => ['submit', 'button', 'reset'].includes(value)
  }
})

defineEmits(['click'])
</script>

<style lang="scss" scoped>
// Production builds load this CSS before Bulma and App.vue, so the rules
// that compete with their .button rules take the .button prefix to win.
.button.is-primary {
  border-radius: 10px;
}

.is-big {
  font-size: 1.5rem;
  font-weight: bold;
  padding: 0.5em 1em;
}

.button.is-medium {
  font-size: 1rem;
  height: 40px;
}

.is-thin {
  border-radius: 6px;
  font-size: 0.8rem;
  padding: 0.25em 0.5em;
}

.button.active {
  box-shadow: inset 0 0 2px 2px var(--box-shadow);
}

@media screen and (max-width: 768px) {
  .button .icon:first-child:not(:last-child) {
    margin-right: 0;
  }
}
</style>
