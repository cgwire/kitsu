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
      'is-responsive': isResponsive,
      'is-thin': isThin
    }"
    :disabled="disabled"
    :title="title"
    :type="type"
    @click="$emit('click', $event)"
  >
    <component
      :is="lucideIcon"
      class="icon"
      :stroke-width="STROKE_WIDTHS.get(icon)"
      v-if="lucideIcon"
    />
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
  EllipsisIcon,
  EraserIcon,
  FileDigitIcon,
  FileDownIcon,
  FilmIcon,
  FunnelIcon,
  GridIcon,
  ImageIcon,
  LinkIcon,
  ListChevronsDownUpIcon,
  ListChevronsUpDownIcon,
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
  ScissorsIcon,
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
import { computed } from 'vue'

import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

const LUCIDE_ICONS = new Map([
  ['assets', BoxesIcon],
  ['attach', PaperclipIcon],
  ['back', SkipBackIcon],
  ['bell', BellIcon],
  ['box', BoxIcon],
  ['briefcase', BriefcaseIcon],
  ['calendar', CalendarIcon],
  ['calendar-plus', CalendarPlusIcon],
  ['chart', ChartLineIcon],
  ['chart-column', ChartColumnIcon],
  ['check', CheckSquareIcon],
  ['clock', ClockIcon],
  ['collapse', ListChevronsDownUpIcon],
  ['comment', MessageSquareIcon],
  ['compare', CopyIcon],
  ['delete', DeleteIcon],
  ['down', ChevronDownIcon],
  ['download', DownloadIcon],
  ['edit', EditIcon],
  ['eraser', EraserIcon],
  ['expand', ListChevronsUpDownIcon],
  ['export', FileDownIcon],
  ['file-digit', FileDigitIcon],
  ['film', FilmIcon],
  ['forward', SkipForwardIcon],
  ['funnel', FunnelIcon],
  ['grid', GridIcon],
  ['image', ImageIcon],
  ['left', ChevronLeftIcon],
  ['link', LinkIcon],
  ['list', ListIcon],
  ['loupe', ZoomInIcon],
  ['maximize', MaximizeIcon],
  ['minus', MinusIcon],
  ['more', EllipsisIcon],
  ['pause', PauseIcon],
  ['pencil', Edit2Icon],
  ['play', PlayIcon],
  ['plus', PlusIcon],
  ['redo', CornerRightDownIcon],
  ['refresh', RotateCcwIcon],
  ['remove', XIcon],
  ['repeat', RepeatIcon],
  ['right', ChevronRightIcon],
  ['save', SaveIcon],
  ['scissors', ScissorsIcon],
  ['send', SendIcon],
  ['shapes', ShapesIcon],
  ['smile', SmileIcon],
  ['soundoff', VolumeXIcon],
  ['soundon', Volume2Icon],
  ['trash', TrashIcon],
  ['triangle', TriangleIcon],
  ['undo', CornerLeftDownIcon],
  ['user-check', UserCheckIcon],
  ['waveform', AudioLinesIcon]
])

// A glyph made of many strokes reads heavier than its neighbours at the same
// width: it gets a thinner line.
const STROKE_WIDTHS = new Map([['assets', 1.25]])

const props = defineProps({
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

// Computed
// --------------------------------------------------------------------------

const lucideIcon = computed(() => LUCIDE_ICONS.get(props.icon))
</script>

<style lang="scss" scoped>
// Production builds load this CSS before Bulma and app.scss, so the rules
// that compete with their .button rules take the .button prefix to win.
.button.is-primary {
  border-radius: var(--radius-md);
}

.is-big {
  font-size: var(--font-size-xl);
  font-weight: 600;
  padding: var(--space-3) var(--space-5);
}

.button.is-medium {
  font-size: var(--font-size-md);
  height: 40px;
}

.is-thin {
  border-radius: var(--radius-sm);
  font-size: var(--font-size-2xs);
  padding: var(--space-1) var(--space-1);
}

.button.active {
  box-shadow: inset 0 0 2px 2px var(--box-shadow);
}

// Under 1000px the text of a responsive button is out of sight (see
// .visuallyhidden-touch): its icon takes the margins Bulma gives an icon alone.
@media screen and (max-width: 999px) {
  .button.is-responsive .icon:first-child:not(:last-child) {
    margin-left: calc(-1px - var(--space-1));
    margin-right: calc(-1px - var(--space-1));
  }
}

@media screen and (max-width: 768px) {
  .button .icon:first-child:not(:last-child) {
    margin-right: 0;
  }
}
</style>
