<template>
  <div class="schedule-wrapper">
    <div
      ref="scheduleRef"
      class="schedule unselectable"
      :class="[`zoom-level-${zoomLevel}`, { 'names-over': isNamesOver }]"
      :style="{ '--name-floor': `${nameFloor}px` }"
      @wheel="onScheduleWheel"
    >
      <div
        ref="entityListRef"
        class="entities"
        :class="{ 'without-milestones': !withMilestones }"
        @mousedown="startBrowsingY"
        @touchstart="
          isNamesOver ? startBrowsing($event) : startBrowsingY($event)
        "
        v-show="!hideEntities"
      >
        <div
          class="total-man-days"
          :class="{
            'without-milestones': !withMilestones
          }"
        >
          <div class="actions">
            <button
              class="button is-small is-link"
              :title="
                allExpanded ? $t('main.collapse_all') : $t('main.expand_all')
              "
              @click="$emit('expand-all')"
              v-if="showExpandAll"
            >
              <list-chevrons-down-up-icon :size="15" v-if="allExpanded" />
              <list-chevrons-up-down-icon :size="15" v-else />
            </button>
          </div>
          <span class="total-value" v-if="!hideManDays">
            {{ formatDuration(totalManDays) }} {{ durationUnit }}
          </span>
        </div>

        <div
          class="entity-name-list"
          :class="{
            'without-milestones': !withMilestones
          }"
        >
          <template v-if="isFirstLoading">
            <div
              aria-hidden="true"
              class="entity-line skeleton-line skeleton-enter"
              :key="`skeleton-${index}`"
              :style="{ '--row-index': index }"
              v-for="([name], index) in SKELETON_LINES"
            >
              <span class="skeleton-block" :style="{ width: `${name}%` }" />
            </div>
          </template>
          <div
            :key="`entity-${rootElement.id}`"
            class="timeline-element"
            v-for="rootElement in hierarchy"
          >
            <div
              class="entity-line entity-name flexrow root"
              :class="{
                expanded: rootElement.expanded,
                inactive: rootElement.inactive
              }"
              :style="entityLineStyle(rootElement, true, true)"
              v-show="!hideRoot"
            >
              <span
                class="expand flexrow-item"
                :title="
                  rootElement.expanded ? $t('main.collapse') : $t('main.expand')
                "
                :style="{
                  color: isDarkTheme ? '#EEE' : '#999',
                  'margin-top': '4px'
                }"
                role="button"
                tabindex="0"
                @click="onRootToggleClick(rootElement)"
                @keydown.enter.prevent="expandRootElement(rootElement)"
                @keydown.space.prevent="expandRootElement(rootElement)"
              >
                <chevron-right-icon v-if="!rootElement.expanded" />
                <chevron-down-icon v-else />
              </span>
              <span class="avatar flexrow-item" v-if="rootElement.avatar">
                <production-name
                  :production="rootElement"
                  :only-avatar="true"
                  :size="30"
                  v-if="rootElement.type === 'Project'"
                />
                <people-avatar
                  :person="rootElement"
                  :is-link="false"
                  :size="28"
                  v-else
                />
                <span
                  class="inactive-flag"
                  :aria-label="$t('schedule.inactive')"
                  role="img"
                  :title="$t('schedule.inactive')"
                  v-if="rootElement.inactive"
                >
                  <user-x-icon :size="11" />
                </span>
              </span>
              <span
                class="filler flexrow-item root-element-name ellipsis"
                :style="{
                  'border-left': rootElement.avatar
                    ? null
                    : `4px solid ${rootElement.color}`
                }"
                :title="rootElement.name"
                @click="onRootToggleClick(rootElement)"
              >
                {{ rootElement.name }}
              </span>
              <department-name
                class="ml05"
                :department="departmentMap.get(departmentId)"
                :key="departmentId"
                no-padding
                only-dot
                v-for="departmentId in rootElement.departments"
              />
              <router-link
                class="root-element-link flexrow-item"
                :title="rootElement.name"
                :to="rootElement.route"
                v-if="rootElement.route"
              >
                <link-icon :size="12" />
              </router-link>
              <input
                class="man-day-input flexrow-item mr1"
                type="number"
                step="any"
                placeholder="0"
                @blur="estimationDraft = null"
                @input="onRootEstimationChanged($event, rootElement)"
                v-if="
                  !rootElement.avatar && rootElement.editable && !hideManDays
                "
                :value="getEstimationValue(rootElement)"
              />
              <span
                class="man-days-unit flexrow-item"
                v-if="
                  !rootElement.avatar && rootElement.editable && !hideManDays
                "
              >
                {{ durationUnit }}
              </span>
              <span
                class="man-days-unit flexrow-item"
                v-if="
                  (rootElement.avatar || !rootElement.editable) && !hideManDays
                "
              >
                {{ formatDuration(rootElement.man_days) }}
                {{ durationUnit }}
              </span>
            </div>

            <div
              class="children"
              :class="{ mb0: hideRoot }"
              :style="childrenStyle(rootElement, multiline, true)"
              v-if="rootElement.expanded"
            >
              <div class="children-loader" v-if="rootElement.loading">
                <lines-loading-skeleton :lines="1" :rows="2" />
              </div>
              <template v-else-if="subchildren">
                <div
                  :key="childElement.id"
                  :style="childNameStyle(rootElement, index)"
                  class="child"
                  v-for="(childElement, index) in rootElement.children"
                >
                  <div class="child-name">
                    <span
                      class="entity-line entity-name child-line"
                      style="background: none"
                    >
                      <span class="filler">
                        {{ childElement.name }}
                      </span>
                    </span>
                  </div>
                  <div
                    :key="personId"
                    v-for="[personId] in childElement.children"
                    :style="{
                      height: `${40 * getNbLines(childElement.children.get(personId))}px`
                    }"
                    class="subchild-label"
                  >
                    <span
                      class="subchild-avatar"
                      :class="{
                        inactive: rootElement.people[personId].active === false
                      }"
                    >
                      <people-avatar
                        :person="rootElement.people[personId]"
                        :is-link="false"
                        :size="28"
                      />
                      <span
                        class="inactive-flag"
                        :aria-label="$t('schedule.inactive')"
                        role="img"
                        :title="$t('schedule.inactive')"
                        v-if="rootElement.people[personId].active === false"
                      >
                        <user-x-icon :size="11" />
                      </span>
                    </span>
                    {{ rootElement.people[personId].full_name }}
                  </div>
                  <div
                    class="subchild-label empty"
                    v-if="!childElement.children.size"
                  >
                    <template v-if="childElement.nbUndatedTasks">
                      {{
                        $t('schedule.nb_undated_tasks', {
                          count: childElement.nbUndatedTasks
                        })
                      }}
                      <button
                        class="button is-small is-link plan-entity"
                        type="button"
                        @mousedown.stop
                        @touchstart.stop
                        @click="$emit('plan-entity', rootElement, childElement)"
                        v-if="reassignable && !isPhone"
                      >
                        {{ $t(planEntityLabelKey(rootElement)) }}
                      </button>
                    </template>
                    <template v-else-if="childElement.nbTasksOutOfRange">
                      {{
                        $t('schedule.nb_tasks_out_of_range', {
                          count: childElement.nbTasksOutOfRange
                        })
                      }}
                    </template>
                    <template v-else>{{ $t('schedule.no_task') }}</template>
                  </div>
                </div>
                <div
                  class="child child-empty"
                  v-if="!rootElement.children.length"
                >
                  {{ $t('schedule.no_task') }}
                </div>
              </template>
              <template v-else-if="!multiline">
                <div
                  class="child-name"
                  :key="`entity-${childElement.id}`"
                  v-for="(childElement, j) in rootElement.children"
                >
                  <div
                    class="entity-line entity-name child-line flexrow"
                    :style="childNameStyle(rootElement, j)"
                  >
                    <router-link
                      class="filler flexrow-item child-element-name ellipsis-2-lines"
                      :title="childElement.name"
                      :to="childElement.route"
                      v-if="childElement.route"
                    >
                      {{ childElement.name }}
                    </router-link>
                    <span
                      class="filler flexrow-item ellipsis-2-lines"
                      :title="childElement.name"
                      v-else
                    >
                      {{ childElement.name }}
                    </span>
                    <span
                      class="flexrow flexrow-item man-days-unit-wrapper"
                      v-if="childElement.editable && !hideManDays"
                    >
                      <input
                        class="flexrow-item man-days-unit"
                        type="number"
                        min="0"
                        placeholder="0"
                        step="any"
                        @blur="estimationDraft = null"
                        @input="
                          onChildEstimationChanged(
                            $event,
                            childElement,
                            rootElement
                          )
                        "
                        :value="getEstimationValue(childElement)"
                      />
                      {{ durationUnit }}
                    </span>
                    <span
                      class="man-days-unit flexrow-item"
                      v-else-if="!hideManDays"
                    >
                      {{ formatDuration(childElement.man_days) }}
                      {{ durationUnit }}
                    </span>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>

      <div class="timeline" ref="timelineRef">
        <div
          ref="timelineHeaderRef"
          class="timeline-header"
          :class="{
            'without-milestones': !withMilestones
          }"
          @mousedown="startBrowsingX"
          @touchstart="startBrowsingX"
          v-if="zoomLevel > ZOOM_WEEKS"
        >
          <div class="milestone-flags" v-if="withMilestones">
            <div
              class="milestone-flag"
              :class="{
                compact: group.isCompact,
                pointer: canEditMilestones
              }"
              :style="group.style"
              :key="`milestone-flag-${group.date}`"
              :aria-label="group.label"
              role="button"
              tabindex="0"
              @mousedown.stop
              @touchstart.stop
              @click="onMilestoneGroupClick(group, $event)"
              @keydown.enter.prevent="onMilestoneGroupKeydown(group, $event)"
              @keydown.space.prevent="onMilestoneGroupKeydown(group, $event)"
              @mouseenter="showMilestonePopover(group, $event)"
              @mouseleave="hideMilestonePopover"
              @keyup.tab="showMilestonePopover(group, $event)"
              @blur="hideMilestonePopover"
              v-for="group in milestoneGroups"
            >
              <span class="milestone-flag-stripes">
                <span
                  class="milestone-flag-stripe"
                  :key="`milestone-stripe-${index}`"
                  :style="{ background: color }"
                  v-for="(color, index) in group.colors"
                ></span>
              </span>
              <span class="milestone-flag-label" v-if="!group.isCompact">
                <span class="milestone-flag-name">
                  {{ group.first.name }}
                </span>
                <span
                  class="milestone-flag-more"
                  v-if="group.milestones.length > 1"
                >
                  +{{ group.milestones.length - 1 }}
                </span>
              </span>
            </div>
          </div>

          <div
            class="day"
            :class="{
              'without-milestones': !withMilestones,
              'new-week': day.newWeek
            }"
            :key="`header-${day.text}-${index}`"
            v-for="(day, index) in daysAvailable"
          >
            <div class="milestone" v-if="withMilestones">
              <div class="bull">&nbsp;</div>
            </div>

            <div
              :class="{
                'with-milestones': withMilestones && canEditMilestones,
                'date-widget': true
              }"
            >
              <div class="date-name">
                <span class="month-name" v-if="day.newMonth">
                  {{ day.monthText }}
                </span>
                <span
                  class="week-number"
                  :title="weekTitles[index]"
                  v-if="day.newWeek"
                >
                  {{ day.weekNumber }}
                </span>
                <div :class="dayClass(day, index)" :title="dayTitles[index]">
                  <span v-if="zoomLevel > 3"> {{ day.dayText }} / </span>
                  <span class="day-number">
                    <calendar-off-icon
                      class="closure-icon"
                      :size="11"
                      v-if="day.closure && cellWidth >= 40"
                    />
                    <briefcase-icon
                      class="day-off-icon"
                      :size="11"
                      v-else-if="day.off && cellWidth >= 40"
                    />
                    {{ day.dayNumber }}
                  </span>
                </div>
              </div>
              <div
                class="add-milestone"
                :title="addMilestoneTitles[index]"
                role="button"
                tabindex="0"
                @click="showEditMilestoneModal(day)"
                @keydown.enter.prevent="showEditMilestoneModal(day)"
                @keydown.space.prevent="showEditMilestoneModal(day)"
                v-if="withMilestones && canEditMilestones"
              >
                <span class="button">
                  <plus-icon :size="12" />
                </span>
              </div>
            </div>
          </div>
        </div>

        <div
          ref="timelineHeaderRef"
          class="timeline-header"
          :class="{
            'without-milestones': !withMilestones
          }"
          @mousedown="startBrowsingX"
          @touchstart="startBrowsingX"
          v-else
        >
          <div
            class="day week"
            :class="{
              'without-milestones': !withMilestones
            }"
            :key="`header-${week.weekText}-${index}`"
            :style="weekCellStyle"
            :title="week.label"
            v-for="(week, index) in weeksAvailable"
          >
            <div
              :class="{
                'hidden-milestones': withMilestones
              }"
            >
              <div class="date-name">
                <span
                  class="month-name"
                  :title="week.monthText"
                  v-if="weekMonthLabel(week, index)"
                >
                  {{ weekMonthLabel(week, index) }}
                </span>
                <span class="week-number"> &nbsp; </span>
                <div :class="dayClass(week, index)">
                  <span class="day-number" v-if="isWeekNumberShown">
                    {{ week.weekNumber }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div
          ref="timelineContentWrapperRef"
          class="timeline-content-wrapper"
          @mousemove.passive="onPositionBarMove"
          @scroll.passive="onTimelineScroll"
        >
          <div
            ref="timelineContentRef"
            class="timeline-content"
            :style="timelineStyle"
            @mousedown="startBrowsing"
          >
            <div
              class="closure-band"
              :key="band.key"
              :style="band.style"
              v-for="band in closureBands"
            ></div>

            <div
              ref="timelineSubStartRef"
              class="sub-zone"
              :style="timelineSubStartStyle"
              v-if="subStartDate"
            ></div>

            <div
              ref="timelineSubEndRef"
              class="sub-zone"
              :style="timelineSubEndStyle"
              v-if="subEndDate"
            ></div>

            <div
              ref="timelineTodayPositionRef"
              class="timeline-position today"
              :style="timelineTodayPositionStyle"
            ></div>
            <div
              ref="timelinePositionRef"
              class="timeline-position"
              :style="timelinePositionStyle"
              v-show="!isChangeDates"
            ></div>
            <template v-if="withMilestones && !isWeekMode">
              <div
                class="milestone-vertical-line"
                :style="group.lineStyle"
                :key="`milestone-${group.date}`"
                v-for="group in milestoneGroups"
              ></div>
            </template>
            <template v-if="isFirstLoading">
              <div
                aria-hidden="true"
                class="entity-line skeleton-line skeleton-enter"
                :key="`skeleton-${index}`"
                :style="{ '--row-index': index }"
                v-for="([, start, length], index) in SKELETON_LINES"
              >
                <span
                  class="skeleton-block"
                  :style="{ marginLeft: `${start}px`, width: `${length}px` }"
                />
              </div>
            </template>
            <div
              class="timeline-element"
              :data-id="rootElement.id"
              :key="`entity-line-${rootElement.id}`"
              v-for="rootElement in hierarchy"
            >
              <div
                class="day-off"
                :class="{
                  'day-off-sub-zone':
                    subStartDate?.diff(dayOff.date, 'days') > 0 ||
                    subEndDate?.diff(dayOff.date, 'days') < 0
                }"
                :key="`dayoff-${dayOff.id}-${index}`"
                :style="dayOffStyle(dayOff)"
                :title="dayOff.description"
                v-for="(dayOff, index) in cachedDayOffRange(
                  rootElement.daysOff
                )"
              >
                <briefcase-icon class="day-off-icon" :size="14" />
              </div>
              <div
                class="entity-line root-element"
                :class="{ inactive: rootElement.inactive }"
                :style="entityLineStyle(rootElement, true)"
                @dragenter="onRootDragEnter($event, rootElement)"
                @dragleave="onRootDragLeave($event, rootElement)"
                v-show="!hideRoot"
              >
                <div
                  class="cut-gap-catcher"
                  :style="cutGapCatcherStyle(rootElement)"
                  @click="onBarCutClick(rootElement, $event)"
                  v-if="cutMode && rootElement.editable"
                ></div>
                <div
                  class="timebar-wrapper"
                  :class="{
                    thinner: multiline
                  }"
                  :title="`${rootElement.name} (${displayDate(bar.startDate)} - ${displayDate(bar.endDate)})`"
                  :style="timebarStyle(bar, true, rootElement)"
                  :key="`root-bar-${barIndex}`"
                  v-for="(bar, barIndex) in getBars(rootElement)"
                >
                  <div
                    class="timebar"
                    :class="{
                      'timebar-cut': isCut(rootElement)
                    }"
                    v-show="isVisible(bar)"
                    role="button"
                    tabindex="0"
                    @click="onRootBarClick(rootElement, $event)"
                    @keydown.enter.prevent="
                      $emit('root-element-selected', rootElement)
                    "
                    v-if="rootElement.editable"
                  >
                    <div
                      class="timebar-left-hand"
                      @mousedown="moveTimebarLeftSide(bar, $event)"
                      @touchstart="moveTimebarLeftSide(bar, $event)"
                      v-if="canMove(rootElement)"
                    ></div>
                    <div
                      class="timebar-center"
                      @mousedown="moveTimebar(bar, $event)"
                      @touchstart="moveTimebar(bar, $event)"
                    ></div>
                    <div
                      class="timebar-right-hand"
                      @mousedown="moveTimebarRightSide(bar, $event)"
                      @touchstart="moveTimebarRightSide(bar, $event)"
                      v-if="canMove(rootElement)"
                    ></div>
                  </div>
                </div>
              </div>

              <div
                class="children children-loading"
                :style="childrenStyle(rootElement, multiline)"
                v-if="rootElement.expanded && rootElement.loading"
              >
                <div class="children-loader">
                  <schedule-loading-skeleton :rows="2" :with-name="false" />
                </div>
              </div>

              <div
                class="children"
                :class="{ 'drop-item-target': reassignable && multiline }"
                :data-root-element-id="rootElement.id"
                :style="childrenStyle(rootElement, multiline)"
                v-else-if="rootElement.expanded"
                @dragenter="onTaskDragEnter($event, rootElement)"
                @dragover="onTaskDragOver($event, rootElement)"
                @dragleave="onTaskDragLeave"
                @drop="onTaskDrop($event, rootElement)"
              >
                <div
                  class="entity-line child-line hidden"
                  v-if="invertLinesColor"
                >
                  <!-- to invert odd/event line color -->
                </div>
                <div
                  class="entity-line child-line empty"
                  v-if="subchildren && !rootElement.children.length"
                ></div>
                <template
                  v-if="
                    dropTarget.rootElementId === rootElement.id &&
                    !dropTarget.forbidden
                  "
                >
                  <div
                    class="drop-ghost"
                    :key="`drop-ghost-${segment.id}`"
                    :style="{
                      left: `${segment.left}px`,
                      width: `${segment.width}px`,
                      '--timebar-color': segment.color || undefined
                    }"
                    v-for="segment in dropTarget.segments"
                  ></div>
                </template>
                <div
                  class="drop-forbidden"
                  v-if="
                    dropTarget.rootElementId === rootElement.id &&
                    dropTarget.forbidden
                  "
                >
                  <span class="drop-forbidden-message">
                    <ban-icon :size="14" />
                    {{ $t(`schedule.drop_forbidden_${dropTarget.forbidden}`) }}
                  </span>
                </div>
                <schedule-entity-row
                  :key="`entity-line-${childElement.id}`"
                  v-for="childElement in rootElement.children"
                  :root-element="rootElement"
                  :child-element="childElement"
                  :multiline="multiline"
                  :subchildren="subchildren"
                  :reassignable="reassignable"
                  :with-estimations="withEstimations"
                  :with-ghosts="withGhosts"
                  :with-statuses="withStatuses"
                  :with-timesheets="withTimesheets"
                  :cut-mode="cutMode"
                  v-bind="rowSelection(childElement)"
                  @bar-down="moveTimebar"
                  @left-handle-down="moveTimebarLeftSide"
                  @right-handle-down="moveTimebarRightSide"
                  @bar-click="
                    event => onChildBarClick(rootElement, childElement, event)
                  "
                  @bar-cut="(item, event) => onBarCutClick(item, event)"
                  @bar-enter="$emit('item-selected', rootElement, childElement)"
                  @task-click="
                    (task, event) =>
                      onTaskBarClick(rootElement, childElement, task, event)
                  "
                  @task-enter="
                    task =>
                      $emit(
                        'task-selected',
                        rootElement,
                        childElement,
                        task,
                        selection
                      )
                  "
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <milestone-popover
      ref="milestonePopoverRef"
      :can-edit="canEditMilestones"
      @edit="editMilestone"
      v-if="withMilestones"
    />

    <edit-milestone-modal
      active
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :milestone-to-edit="milestoneToEdit"
      @confirm="confirmEditMilestone"
      @cancel="hideEditMilestoneModal"
      @remove-milestone="removeMilestone"
      v-if="withMilestones && modals.edit"
    />
  </div>
</template>

<script setup>
/*
 * Component to facilitate the build of schedule pages.
 */
import {
  BanIcon,
  BriefcaseIcon,
  CalendarOffIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LinkIcon,
  ListChevronsDownUpIcon,
  ListChevronsUpDownIcon,
  PlusIcon,
  UserXIcon
} from '@lucide/vue'
import moment from 'moment-timezone'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  toRaw,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { usePhoneLayout } from '@/composables/phoneLayout'
import colors from '@/lib/colors'
import { getMilestoneColor, groupMilestonesByDate } from '@/lib/milestones'
import { subItemsOf, ZOOM_FULL, ZOOM_WEEKS } from '@/lib/productionSchedule'
import { getScheduleBackground } from '@/lib/scheduleBackground'
import {
  addBusinessDays,
  daysToMinutes,
  durationToMinutes,
  formatDisplayDate,
  getBusinessDays,
  getClosure,
  getClosuresOfDay,
  getDayOffRange,
  getWorkingDays,
  isWeekWorkingDay,
  minutesToDays,
  parseDate
} from '@/lib/time'

import EditMilestoneModal from '@/components/modals/EditMilestoneModal.vue'
import ScheduleEntityRow from '@/components/schedule/ScheduleEntityRow.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import MilestonePopover from '@/components/widgets/MilestonePopover.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import ProductionName from '@/components/widgets/ProductionName.vue'
import ScheduleLoadingSkeleton from '@/components/widgets/ScheduleLoadingSkeleton.vue'

const store = useStore()
const { t } = useI18n()
const { isPhone, isTabletWidth } = usePhoneLayout()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  // every root row expanded by the expand all button, which collapses them
  // then
  allExpanded: {
    type: Boolean,
    default: false
  },
  // page rule (item, person) => reason of the refusal or null, asked after
  // the inactive and team checks and shown through
  // schedule.drop_forbidden_<reason>
  assignRule: {
    type: Function,
    default: null
  },
  clipChildren: {
    type: Boolean,
    default: false
  },
  cutMode: {
    type: Boolean,
    default: false
  },
  daysOff: {
    type: Array,
    default: () => []
  },
  draggedItems: {
    type: Array,
    default: () => []
  },
  endDate: {
    type: Object,
    required: true
  },
  hideEntities: {
    type: Boolean,
    default: false
  },
  hideManDays: {
    type: Boolean,
    default: false
  },
  hideRoot: {
    type: Boolean,
    default: false
  },
  hierarchy: {
    default: () => [],
    type: Array
  },
  invertLinesColor: {
    type: Boolean,
    default: false
  },
  isEstimationLinked: {
    type: Boolean,
    default: false
  },
  isLoading: {
    type: Boolean,
    default: true
  },
  // replaces the milestones of the current production
  milestones: {
    type: Array,
    default: null
  },
  multiline: {
    type: Boolean,
    default: false
  },
  // shows the bars without letting them move
  readonly: {
    type: Boolean,
    default: false
  },
  reassignable: {
    type: Boolean,
    default: false
  },
  showExpandAll: {
    type: Boolean,
    default: false
  },
  startDate: {
    type: Object,
    required: true
  },
  subEndDate: {
    type: Object,
    default: null
  },
  subStartDate: {
    type: Object,
    default: null
  },
  subchildren: {
    type: Boolean,
    default: false
  },
  type: {
    type: String,
    validator: value => ['prev', 'real'].includes(value)
  },
  withEstimations: {
    type: Boolean,
    default: true
  },
  withGhosts: {
    type: Boolean,
    default: false
  },
  withMilestones: {
    type: Boolean,
    default: true
  },
  withStatuses: {
    type: Boolean,
    default: false
  },
  withTimesheets: {
    type: Boolean,
    default: false
  },
  zoomLevel: {
    type: Number,
    default: 3
  }
})

const emit = defineEmits([
  'estimation-changed',
  'expand-all',
  'item-assign',
  'item-changed',
  'item-drop',
  'item-selected',
  'item-unassign',
  'plan-entity',
  'root-element-expanded',
  'root-element-selected',
  'bar-cut',
  'scroll',
  'task-selected',
  'task-unselected'
])

// State
// --------------------------------------------------------------------------
const scheduleRef = ref(null)
const entityListRef = ref(null)
const timelineRef = ref(null)
const timelineContentRef = ref(null)
const timelineContentWrapperRef = ref(null)
const timelineHeaderRef = ref(null)
const timelinePositionRef = ref(null)

const currentElement = ref(null)

// The text typed in an estimation field, shown as typed until the field is
// left: rendered back from the estimation, "1." (no number yet) and "1.0"
// (read as 1) lost their decimal point.
const estimationDraft = ref(null)
const selection = ref([])
const isBrowsingX = ref(false)
const isBrowsingY = ref(false)
const isChangeDates = ref(false)
const isChangeStartDate = ref(false)
const isChangeEndDate = ref(false)
const milestoneToEdit = reactive({
  date: moment()
})
const milestonePopoverRef = ref(null)
const errors = reactive({
  edit: false
})
const modals = reactive({
  edit: false
})
const loading = reactive({
  edit: false
})

let initialClientX = null
let initialClientY = null
// initialClientY follows the grab of the names: this keeps the press point
let browseOriginY = null
// the recent wheel deltas over the schedule, summed per axis with a decay,
// the time of the last one, and whether Shift was held
const wheelAxes = { x: 0, y: 0, at: 0, isShifted: false }
let lastStartDate = null
let lastEndDate = null

// person row the drag started on: a multi-assignee task renders one bar per
// assignee, so assignees[0] is not necessarily the person being reassigned
let dragSourcePersonId = null

// shift held on the mousedown: the rows of a root bar are clipped to its new
// bounds and the tasks of a row stay in place, instead of moving with the bar
let isShiftDrag = false

// person row each dragged bar last hopped to during the drag: once the bar
// left its source row, the source id is gone from assignees and only this
// map knows which row the next hop must unassign
const dragPersonByItem = new Map()

// row each dragged bar started the drag on, a root row or a person row
// under subchildren: the bar may always come back to it, even when the drop
// checks refuse that row (an inactive person)
const dragOriginRowByItem = new Map()

// a native click still fires on mouseup after a genuine drag (mousedown and
// mouseup landed on the same bar, or on the same row name, which the grab of
// the names keeps under the pointer), so an unguarded click handler would
// re-select/expand the row right after every move. stopBrowsing sets this
// once it detects the pointer actually moved; the next click consumes it.
let justDragged = false

// cached wrapper rect: getBoundingClientRect on every mousemove forces a
// layout; invalidated on resize and zoom via resetScheduleSize
let wrapperRect = null
let wrapperObserver = null

// spring-loading: hovering a collapsed person while dragging a task
// expands the row after a short delay, so its drop zone appears under
// the drag
let expandHoverTimer = null
let expandHoverRootId = null

// external tasks hovering a person row: drives the drop-preview ghost
// bars (allowed, one segment per dragged task) or the crossed-out
// overlay (forbidden)
const dropTarget = reactive({
  forbidden: null,
  rootElementId: null,
  segments: []
})
let positionBarFrame = null
let moveFrame = null
let lastMoveEvent = null

let domEvents = []
let moveEvents = []

// performance.now() of the last relayout of a drag
let lastDragRelayoutAt = 0

// the template iterates day-off ranges for each root and person row on every
// render: expand each daysOff array once and reuse it
// line of each item per row array: a task with several assignees sits in
// one array per person row, and a line stored on the task itself would be
// the one computed last
const rowLines = new WeakMap()
const dayOffRangeCache = new WeakMap()

// A fresh [] per render would change the days-off prop of every person row
// and update them all on each schedule render.
const NO_DAY_OFF = []
// Skeleton of the first read, a line per row: the width of its name in
// percent, then the start and the length of its bar in pixels.
const SKELETON_LINES = [
  [45, 20, 260],
  [60, 120, 180],
  [35, 60, 340],
  [55, 240, 200],
  [50, 160, 280],
  [40, 80, 160]
]

// same render-time concern for timesheets: group them by task once per array
const timesheetsByTaskCache = new WeakMap()

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const dateFormat = computed(() => store.getters.dateFormat)
const departmentMap = computed(() => store.getters.departmentMap)
const isDarkTheme = computed(() => store.getters.isDarkTheme)
// a phone only reads the schedule: a thumb that scrolls it moves nothing
const canEditMilestones = computed(
  () =>
    store.getters.isCurrentUserProductionManager &&
    !props.readonly &&
    !isPhone.value
)
// No room for a column of names at 1024px and less, phones and tablets:
// they go over the timeline, each on a floor above its bar.
// A later read keeps its rows: only an empty schedule draws a skeleton.
const isFirstLoading = computed(
  () => props.isLoading && !props.hierarchy.length
)
const isNamesOver = computed(() => isTabletWidth.value && !props.hideEntities)
const nameFloor = computed(() => (isNamesOver.value ? NAME_FLOOR : 0))
const milestonesByDate = computed(() =>
  props.milestones
    ? groupMilestonesByDate(props.milestones)
    : store.getters.milestonesByDate
)
const openProductions = computed(() => store.getters.openProductions)
const organisation = computed(() => store.getters.organisation)
const taskStatuses = computed(() => store.getters.taskStatuses)

// from the press on a bar to its drop: rows a page rebuilds meanwhile no longer
// hold the objects the move changes, and the bar jumps back to its dates
const isEditingDates = computed(
  () => isChangeDates.value || isChangeStartDate.value || isChangeEndDate.value
)

const isDurationInHours = computed(() => {
  return organisation.value.format_duration_in_hours
})

const durationUnit = computed(() =>
  isDurationInHours.value ? t('schedule.hours') : t('schedule.md')
)

const statuses = computed(() => {
  return {
    wip: taskStatuses.value.find(status => status.is_wip) ?? {},
    wfa: taskStatuses.value.find(status => status.is_feedback_request) ?? {},
    done: taskStatuses.value.find(status => status.is_done) ?? {}
  }
})

// Same-day milestones merge into one header flag, which spreads to the right
// up to the next flag.
const milestoneGroups = computed(() => {
  const dates = Object.keys(milestonesByDate.value)
    .filter(date => displayedDaysIndex.value[date] !== undefined)
    .sort()
  return dates.map((date, i) => {
    const groupMilestones = milestonesByDate.value[date]
    const dayIndex = displayedDaysIndex.value[date]
    const nextDayIndex = displayedDaysIndex.value[dates[i + 1]] ?? Infinity
    const maxWidth = Math.min(
      (nextDayIndex - dayIndex) * cellWidth.value - 4,
      MILESTONE_LABEL_MAX_WIDTH
    )
    const center = (dayIndex + 0.5) * cellWidth.value
    const colors = groupMilestones.map(getMilestoneColor)
    return {
      date,
      milestones: groupMilestones,
      first: groupMilestones[0],
      colors,
      isCompact: maxWidth < MILESTONE_LABEL_MIN_WIDTH,
      label: groupMilestones.map(milestone => milestone.name).join(', '),
      style: {
        left: `${center}px`,
        maxWidth: `${maxWidth}px`,
        '--milestone-color': colors[0]
      },
      lineStyle: { left: `${center}px`, borderColor: colors[0] }
    }
  })
})

// scrollToDate puts a date this far left of the middle of the schedule, a
// third of a narrower timeline at most (getDateScrollShift)
const DATE_SCROLL_SHIFT = 295

// a press that moves the pointer less than this is still a click
const CLICK_TOLERANCE = 4
// a wheel counted in lines (Firefox with a mouse) steps a row per line
const ROW_HEIGHT = 40
// room above a bar for its name, once the names go over the timeline
const NAME_FLOOR = 22
// share of the earlier wheel deltas kept to weigh the axis of the next one
const WHEEL_AXIS_DECAY = 0.8
// a pause this long between two wheel events starts a new swipe
const WHEEL_SWIPE_PAUSE = 200

const MILESTONE_LABEL_MAX_WIDTH = 180
const MILESTONE_LABEL_MIN_WIDTH = 30
const MIN_FULL_CELL_WIDTH = 2
const WEEKS_PER_MONTH = 4.35

// the timeline width the full project zoom shares between its week columns,
// kept by a ResizeObserver: opening a side panel narrows it with no window
// resize
const wrapperWidth = ref(0)

const isFullZoom = computed(() => props.zoomLevel === ZOOM_FULL)

const cellWidth = computed(() => {
  if (isFullZoom.value) {
    const count = weeksAvailable.value.length
    // a pixel short of the width: rounding would otherwise add a scrollbar
    if (!count || !wrapperWidth.value) return 20
    return Math.max((wrapperWidth.value - 1) / count, MIN_FULL_CELL_WIDTH)
  }
  const cellWidthByLevel = [20, 20, 20, 40, 60, 120]
  return cellWidthByLevel[props.zoomLevel] || 20
})

// the bars keep a gap of 3px on each side of their columns, less once the
// columns get too narrow to spare it
const barInset = computed(() => Math.min(3, cellWidth.value / 4))

// The week header thins out its labels as the full project zoom narrows the
// columns: the week numbers go first, then the month names shorten, then
// only the quarters, then only the years are left.
const isWeekNumberShown = computed(() => cellWidth.value >= 16)

const weekCellStyle = computed(() =>
  isFullZoom.value ? { width: `${cellWidth.value}px` } : {}
)

const weekMonthLabel = (week, index) => {
  if (!week.newMonth) return ''
  const monthWidth = cellWidth.value * WEEKS_PER_MONTH
  const isYearShown = index === 0 || week.month() === 0
  const shortLabel = week.format(isYearShown ? 'MMM YY' : 'MMM')
  // the widest full name, PAŹDZIERNIK 2027, takes 95px, and a month can get
  // only four weeks
  if (monthWidth >= 105) return week.monthText
  if (monthWidth >= 36) return shortLabel
  if (monthWidth * 3 >= 50) return week.month() % 3 === 0 ? shortLabel : ''
  return isYearShown ? week.format('YYYY') : ''
}

const daysAvailable = computed(() => {
  const days = []
  let day = props.startDate.clone().utc().startOf('day')
  const endDate = props.endDate.clone().utc().startOf('day')
  const daysOff = new Map(
    getDayOffRange(props.daysOff).map(dayOff => [
      dayOff.date,
      dayOff.description
    ])
  )
  // A production spans years of days, and a moment format or isoWeek costs
  // about a microsecond: format each day once, the rest once per week,
  // month, or weekday.
  const monthTexts = new Map()
  const dayTexts = new Map()
  let weekNumber = day.isoWeek()

  while (day.isSameOrBefore(endDate)) {
    const isoWeekday = day.isoWeekday()
    const text = day.format('YYYY-MM-DD')
    const month = text.slice(0, 7)
    if (!monthTexts.has(month)) {
      monthTexts.set(month, day.format('MMMM YYYY'))
    }
    if (!dayTexts.has(isoWeekday)) {
      dayTexts.set(isoWeekday, day.format('ddd')[0])
    }
    if (isoWeekday === 1) {
      weekNumber = day.isoWeek()
    }
    day.off = daysOff.has(text)
    day.offDescription = daysOff.get(text)
    day.newWeek = isoWeekday === 1
    day.newMonth = day.date() === 1
    day.closure = getClosure(text)
    day.weekend = !isWeekWorkingDay(day)
    day.weekNumber = weekNumber
    day.text = text
    day.monthText = monthTexts.get(month)
    day.dayNumber = text.slice(8)
    day.dayText = dayTexts.get(isoWeekday)
    days.push(day)
    day = day.clone().add(1, 'days')
  }

  // always show month and week number at start of schedule
  if (days.length) {
    const indexNextMonth = days.findIndex(day => day.newMonth)
    if (indexNextMonth >= 5 || indexNextMonth === -1) {
      days[0].newMonth = true
    }
    const indexNextWeek = days.findIndex(day => day.newWeek)
    if (indexNextWeek === -1) {
      days[0].newWeek = true
    }
  }
  return days
})

const weeksAvailable = computed(() => {
  if (daysAvailable.value.length < 1) return []
  const startDate = daysAvailable.value[0]
  const endDate = daysAvailable.value[daysAvailable.value.length - 1]
  const lastDay = endDate.clone().add(7, 'days')

  const weeks = []
  // first Monday on or after the schedule start
  const monday = startDate.clone().add((8 - startDate.isoWeekday()) % 7, 'days')
  while (monday.isSameOrBefore(lastDay)) {
    const week = monday.clone()
    week.weekText = week.format('YYYY-MM-DD')
    week.label = weekTitle(week)
    week.weekNumber = week.isoWeek()
    week.newMonth =
      weeks.length === 0 || week.month() !== weeks[weeks.length - 1].month()
    week.monthText = week.format('MMMM YYYY')
    weeks.push(week)
    monday.add(7, 'days')
  }
  return weeks
})

const displayedDays = computed(() => {
  return daysAvailable.value
})

const displayedDaysIndex = computed(() =>
  Object.fromEntries(displayedDays.value.map((day, index) => [day.text, index]))
)

const displayedWeeksIndex = computed(() =>
  Object.fromEntries(
    weeksAvailable.value.map((week, index) => [week.weekText, index])
  )
)

const isRealSchedule = computed(() => {
  return props.type === 'real'
})

const totalManDays = computed(() => {
  return props.hierarchy.reduce(
    (acc, timeElement) => acc + (timeElement.man_days || 0),
    0
  )
})

const timelineStyle = computed(() => {
  const firstDay = daysAvailable.value[0]
  const multiplier = firstDay ? -1 * (firstDay.isoWeekday() - 1) : 0
  const style = {
    'background-position-x': `${multiplier * cellWidth.value}px`,
    // the week background tile spans two columns
    ...(isFullZoom.value && {
      'background-size': `${2 * cellWidth.value}px 1px`
    })
  }
  if (!isWeekMode.value) {
    style['background-image'] = getScheduleBackground(
      cellWidth.value,
      getWorkingDays(),
      isDarkTheme.value
    )
  }
  return style
})

const timelinePositionStyle = computed(() => {
  return { width: `${cellWidth.value}px` }
})

const timelineTodayPositionStyle = computed(() => {
  const today = moment().utc(true)
  return {
    width: `${cellWidth.value}px`,
    left: `${columnsFromStart(today) * cellWidth.value}px`,
    display: isInRange(today) ? 'block' : 'none'
  }
})

const timelineSubStartStyle = computed(() => {
  const diff = Math.max(dateDiff(props.startDate, props.subStartDate), 0)
  return {
    left: 0,
    width: `${cellWidth.value * diff}px`
  }
})

const timelineSubEndStyle = computed(() => {
  const diff = Math.max(
    dateDiff(props.subEndDate, props.endDate) - 1, // end date must available
    0
  )
  return {
    right: 0,
    width: `${cellWidth.value * diff}px`
  }
})

const dayAfterEndDate = computed(() => {
  return props.endDate.clone().add(1, 'days')
})

const isWeekMode = computed(() => {
  return props.zoomLevel <= ZOOM_WEEKS
})

const unitOfTime = computed(() => {
  return isWeekMode.value ? 'weeks' : 'days'
})

// the header cells of the current zoom: one per day, or one per week
const columns = computed(() =>
  isWeekMode.value ? weeksAvailable.value : displayedDays.value
)

// A band grays each run of closed working days, one closure at a time, as
// the background grays the days off of the week: it skips those, a second
// gray would darken them. The header names the closure.
const closureBands = computed(() => {
  if (isWeekMode.value) return []
  const bands = []
  daysAvailable.value.forEach((day, index) => {
    if (day.closure && !day.weekend) {
      const lastBand = bands[bands.length - 1]
      if (lastBand?.closure === day.closure && lastBand.end === index - 1) {
        lastBand.end = index
      } else {
        bands.push({ closure: day.closure, start: index, end: index })
      }
    }
  })
  return bands.map(({ start, end }) => ({
    key: start,
    style: {
      left: `${start * cellWidth.value + 1}px`,
      width: `${(end - start + 1) * cellWidth.value - 1}px`
    }
  }))
})

// The header renders every day on each widget render (a drag frame
// included): build its titles once, from one date per day and one weekday
// name per weekday.
const dayDates = computed(() =>
  daysAvailable.value.map(day => displayDate(day))
)

const dayTitles = computed(() => {
  const weekdays = new Map()
  return daysAvailable.value.map((day, index) => {
    const isoWeekday = day.isoWeekday()
    if (!weekdays.has(isoWeekday)) {
      weekdays.set(isoWeekday, day.format('dddd'))
    }
    const lines = [`${weekdays.get(isoWeekday)} ${dayDates.value[index]}`]
    // Two closures of the day that read the same get one line
    const closureLines = getClosuresOfDay(day.text).map(({ description }) =>
      description
        ? t('closures.closed_day', { description })
        : t('closures.default_description')
    )
    lines.push(...new Set(closureLines))
    if (day.off) {
      const description = day.offDescription
      lines.push(
        description
          ? t('days_off.off_day', { description })
          : t('days_off.default_description')
      )
    }
    return lines.join('\n')
  })
})

// isSelected runs for every bar on every render: keep it O(1)
const selectedIds = computed(() => new Set(selection.value.map(({ id }) => id)))

// Under the pointer, the add milestone button takes the place of the day
const addMilestoneTitles = computed(() =>
  dayDates.value.map(
    (date, index) =>
      `${dayTitles.value[index]}\n${t('schedule.milestone.add_milestone', { date })}`
  )
)

const weekTitles = computed(() =>
  daysAvailable.value.map(day =>
    day.newWeek ? weekTitle(day.clone().startOf('isoWeek')) : ''
  )
)

// Functions
// --------------------------------------------------------------------------
// The items keep their moments in reactive state. The helpers below read
// them with toRaw so the clone/diff/format chains stop paying a Proxy trap
// per internal moment field, which leaves only the property read tracked:
// always assign a new moment to an item date (clone first), never mutate
// one in place with add/subtract/startOf, or the bars stop re-rendering.

const displayDate = date => formatDisplayDate(toRaw(date), dateFormat.value)

// the number of a week over its dates, in the header of both zooms
const weekTitle = monday =>
  [
    t('schedule.week_number', { number: monday.isoWeek() }),
    t('schedule.week_range', {
      start: displayDate(monday),
      end: displayDate(monday.clone().add(6, 'days'))
    })
  ].join('\n')

const formatDuration = (minutes, toLocale = true) => {
  if (!minutes) {
    return 0
  }

  const duration = organisation.value.format_duration_in_hours
    ? minutes / 60
    : minutesToDays(organisation.value, minutes)

  if (toLocale) {
    return duration.toLocaleString('fullwide', {
      maximumFractionDigits: 2
    })
  }
  return Math.round(duration * 100) / 100
}

const addEvents = events => {
  events.forEach(([type, listener]) => {
    document.addEventListener(type, listener)
  })
}

const removeEvents = events => {
  events.forEach(([type, listener]) => {
    document.removeEventListener(type, listener)
  })
}

const getClientX = event => {
  return (
    event.touches?.[0]?.clientX ??
    event.changedTouches?.[0]?.clientX ??
    event.clientX
  )
}

const getClientY = event => {
  return (
    event.touches?.[0]?.clientY ??
    event.changedTouches?.[0]?.clientY ??
    event.clientY
  )
}

const lineOf = (items, item) =>
  rowLines.get(toRaw(items))?.get(item.id) ?? item.line ?? 0

const getNbLines = (items = []) => {
  const values = items.map(item => lineOf(items, item))
  return values.length ? Math.max(...values) + 1 : 1
}

const refreshAllItemPositions = () => {
  props.hierarchy.forEach(rootElement => {
    if (rootElement.expanded) {
      refreshItemPositions(rootElement)
    }
  })
}

// Drag-time variant: the collision relayout walks every child of the
// section (moment clones + line scan) and re-renders the moved bars, which
// stalls fast drags on large sections. During a drag a ~100ms cadence is
// enough for live feedback; the drop (stopBrowsing) still runs the exact
// relayout on every moved item.
// A dragged bar is either a time element or one piece of a cut one. The row
// it sits on, and the man-day total of that row, belong to the element that
// owns the piece: a piece itself has no place in the hierarchy.
const layoutOwnerOf = item => item.owner ?? item

const refreshItemPositionsDuringDrag = rootElements => {
  const now = performance.now()
  if (now - lastDragRelayoutAt < 100) return
  lastDragRelayoutAt = now
  rootElements.forEach(refreshItemPositions)
}

const refreshItemPositions = rootElement => {
  if (!rootElement?.children) {
    return
  }

  if (props.multiline) {
    setItemPositions(rootElement.children, unitOfTime.value)
  }

  if (props.subchildren) {
    rootElement.children.forEach(childElement => {
      if (childElement.children) {
        childElement.children.forEach(subchildElement => {
          setItemPositions(subchildElement, unitOfTime.value)
        })
      } else {
        setItemPositions(childElement, unitOfTime.value)
      }
    })
  }
}

const refreshManDays = rootElement => {
  if (props.hideManDays || !rootElement?.children?.length) {
    return
  }

  rootElement.man_days = rootElement.children.reduce(
    (acc, child) => acc + (child.man_days || 0),
    0
  )
}

const isVisible = timeElement => {
  const isStartDateOk = toRaw(timeElement.startDate).isSameOrAfter(
    toRaw(props.startDate)
  )
  const isEndDateOk = toRaw(timeElement.endDate).isSameOrBefore(
    dayAfterEndDate.value
  )
  return isStartDateOk && isEndDateOk
}

const resetScheduleSize = () => {
  wrapperRect = null
  if (timelineContentRef.value) {
    timelineContentRef.value.style.width = `${columns.value.length * cellWidth.value}px`
  }
}

const processMouseMove = event => {
  if (isChangeStartDate.value) {
    changeStartDate(event)
  } else if (isChangeEndDate.value) {
    changeEndDate(event)
  } else if (isChangeDates.value) {
    changeDates(event)
  } else {
    if (isBrowsingX.value) scrollScheduleLeft(event)
    if (isBrowsingY.value) scrollScheduleTop(event)
  }
}

// high-frequency mice fire several mousemove events per frame: process only
// the latest one per animation frame
const onMouseMove = event => {
  lastMoveEvent = event
  if (moveFrame) return
  moveFrame = requestAnimationFrame(() => {
    moveFrame = null
    processMouseMove(lastMoveEvent)
  })
}

// document-level move listeners are attached only for the duration of a drag
// or browse: a permanent listener ran on every mousemove of the whole page
const startMoveTracking = () => {
  // a new interaction begins: drop any drag-click flag left armed by a
  // drag whose trailing click never fired (release off the bar, touch
  // drags), otherwise it would swallow this interaction's genuine click
  justDragged = false
  addEvents(moveEvents)
}

const getEstimationValue = element =>
  estimationDraft.value?.id === element.id
    ? estimationDraft.value.text
    : formatDuration(element.man_days, false)

// The minutes typed, or null while the number is being typed ("1.") and
// for a negative number
const readEstimation = (event, element) => {
  estimationDraft.value = { id: element.id, text: event.target.value }
  if (event.target.validity.badInput || event.target.valueAsNumber < 0) {
    return null
  }
  return durationToMinutes(organisation.value, event.target.valueAsNumber || 0)
}

const onRootEstimationChanged = (event, rootElement) => {
  const estimation = readEstimation(event, rootElement)
  if (estimation === null) return
  emit('estimation-changed', {
    estimation,
    item: rootElement,
    daysOff: rootElement.daysOff
  })
}

const onChildEstimationChanged = (event, childElement, rootElement) => {
  const estimation = readEstimation(event, childElement)
  if (estimation === null) return
  stampOrigin(childElement)
  if (props.isEstimationLinked) {
    childElement.man_days = estimation
    childElement.estimation = estimation
    refreshManDays(rootElement)

    if (estimation > 0) {
      childElement.endDate = addBusinessDays(
        childElement.startDate,
        minutesToDays(organisation.value, estimation) - 1,
        rootElement.daysOff
      )
    }
  }
  emit('estimation-changed', {
    taskId: childElement.id,
    estimation,
    item: childElement,
    daysOff: rootElement.daysOff
  })
}

const updatePositionBarPosition = event => {
  if (!timelineContentWrapperRef.value || !timelinePositionRef.value) return

  if (!wrapperRect) {
    wrapperRect = timelineContentWrapperRef.value.getBoundingClientRect()
  }
  const cursorX = getClientX(event) - wrapperRect.left

  if (cursorX <= 0 || cursorX >= wrapperRect.width) return

  const left =
    Math.floor(
      (timelineContentWrapperRef.value.scrollLeft + cursorX) / cellWidth.value
    ) * cellWidth.value
  timelinePositionRef.value.style.left = `${left}px`
}

const onPositionBarMove = event => {
  if (positionBarFrame) return
  positionBarFrame = requestAnimationFrame(() => {
    positionBarFrame = null
    updatePositionBarPosition(event)
  })
}

const isValidItemDates = (startDate, endDate) => {
  return (
    startDate &&
    endDate &&
    startDate.isSameOrAfter(props.startDate.clone().add(-1, 'hour')) &&
    endDate.isSameOrBefore(props.endDate.clone().add(1, 'day')) &&
    startDate.isSameOrBefore(endDate) &&
    endDate.isSameOrAfter(startDate)
  )
}

// dates outside the displayed range (e.g. a task due after the production
// end) resolve to the nearest boundary instead of undefined, which made the
// drag computations crash or silently no-op
const getDisplayedDaysIndex = date => {
  const rawDate = toRaw(date)
  const index = displayedDaysIndex.value[rawDate.format('YYYY-MM-DD')]
  if (index !== undefined) {
    return index
  }
  return rawDate.isBefore(props.startDate) ? 0 : displayedDays.value.length - 1
}

const getDisplayedWeeksIndex = date => {
  // clone before startOf: moment mutates in place and callers pass the
  // items' own dates, which snapped them back to their week's Monday
  const monday = toRaw(date).clone().startOf('isoweek')
  const index = displayedWeeksIndex.value[monday.format('YYYY-MM-DD')]
  if (index !== undefined) {
    return index
  }
  return monday.isBefore(weeksAvailable.value[0])
    ? 0
    : weeksAvailable.value.length - 1
}

const getColumnIndex = date =>
  isWeekMode.value ? getDisplayedWeeksIndex(date) : getDisplayedDaysIndex(date)

const resetDroppableTargets = () => {
  scheduleRef.value?.querySelectorAll('.droppable').forEach(element => {
    element.classList.remove('droppable')
  })
}

const changeDates = event => {
  if (!isSelected(currentElement.value)) {
    // avoid side effect if item unselected
    return
  }

  const change = getClientX(event) - initialClientX - cellWidth.value / 2
  const dayChange = Math.ceil(change / cellWidth.value)

  // A piece of a cut bar only ever moves in time: reassigning half a task to
  // another person means nothing, and the checks below read `assignees` and
  // `entity_type_id`, which a piece does not carry. Reading them off a piece
  // makes the entity-type comparison fail against undefined, which aborted
  // every drag whose cursor sat over a person row - that is, all of them.
  if (props.reassignable && !currentElement.value.owner) {
    let target = event.target
    while (target && !target.classList?.contains('drop-item-target')) {
      target = target.parentNode
    }
    if (!target) {
      resetDroppableTargets()
    }
    const currentRootElement = currentElement.value.parentElement
    // only a task can be reassigned: an entity bar dragged over the task
    // rows below it must keep moving instead of being dropped by the
    // rights check
    if (
      props.subchildren &&
      currentElement.value.assignees &&
      target &&
      target.dataset.personId &&
      target.dataset.entityTypeId &&
      !currentElement.value.assignees?.includes(target.dataset.personId)
    ) {
      // check rights
      if (
        target.dataset.personId === 'unassigned' ||
        target.dataset.entityTypeId !== currentElement.value.entity_type_id
      ) {
        return
      }

      const newAssigneeId = target.dataset.personId
      const isInactiveTarget =
        currentRootElement.parentElement?.people?.[newAssigneeId]?.active ===
        false
      selection.value.forEach(item => {
        // multi-selection: an item already on the hovered row would get the
        // assignee id and its bar duplicated
        if (item.assignees.includes(newAssigneeId)) return
        // unassign the row the bar currently sits on: past the first hop the
        // source person is gone from assignees, and the assignees[0]
        // fallback would unassign an untouched co-assignee
        const previousAssigneeId =
          dragPersonByItem.get(item) ??
          (dragSourcePersonId && item.assignees.includes(dragSourcePersonId)
            ? dragSourcePersonId
            : item.assignees[0])
        if (!dragOriginRowByItem.has(item)) {
          dragOriginRowByItem.set(item, previousAssigneeId)
        }
        // the row of a person who left takes no task, but each selected bar
        // may come back to the row it started on
        if (
          isInactiveTarget &&
          dragOriginRowByItem.get(item) !== newAssigneeId
        ) {
          return
        }

        target.classList.add('droppable')
        // the handlers own the assignees and person-line updates: mutating
        // them here too duplicated the new assignee id
        emit('item-unassign', item, previousAssigneeId)
        emit('item-assign', item, newAssigneeId)
        dragPersonByItem.set(item, newAssigneeId)
        refreshItemPositions(currentRootElement)
      })
    } else if (
      !props.subchildren &&
      target &&
      target.dataset.rootElementId &&
      currentRootElement.id !== target.dataset.rootElementId
    ) {
      const newRootElement = props.hierarchy.find(
        rootElement => rootElement.id === target.dataset.rootElementId
      )
      selection.value.forEach(item => {
        if (!dragOriginRowByItem.has(item)) {
          dragOriginRowByItem.set(item, item.parentElement?.id)
        }
        // skip a row that already holds a bar of this task: this bar, which
        // every move over the row would reassign to it again while the
        // pressed bar is refused there, or the bar of a co-assignee, whom
        // the next hop would unassign
        if (newRootElement.children.some(({ id }) => id === item.id)) {
          return
        }
        const isOriginRow = dragOriginRowByItem.get(item) === newRootElement.id
        if (!isOriginRow && !checkUserIsAllowed(item, newRootElement)) {
          return
        }
        target.classList.add('droppable')
        // update assignation in element hierarchy
        const previousRootElement = item.parentElement
        item.parentElement = newRootElement
        previousRootElement.children = previousRootElement.children.filter(
          ({ id }) => id !== item.id
        )
        newRootElement.children.push(item)
        emit('item-unassign', item, previousRootElement)
        emit('item-assign', item, newRootElement)
        refreshItemPositions(previousRootElement)
      })
      refreshItemPositions(newRootElement)
    }
  }

  // a bar whose real dates lie outside the displayed range has no exact
  // index: the boundary-resolved index math would compute the move against
  // the window edge and teleport the bar there on the first tick, then the
  // drop would persist the reset dates. Keep such bars unmovable (their
  // dates must be fixed from the task panel first).
  if (
    !isValidItemDates(
      currentElement.value.startDate,
      currentElement.value.endDate
    )
  ) {
    return
  }

  if (lastStartDate.isBefore(props.startDate)) {
    lastStartDate = props.startDate.clone()
  }

  if (lastEndDate.isBefore(props.startDate)) {
    lastEndDate = props.startDate.clone().add(1, 'days')
  }

  const startDate = lastStartDate
  const endDate = lastEndDate
  if (!isWeekMode.value) {
    const startDateIndex = getDisplayedDaysIndex(startDate)
    const endDateIndex = getDisplayedDaysIndex(endDate)
    const length = endDateIndex - startDateIndex
    let currentIndex = getDisplayedDaysIndex(startDate)

    currentIndex += dayChange
    if (currentIndex < 0) currentIndex = 0

    const newStartDate = displayedDays.value[currentIndex]
    if (newStartDate) {
      const newEndDate = displayedDays.value[currentIndex + length]
      const dateDiffVal = newStartDate.diff(currentElement.value.startDate)
      if (dateDiffVal && isValidItemDates(newStartDate, newEndDate)) {
        // update all selected items
        selection.value.forEach(item => {
          item.startDate = item.startDate.clone().add(dateDiffVal)
          item.endDate = item.endDate.clone().add(dateDiffVal)
        })
        selection.value.forEach(item => {
          propagateClipToChildren(item)
        })
        if (props.multiline || props.subchildren) {
          const parentElements = [
            ...new Set(
              selection.value.map(item => layoutOwnerOf(item).parentElement)
            )
          ]
          refreshItemPositionsDuringDrag(parentElements)
        }
      }
    }
  } else {
    const startDateIndex = getDisplayedWeeksIndex(startDate)
    const endDateIndex = getDisplayedWeeksIndex(endDate)
    const length = endDateIndex - startDateIndex
    let currentIndex = getDisplayedWeeksIndex(startDate)
    currentIndex += dayChange
    if (currentIndex < 0) currentIndex = 0
    const newStartDate = weeksAvailable.value[currentIndex]
    if (newStartDate) {
      const newEndDate = weeksAvailable.value[currentIndex + length]
      if (isValidItemDates(newStartDate, newEndDate)) {
        // clone: assigning the weeksAvailable moments directly aliases the
        // header entries with the item dates
        currentElement.value.startDate = newStartDate.clone()
        currentElement.value.endDate = newEndDate.clone()
        propagateClipToChildren(currentElement.value)
      }
    }
  }
}

const changeStartDate = event => {
  const change = getClientX(event) - initialClientX + cellWidth.value / 2
  const dayChange = Math.floor(change / cellWidth.value)

  const endDateIndex = getColumnIndex(currentElement.value.endDate)
  let currentIndex = getColumnIndex(lastStartDate) + dayChange
  if (currentIndex > endDateIndex) currentIndex = endDateIndex
  if (currentIndex < 0) currentIndex = 0

  const newStartDate = columns.value[currentIndex]

  if (
    newStartDate &&
    !newStartDate.isSame(currentElement.value.startDate) &&
    isValidItemDates(newStartDate, currentElement.value.endDate)
  ) {
    currentElement.value.startDate = newStartDate.clone()
    updateItemEstimation(currentElement.value)
    propagateClipToChildren(currentElement.value)
    refreshItemPositionsDuringDrag([
      layoutOwnerOf(currentElement.value).parentElement
    ])
    selectAlone(currentElement.value)
  }
}

const changeEndDate = event => {
  const change = getClientX(event) - initialClientX + cellWidth.value / 2
  const dayChange = Math.ceil(change / cellWidth.value)

  if (currentElement.value.startDate.isBefore(props.startDate)) {
    currentElement.value.startDate = props.startDate.clone()
  }

  if (currentElement.value.endDate.isBefore(props.startDate)) {
    currentElement.value.endDate = props.startDate.clone().add(1, 'days')
  }

  if (lastEndDate.isBefore(props.startDate)) {
    lastEndDate = props.startDate.clone().add(1, 'days')
  }

  const startDateIndex = getColumnIndex(currentElement.value.startDate)
  let currentIndex = getColumnIndex(lastEndDate) + dayChange - 1
  if (currentIndex < startDateIndex) currentIndex = startDateIndex
  if (currentIndex > columns.value.length - 1) {
    currentIndex = columns.value.length - 1
  }

  const newEndDate = columns.value[currentIndex]
  if (
    newEndDate &&
    !newEndDate.isSame(currentElement.value.endDate) &&
    isValidItemDates(currentElement.value.startDate, newEndDate)
  ) {
    currentElement.value.endDate = newEndDate.clone()
    updateItemEstimation(currentElement.value)
    propagateClipToChildren(currentElement.value)
    refreshItemPositionsDuringDrag([
      layoutOwnerOf(currentElement.value).parentElement
    ])
    selectAlone(currentElement.value)
  }
}

// The dates and estimation a bar had as a drag or an estimation change
// started: a page puts the bar back there when Zou refuses the change.
const stampOrigin = timeElement => {
  timeElement._dragOrigStartDate = timeElement.startDate?.clone()
  timeElement._dragOrigEndDate = timeElement.endDate?.clone()
  timeElement._dragOrigEstimation = timeElement.estimation
}

// The origin is also what the clip restores-then-applies on every tick,
// without drift, and what a cancelled move restores. Only consumers that opt
// in through the clipChildren prop get the stamping of the rows under the bar
// and the propagation: other schedules do not persist child moves, so
// clipping there would silently revert on reload.
const stampDragOrigin = timeElement => {
  stampOrigin(timeElement)
  if (!props.clipChildren) return
  timeElement._dragShifted = !isShiftDrag && isChangeDates.value
  stampSubItems(timeElement)
}

const stampSubItems = item => {
  subItemsOf(item).forEach(child => {
    if (!child.startDate || !child.endDate) return
    child._dragOrigStartDate = child.startDate.clone()
    child._dragOrigEndDate = child.endDate.clone()
    child._dragOrigEstimation = child.estimation
    stampPieces(child)
    stampSubItems(child)
  })
}

// A cut bar is drawn as its pieces, so carrying the bar has to carry them:
// a bar whose own dates moved while its pieces stayed behind renders where
// it was and contradicts its own dates after a reload.
const stampPieces = item => {
  if (!item.segments?.length) return
  item._dragOrigSegments = [...item.segments]
  item.segments.forEach(piece => {
    piece._dragOrigStartDate = piece.startDate.clone()
    piece._dragOrigEndDate = piece.endDate.clone()
  })
}

// A trim leaves a row fewer days than it had. Its slack goes first: each
// piece is pushed into the new window keeping its length, eating the gap in
// front of it, and only once the gaps are spent is work cut. A move can
// always absorb itself this way, so it never destroys work; only resizing a
// bar below what is under it does.
const fitPiecesIntoWindow = (item, newStart, newEnd) => {
  if (!item._dragOrigSegments?.length) return

  const pieces = item._dragOrigSegments.map(piece => ({
    piece,
    start: piece._dragOrigStartDate.clone(),
    end: piece._dragOrigEndDate.clone()
  }))

  let limit = newStart.clone()
  pieces.forEach(entry => {
    if (entry.start.isBefore(limit)) {
      const shift = limit.diff(entry.start, 'days')
      entry.start.add(shift, 'days')
      entry.end.add(shift, 'days')
    }
    limit = entry.end.clone().add(1, 'days')
  })

  limit = newEnd.clone()
  ;[...pieces].reverse().forEach(entry => {
    if (entry.end.isAfter(limit)) {
      const shift = entry.end.diff(limit, 'days')
      entry.start.subtract(shift, 'days')
      entry.end.subtract(shift, 'days')
    }
    limit = entry.start.clone().subtract(1, 'days')
  })

  const kept = pieces.filter(entry => {
    entry.start = moment.max(entry.start, newStart).clone()
    entry.end = moment.min(entry.end, newEnd).clone()
    return !entry.end.isBefore(entry.start)
  })

  // a gap squeezed to nothing leaves two pieces touching: that is one piece
  const merged = kept.reduce((acc, entry) => {
    const previous = acc[acc.length - 1]
    if (
      previous &&
      entry.start.isSameOrBefore(previous.end.clone().add(1, 'days'))
    ) {
      previous.end = moment.max(previous.end, entry.end).clone()
      return acc
    }
    acc.push(entry)
    return acc
  }, [])

  merged.forEach(entry => {
    entry.piece.startDate = entry.start.clone()
    entry.piece.endDate = entry.end.clone()
  })
  if (merged.length) {
    item.startDate = merged[0].start.clone()
    item.endDate = merged[merged.length - 1].end.clone()
  }
  item.segments = merged.length > 1 ? merged.map(entry => entry.piece) : []
}

const shiftPieces = (item, shift) =>
  item.segments?.forEach(piece => {
    if (piece._dragOrigStartDate) {
      piece.startDate = piece._dragOrigStartDate.clone().add(shift, 'days')
      piece.endDate = piece._dragOrigEndDate.clone().add(shift, 'days')
    }
  })

// Moved without shift: everything under the bar moves by the same whole days,
// recomputed from the stamped origin so a back-drag never drifts (a
// millisecond shift would also drift a day across a DST change).
const shiftSubItems = (item, shift) => {
  subItemsOf(item).forEach(child => {
    if (!child._dragOrigStartDate) return
    child.startDate = child._dragOrigStartDate.clone().add(shift, 'days')
    child.endDate = child._dragOrigEndDate.clone().add(shift, 'days')
    shiftPieces(child, shift)
    shiftSubItems(child, shift)
  })
}

const propagateClipToChildren = item => {
  if (!props.clipChildren) return
  if (item._dragShifted) {
    shiftSubItems(item, item.startDate.diff(item._dragOrigStartDate, 'days'))
    return
  }
  if (item.parentElement || !Array.isArray(item.children)) return
  const newStart = item.startDate
  const newEnd = item.endDate
  item.children.forEach(child => {
    const origStart = child._dragOrigStartDate
    const origEnd = child._dragOrigEndDate
    if (!origStart || !origEnd) return

    // restore from orig before applying clip to prevent drift on back-drag
    child.startDate = origStart.clone()
    child.endDate = origEnd.clone()

    if (origEnd.isSameOrBefore(newStart)) {
      // entirely before new start: snap to 1-day bar at start
      child.startDate = newStart.clone()
      child.endDate = newStart.clone().add(1, 'days')
    } else if (origStart.isBefore(newStart)) {
      // overlaps start: clip start
      child.startDate = newStart.clone()
    } else if (origStart.isSameOrAfter(newEnd)) {
      // entirely after new end: snap to 1-day bar at end
      child.startDate = newEnd.clone().subtract(1, 'days')
      child.endDate = newEnd.clone()
    } else if (origEnd.isAfter(newEnd)) {
      // overlaps end: clip end
      child.endDate = newEnd.clone()
    }
    // else: child fully inside new bounds — already restored, leave untouched

    fitPiecesIntoWindow(child, newStart, newEnd)
  })
  if (props.multiline) refreshItemPositionsDuringDrag([item])
}

// The rows of a collapsed bar load after its drop: they get the move the
// rows of an unfolded bar got during the drag.
const applyMoveToLoadedRows = item => {
  stampSubItems(item)
  propagateClipToChildren(item)
  refreshItemPositions(item)
}

const updateItemEstimation = item => {
  if (props.isEstimationLinked) {
    const estimation = getBusinessDays(
      item.startDate,
      item.endDate,
      item.parentElement?.daysOff
    )
    item.estimation = daysToMinutes(organisation.value, estimation)
  }
}

const updateSelection = (item, event) => {
  const isCtrlKey = event.ctrlKey || event.metaKey
  // a plain press on an unselected bar resets the selection anyway
  if (isCtrlKey || isSelected(item)) syncSelection(item)

  if (isSelected(item)) {
    if (isCtrlKey) {
      removeFromSelection(item)
    }
  } else {
    if (!isCtrlKey) {
      resetSelection()
    }
    addToSelection(item)
  }
}

const isOverlapping = item => {
  return (
    props.withGhosts &&
    ((item.previousElement &&
      toRaw(item.startDate).isSameOrBefore(
        toRaw(item.previousElement.endDate)
      )) ||
      (item.nextElement &&
        toRaw(item.endDate).isSameOrAfter(toRaw(item.nextElement.startDate))))
  )
}

const isSelected = item => selectedIds.value.has(item.id)

// A row gets the selection as the ids of its own items and shows the resize
// handles only when it holds the single selected one: the other rows then
// never update on a selection or a drag.
const selectedKeyOf = tasks =>
  tasks
    .filter(isSelected)
    .map(({ id }) => id)
    .join(',')

const rowHasHandles = tasks =>
  !isChangeDates.value && selection.value.length === 1 && tasks.some(isSelected)

// the entity and, per person, its tasks
const rowItems = childElement => {
  const items =
    childElement.children instanceof Map
      ? [childElement, ...Array.from(childElement.children.values()).flat()]
      : [childElement]
  // a cut item is dragged and selected one piece at a time, so the row needs
  // the ids of the pieces, not only of the items that own them
  return items.flatMap(getBars)
}

// one flattening per row and render for both props
const rowSelection = childElement => {
  const items = rowItems(childElement)
  return {
    selectedKey: selectedKeyOf(items),
    withHandles: rowHasHandles(items)
  }
}

const addToSelection = itemToAdd => {
  selection.value.push(itemToAdd)
}

// the selection holds reactive proxies, and a page can pass plain objects
const removeFromSelection = itemToRemove => {
  selection.value = selection.value.filter(
    item => toRaw(item) !== toRaw(itemToRemove)
  )
}

const resetSelection = value => {
  selection.value = value || []
}

// Called on every resize frame: replacing an identical selection would
// recompute selectedIds and re-render every bar for nothing.
const selectAlone = item => {
  if (selection.value.length !== 1 || selection.value[0] !== item) {
    resetSelection([item])
  }
}

// isSelected matches ids, but a move or a reassignment works on the selected
// objects: a page can rebuild its rows with new objects (the task type page
// on each task:update event, so after every save) and give a task one bar
// object per assignee row.
const syncSelection = pressedItem => {
  if (!selection.value.length) return
  // every bar of the schedule, read raw: through the reactive proxies, this
  // walk cost several times more on schedules of thousands of bars. Unwrap
  // each root: a hierarchy filtered from a reactive array holds proxies.
  const items = props.hierarchy
    .map(toRaw)
    .flatMap(rootElement => [
      rootElement,
      ...(rootElement.children ?? []).flatMap(rowItems)
    ])
    .filter(isSelected)
  const rowKey = item => `${item.id}/${item.parentElement?.id}`
  const itemsByRow = new Map(items.map(item => [rowKey(item), item]))
  const itemsById = new Map(items.map(item => [item.id, item]))
  const synced = selection.value
    .map(item =>
      item.id === pressedItem.id
        ? pressedItem
        : (itemsByRow.get(rowKey(item)) ?? itemsById.get(item.id))
    )
    .filter(Boolean)
  const isChanged =
    synced.length !== selection.value.length ||
    synced.some((item, index) => toRaw(item) !== toRaw(selection.value[index]))
  if (isChanged) resetSelection(synced)
}

const canMove = timeElement =>
  timeElement.editable && !props.readonly && !isPhone.value

const moveTimebar = (timeElement, event) => {
  // the cut tool turns a press into a cut, dragging would fight it
  if (props.cutMode) return
  // avoid scroll of schedule on touch, while the bar follows the finger
  if (canMove(timeElement)) event.preventDefault()
  if (
    !isChangeStartDate.value &&
    !isChangeEndDate.value &&
    canMove(timeElement)
  ) {
    isChangeDates.value = true
    isChangeStartDate.value = false
    isChangeEndDate.value = false
    currentElement.value = timeElement
    lastStartDate = timeElement.startDate.clone()
    lastEndDate = timeElement.endDate.clone()
    initialClientX = getClientX(event)
    isShiftDrag = event.shiftKey
    dragSourcePersonId =
      event.target.closest?.('[data-person-id]')?.dataset.personId ?? null
    dragPersonByItem.clear()
    dragOriginRowByItem.clear()
    document.body.style.cursor = props.reassignable ? 'all-scroll' : 'ew-resize'

    startMoveTracking()
    updateSelection(timeElement, event)
    // every selected bar moves: the stamps of a bar selected earlier date
    // from its own click, and its rows may have been snapped since
    new Set([timeElement, ...selection.value]).forEach(stampDragOrigin)
  }
}

const moveTimebarLeftSide = (timeElement, event) => {
  event.preventDefault() // avoid scroll of schedule on touch
  if (!isChangeDates.value && !isChangeEndDate.value && canMove(timeElement)) {
    isChangeDates.value = false
    isChangeStartDate.value = true
    isChangeEndDate.value = false
    currentElement.value = timeElement
    if (!timeElement.endDate) {
      timeElement.endDate = timeElement.startDate.clone().add(1, 'days')
    }
    lastStartDate = timeElement.startDate.clone()
    lastEndDate = timeElement.endDate.clone()
    initialClientX = getClientX(event)
    document.body.style.cursor = 'w-resize'

    startMoveTracking()
    stampDragOrigin(timeElement)
    updateSelection(timeElement, event)
  }
}

const moveTimebarRightSide = (timeElement, event) => {
  event.preventDefault() // avoid scroll of schedule on touch
  if (
    !isChangeDates.value &&
    !isChangeStartDate.value &&
    canMove(timeElement)
  ) {
    isChangeDates.value = false
    isChangeStartDate.value = false
    isChangeEndDate.value = true
    currentElement.value = timeElement
    if (!timeElement.endDate) {
      timeElement.endDate = timeElement.startDate.clone().add(1, 'days')
    }
    lastStartDate = timeElement.startDate.clone()
    lastEndDate = timeElement.endDate.clone()
    initialClientX = getClientX(event)
    document.body.style.cursor = 'e-resize'

    startMoveTracking()
    stampDragOrigin(timeElement)
    updateSelection(timeElement, event)
  }
}

const onTimelineScroll = event => {
  if (!event?.target || !entityListRef.value) return
  const position = event.target
  const newTop = position.scrollTop
  entityListRef.value.scrollTop = newTop
  const newLeft = position.scrollLeft
  timelineHeaderRef.value.scrollLeft = newLeft

  emit('scroll', { top: position.scrollTop })
}

const setScrollPosition = top => {
  timelineContentWrapperRef.value.scrollTop = top
  entityListRef.value.scrollTop = top
}

const wheelPixels = (delta, deltaMode, pageSize) => {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return delta * ROW_HEIGHT
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return delta * pageSize
  return delta
}

// The browser scrolls the timeline on its own, and the names and the dates
// follow it at its scroll event, a frame or more later: a wheel over the
// schedule moves the three of them here, at once. It keeps a trackpad swipe
// on one axis, as the browser does, though the wheel events carry a little of
// the other one: the axis the recent deltas favor, so that a noisy event does
// not switch it.
const onScheduleWheel = event => {
  // Ctrl+wheel zooms the page, as a trackpad pinch does
  if (event.ctrlKey) return
  const wrapper = timelineContentWrapperRef.value
  // Shift turns a vertical wheel sideways, as the browser does
  const isTurned = event.shiftKey && !event.deltaX
  const deltaX = wheelPixels(
    isTurned ? event.deltaY : event.deltaX,
    event.deltaMode,
    wrapper.clientWidth
  )
  const deltaY = wheelPixels(
    isTurned ? 0 : event.deltaY,
    event.deltaMode,
    wrapper.clientHeight
  )
  // a new swipe owes nothing to the previous one, and Shift turns the wheel
  // on purpose: the axis it gives has no noise to outweigh
  const isNewSwipe =
    event.timeStamp - wheelAxes.at > WHEEL_SWIPE_PAUSE ||
    event.shiftKey !== wheelAxes.isShifted
  const decay = isNewSwipe ? 0 : WHEEL_AXIS_DECAY
  wheelAxes.at = event.timeStamp
  wheelAxes.isShifted = event.shiftKey
  wheelAxes.x = wheelAxes.x * decay + Math.abs(deltaX)
  wheelAxes.y = wheelAxes.y * decay + Math.abs(deltaY)
  const isVertical = wheelAxes.y >= wheelAxes.x
  const { scrollLeft, scrollTop } = wrapper
  if (isVertical) {
    wrapper.scrollTop += deltaY
  } else {
    wrapper.scrollLeft += deltaX
  }
  const isMoved =
    wrapper.scrollTop !== scrollTop || wrapper.scrollLeft !== scrollLeft
  const [delta, otherDelta] = isVertical ? [deltaY, deltaX] : [deltaX, deltaY]
  // at its end, the timeline leaves a straight wheel to the page, as the
  // browser does, but the browser would scroll a slanted or turned one along
  // the other axis
  if (!isMoved && delta && !otherDelta && !isTurned) return
  event.preventDefault()
  entityListRef.value.scrollTop = wrapper.scrollTop
  timelineHeaderRef.value.scrollLeft = wrapper.scrollLeft
}

const scrollScheduleLeft = event => {
  if (!timelineContentWrapperRef.value) return
  const previousLeft = timelineContentWrapperRef.value.scrollLeft
  // cumulative delta from the last processed event: movementX would lose the
  // moves skipped by the frame throttle
  const movementX = getClientX(event) - initialClientX
  const newLeft = previousLeft - movementX
  initialClientX = getClientX(event)
  timelineContentWrapperRef.value.scrollLeft = newLeft
  timelineHeaderRef.value.scrollLeft = newLeft
}

const scrollScheduleTop = event => {
  if (!timelineContentWrapperRef.value) return
  const previousTop = timelineContentWrapperRef.value.scrollTop
  const movementY = getClientY(event) - initialClientY
  const newTop = previousTop - movementY
  initialClientY = getClientY(event)
  setScrollPosition(newTop)
}

const scrollToToday = () => {
  scrollToDate(moment().utc(true))
}

// A date goes this far left of the middle of the schedule. A narrow
// timeline, beside the tasks of a task type or on a phone, has no room for
// it: a third of its width at most keeps the date in view.
const getDateScrollShift = () =>
  Math.min(DATE_SCROLL_SHIFT, timelineContentWrapperRef.value.clientWidth / 3)

// A date out of the range goes to the range end closest to it: doing nothing
// made the Today button look broken.
const scrollToDate = date => {
  setTimeout(() => {
    if (scheduleRef.value) {
      const target = isInRange(date)
        ? date
        : date.isBefore(props.startDate)
          ? props.startDate
          : props.endDate
      const newLeft =
        getTimebarLeft({ startDate: target }) -
        scheduleRef.value.offsetWidth / 2 +
        getDateScrollShift()
      timelineContentWrapperRef.value.scrollLeft = newLeft
      if (timelineHeaderRef.value) {
        timelineHeaderRef.value.scrollLeft = newLeft
      }
    }
  }, 10)
}

// The date shown, in the column where scrollToDate puts a date.
const getShownDate = () => {
  if (!scheduleRef.value || !columns.value.length) return null
  const shownLeft =
    timelineContentWrapperRef.value.scrollLeft +
    scheduleRef.value.offsetWidth / 2 -
    getDateScrollShift()
  const index = Math.round(
    (shownLeft - getTimebarLeft({ startDate: props.startDate })) /
      cellWidth.value
  )
  return columns.value[
    Math.min(Math.max(index, 0), columns.value.length - 1)
  ].clone()
}

const scrollByPeriod = (amount, unit) => {
  const shown = getShownDate()
  if (shown) {
    scrollToDate(shown.add(amount, unit))
  }
}

const startBrowsing = event => {
  if (
    !isChangeStartDate.value &&
    !isChangeEndDate.value &&
    !isChangeDates.value
  ) {
    document.body.style.cursor = 'grabbing'
    isBrowsingX.value = true
    isBrowsingY.value = true
    initialClientX = getClientX(event)
    initialClientY = getClientY(event)
    startMoveTracking()
  }
}

const startBrowsingX = event => {
  document.body.style.cursor = 'grabbing'
  isBrowsingX.value = true
  initialClientX = getClientX(event)
  startMoveTracking()
}

const startBrowsingY = event => {
  document.body.style.cursor = 'grabbing'
  isBrowsingY.value = true
  initialClientY = getClientY(event)
  browseOriginY = initialClientY
  startMoveTracking()
}

const isInteracting = () =>
  isBrowsingX.value ||
  isBrowsingY.value ||
  isChangeDates.value ||
  isChangeStartDate.value ||
  isChangeEndDate.value

const stopBrowsing = event => {
  // only a move, a resize or a grab changes the cursor, and an outside script
  // can take the body out of the page
  if (isInteracting()) document.body.style.cursor = 'default'
  removeEvents(moveEvents)
  // a pending frame would move the item again after the drop is saved
  if (moveFrame) {
    cancelAnimationFrame(moveFrame)
    moveFrame = null
  }
  if (currentElement.value) {
    if (initialClientX !== getClientX(event)) {
      justDragged = true
      // on moving or resizing selected items
      selection.value.forEach(item => {
        emit('item-changed', item)
        const owner = layoutOwnerOf(item)
        // a root bar has no parent: its clip changed the lines of its rows
        refreshItemPositions(owner.parentElement ?? owner)
        refreshManDays(owner.parentElement)
      })
      // clear selection after moving a single item
      if (isChangeDates.value && selection.value.length === 1) {
        resetSelection()
      }
    } else {
      // reset multi-selection when clicking on a single item
      const isCtrlKey = event.ctrlKey || event.metaKey
      if (isChangeDates.value && selection.value.length > 1 && !isCtrlKey) {
        resetSelection([currentElement.value])
      }
    }
  } else {
    if (
      browseOriginY !== null &&
      Math.abs(getClientY(event) - browseOriginY) > CLICK_TOLERANCE
    ) {
      justDragged = true
    }
    // clear the selection when clicking outside an item
    let target = event.target
    while (target && target !== timelineRef.value) {
      target = target.parentNode
    }
    if (target) {
      resetSelection()
      emit('task-unselected')
    }
  }
  resetDroppableTargets()
  isChangeStartDate.value = false
  isChangeEndDate.value = false
  isChangeDates.value = false
  isBrowsingX.value = false
  isBrowsingY.value = false
  initialClientX = null
  initialClientY = null
  browseOriginY = null
  dragSourcePersonId = null
  dragPersonByItem.clear()
  dragOriginRowByItem.clear()
  currentElement.value = null
}
const cachedDayOffRange = daysOff => {
  if (!daysOff?.length) return NO_DAY_OFF
  let range = dayOffRangeCache.get(daysOff)
  if (!range) {
    range = getDayOffRange(daysOff)
    dayOffRangeCache.set(daysOff, range)
  }
  return range
}
const taskTimesheets = (rootElement, taskId) => {
  if (!rootElement.timesheet) return []
  let byTask = timesheetsByTaskCache.get(rootElement.timesheet)
  if (!byTask) {
    byTask = new Map()
    rootElement.timesheet.forEach(timesheet => {
      if (!byTask.has(timesheet.task_id)) {
        byTask.set(timesheet.task_id, [])
      }
      byTask.get(timesheet.task_id).push(timesheet)
    })
    timesheetsByTaskCache.set(rootElement.timesheet, byTask)
  }
  return byTask.get(taskId) ?? []
}

const dateDiff = (startDate, endDate, unit = 'days') => {
  const start = toRaw(startDate)
  const end = toRaw(endDate)
  if (start.isSame(end) || !start.isValid() || !end.isValid()) {
    return 0
  }
  const first = start.clone().utc().startOf('day')
  const last = end.clone().utc().endOf('day')
  return last.diff(first, unit)
}

// Whether the date falls on one of the days the timeline lists, the last one
// included
const isInRange = date => {
  const day = toRaw(date).clone().utc().startOf('day')
  return (
    day.isSameOrAfter(toRaw(props.startDate).clone().utc().startOf('day')) &&
    day.isSameOrBefore(toRaw(props.endDate).clone().utc().startOf('day'))
  )
}

const dayClass = (day, index = 0) => {
  return {
    'day-name': true,
    'new-week': day.newWeek || false,
    'new-month': day.newMonth || index === 0 || false,
    weekend: day.weekend || false,
    closure: Boolean(day.closure),
    'day-name-off': day.off || false
  }
}

const dayOffStyle = dayOff => {
  return {
    left: `${getLeftPosition(dayOff.date)}px`,
    width: `${cellWidth.value - 1}px`
  }
}

const dateStatusStyle = date => {
  return {
    left: `${getLeftPosition(date) + cellWidth.value / 2 - 3}px`
  }
}

// The header columns are days, or weeks starting on a Monday: a week is
// counted from the Monday of each date, not as seven days from the
// schedule start, which can fall mid-week.
const mondayOf = date => toRaw(date).clone().utc().startOf('isoWeek')

const columnSpan = (startDate, endDate) =>
  isWeekMode.value
    ? mondayOf(endDate).diff(mondayOf(startDate), 'weeks')
    : dateDiff(startDate, endDate, 'days')

// columns between the first header column and the date
const columnsFromStart = date =>
  columnSpan(
    isWeekMode.value
      ? (weeksAvailable.value[0] ?? props.startDate)
      : props.startDate,
    date
  )

const getLeftPosition = date => {
  return columnsFromStart(moment.utc(date)) * cellWidth.value + 1
}

const entityLineStyle = (timeElement, root = false, header = false) => {
  const style = {}
  let color = timeElement.color
  if (root) {
    // is a person
    color = isDarkTheme.value ? '#222' : '#EEF'
    style['border-top'] = `1px solid ${color}`
    style['border-bottom'] = `1px solid ${color}`
    if (header) {
      style.background = color
    }
  }
  if (timeElement.expanded) {
    style['margin-bottom'] = '0'
  }
  style['border-left'] = `1px solid ${color}`
  style.color = isDarkTheme.value ? '#EEE' : '#111'
  if (!isDarkTheme.value) {
    style['border-color'] = '#BBE'
  }
  return style
}

// Mirrors the toolbar's lucide Scissors icon, with a white halo so the
// blades stay visible over both light and dark bar colors. Encoded as a
// literal (not base64) so the markup stays diffable.
const cutCursor = `url('data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24">' +
    '<g fill="none" stroke="white" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/>' +
    '<circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/></g>' +
    '<g fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/>' +
    '<circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/></g></svg>'
)}') 2 2, pointer`

const timebarStyle = (
  timeElement,
  root = false,
  ownerElement = timeElement
) => {
  const style = {
    left: `${getTimebarLeft(timeElement)}px`,
    width: `${getTimebarWidth(timeElement)}px`,
    cursor: props.cutMode
      ? cutCursor
      : canMove(ownerElement)
        ? !root && props.reassignable
          ? 'all-scroll'
          : 'ew-resize'
        : 'default'
  }
  if (root) {
    style['background-color'] = timeElement.color || ownerElement.color
  }
  return style
}

const timelineMultilineStyle = timeElement => {
  return {
    top: `${timeElement.line * 40 + 5}px`,
    left: `${getTimebarLeft(timeElement)}px`
  }
}

const timelineSubchildrenStyle = timeElement => {
  const children = Array.from(timeElement.children.values())
  // one line for the "no dated task" label of an empty row
  const nbLines = children.length
    ? children.reduce((acc, subChildren) => acc + getNbLines(subChildren), 0)
    : 1
  const marginBottom = Math.max(children.length, 1) * 10
  // a floor for the name of the entity, one for each of its assignees
  const floors = (1 + children.length) * nameFloor.value
  return {
    height: `${40 + 40 * nbLines + marginBottom + 2 + floors}px`,
    'padding-top': `${13 + nameFloor.value}px`
  }
}

const timebarChildStyle = (
  timeElement,
  rootElement,
  multiline = false,
  opacityPercentage = 0,
  opacityColor = 'transparent',
  ownerElement = timeElement
) => {
  const elementColor = timeElement.color || rootElement.color
  return {
    left: !multiline && `${getTimebarLeft(timeElement)}px`,
    width: `${getTimebarWidth(timeElement)}px`,
    cursor: props.cutMode
      ? cutCursor
      : canMove(ownerElement)
        ? props.reassignable
          ? 'all-scroll'
          : 'ew-resize'
        : 'default',
    background: opacityPercentage
      ? `color-mix(in srgb, ${elementColor}, ${opacityColor} ${opacityPercentage}%)` // lighter color
      : elementColor
  }
}

const timesheetStyle = (
  timesheet,
  timeElement,
  rootElement,
  withEstimations
) => {
  return {
    top: withEstimations ? '7px' : '18px',
    left: `${getTimebarLeft(timesheet, true)}px`,
    width: `${getTimebarWidth(timesheet)}px`,
    background: timesheet.color || timeElement.color || rootElement.color
  }
}

// `bar` is the piece being drawn and `timeElement` the task it belongs to:
// they are the same object until the task is cut. The line comes from the
// task so every piece of it stays on one row.
const timebarSubchildStyle = (
  bar,
  rootElement,
  timeElement = bar,
  selected = isSelected(bar),
  line = timeElement.line
) => {
  const color = timeElement.color || rootElement.color
  return {
    left: `${getTimebarLeft(bar)}px`,
    width: `${getTimebarWidth(bar)}px`,
    cursor: props.cutMode
      ? cutCursor
      : canMove(timeElement)
        ? props.reassignable
          ? 'all-scroll'
          : 'ew-resize'
        : 'default',
    top: `${5 + 38 * line}px`,
    background: `color-mix(in srgb, ${color} ${selected ? 80 : 40}%, transparent)`,
    'box-shadow': `inset 0 0 1px 2px ${selected ? 'var(--background-selected)' : color}`
  }
}

// `bar` is the piece under the cursor and can be one of several once the
// task is cut, so the title shows its own dates rather than the task's
// full span - otherwise every piece would claim the same whole-task range.
//
// Reads the raw task: formatting a moment through the reactive proxy pays a
// trap per internal property access, on every bar at every render.
const timebarSubchildTitle = (reactiveTask, reactiveBar = reactiveTask) => {
  const task = toRaw(reactiveTask)
  const bar = toRaw(reactiveBar)
  const name = task.entity.name
  const startDate = bar.startDate.format('YYYY-MM-DD')
  const endDate = bar.endDate.format('YYYY-MM-DD')
  const duration = isRealSchedule.value
    ? formatDuration(task.duration)
    : formatDuration(task.estimation)
  return `${name} (${startDate} - ${endDate}) ${duration} ${durationUnit.value}`
}

// A bar carrying no segment spans its own dates, which is the uncut case
// and by far the common one. Once it has been cut, each segment is drawn
// and dragged on its own, so the pieces move independently while still
// belonging to the same task or schedule item. Everything downstream keeps
// working because a segment carries startDate and endDate like any other
// time element.
const getBars = timeElement => {
  return timeElement?.segments?.length ? timeElement.segments : [timeElement]
}

const isCut = timeElement => timeElement?.segments?.length > 0

// A cut bar only paints a `.timebar` where a segment actually sits, so the
// gap between two pieces has no element to click on. This sits behind the
// segments (earlier in the DOM, so a segment always wins the hit test on
// its own area) and spans the owner's own overall dates so a click anywhere
// in one of its gaps still resolves to a day and can heal it.
//
// Bounded to the owner's own left/width rather than the full row: on a
// person's row, several non-overlapping tasks can share the same visual
// line, and a full-width catcher for a later task would sit in front of an
// earlier task's own bars for the entire row, stealing its clicks too.
const cutGapCatcherStyle = (timeElement, top = 0, height = '100%') => ({
  position: 'absolute',
  top: typeof top === 'number' ? `${top}px` : top,
  left: `${getTimebarLeft(timeElement)}px`,
  width: `${getTimebarWidth(timeElement)}px`,
  height: typeof height === 'number' ? `${height}px` : height,
  cursor: cutCursor
})

// The cut lands on the day under the cursor and the page decides what it
// means for that bar: opening a gap, widening one, or closing it again.
const onBarCutClick = (timeElement, event) => {
  if (!timelineContentWrapperRef.value) return
  const rect = timelineContentWrapperRef.value.getBoundingClientRect()
  const cursorX = getClientX(event) - rect.left
  const index = Math.floor(
    (timelineContentWrapperRef.value.scrollLeft + cursorX) / cellWidth.value
  )
  const day = displayedDays.value[index]
  if (day) emit('bar-cut', timeElement, day.format('YYYY-MM-DD'))
}

// True the first time it's called after a drag, then resets, so it skips
// only that one trailing click and not the next genuine one.
const consumeDragClick = () => {
  if (!justDragged) return false
  justDragged = false
  return true
}

// While the cut tool is armed a click cuts the bar rather than selecting it.
// It runs before the drag-click guard, which has nothing to swallow here:
// moveTimebar refuses to drag in cut mode, so no trailing click of its own
// is coming. The guard's flag is cleared by the press regardless, since the
// timeline's own mousedown handler opens an interaction either way - this
// order just keeps the cut from depending on that.
const cutsInsteadOfSelecting = (timeElement, event) => {
  if (!props.cutMode) return false
  onBarCutClick(timeElement, event)
  return true
}

const onRootBarClick = (rootElement, event) => {
  if (cutsInsteadOfSelecting(rootElement, event)) return
  if (consumeDragClick()) return
  emit('root-element-selected', rootElement)
}

const onRootToggleClick = rootElement => {
  if (consumeDragClick()) return
  expandRootElement(rootElement)
}

const onChildBarClick = (rootElement, childElement, event) => {
  if (cutsInsteadOfSelecting(childElement, event)) return
  if (consumeDragClick()) return
  emit('item-selected', rootElement, childElement)
}

const onTaskBarClick = (rootElement, childElement, task, event) => {
  if (cutsInsteadOfSelecting(task, event)) return
  if (consumeDragClick()) return
  emit('task-selected', rootElement, childElement, task, selection.value)
}

const getTimebarLeft = timeElement => {
  const startDate = timeElement.startDate || props.startDate
  return columnsFromStart(startDate) * cellWidth.value + barInset.value
}

const getTimebarWidth = timeElement => {
  const startDate = toRaw(timeElement.startDate || props.startDate)
  let endDate =
    toRaw(timeElement.endDate) ||
    (timeElement.startDate && startDate.clone().add(1, 'days')) ||
    toRaw(props.startDate).clone().add(1, 'days')

  if (
    timeElement.man_days > 0 &&
    !timeElement.end_date &&
    !timeElement.endDate
  ) {
    const days = Math.ceil(timeElement.man_days)
    endDate = addBusinessDays(startDate, days - 1)
  }

  const lengthDiff = columnSpan(startDate, endDate)
  // the same gaps as the other zooms, or half a column once it is narrower
  const width = (lengthDiff > 0 ? lengthDiff + 1 : 1) * cellWidth.value
  const gap = lengthDiff > 0 ? 6 : 4
  return Math.max(width - gap, width - cellWidth.value / 2)
}

const expandRootElement = rootElement => {
  if (rootElement.expanded) {
    // clear selected items when collapsing the root element
    selection.value.forEach(item => {
      const taskRootElementId =
        item.parentElement?.parentElement?.id || item.parentElement?.id
      if (taskRootElementId === rootElement.id) {
        removeFromSelection(item)
      }
    })
  }

  emit(
    'root-element-expanded',
    rootElement,
    props.multiline || props.subchildren ? refreshItemPositions : undefined
  )
}

const planEntityLabelKey = rootElement =>
  ({
    Asset: 'schedule.plan_asset_type_tasks',
    Shot: 'schedule.plan_sequence_tasks'
  })[rootElement.for_entity] ?? 'schedule.plan_entity_tasks'

const childNameStyle = (rootElement, index) => {
  const isOdd = index % 2 === 0
  const level = isOdd ? 0.7 : 0.9
  return {
    background: colors.fadeColor(rootElement.color, level)
  }
}

const childrenStyle = (
  rootElement,
  isMultiline = false,
  setBackground = false
) => {
  const style = {
    'border-bottom': `1px solid ${rootElement.color}`,
    'border-left': `1px solid ${rootElement.color}`
  }
  if (isMultiline) {
    const nbLines = getNbLines(rootElement.children)
    style.height = `${40 * nbLines + 10}px`

    if (setBackground) {
      style.background = colors.fadeColor(rootElement.color, 0.7)
    }
  }
  return style
}

const showEditMilestoneModal = (day, milestone) => {
  if (canEditMilestones.value) {
    milestonePopoverRef.value?.hide({ immediate: true })
    modals.edit = true
    if (milestone) {
      Object.assign(milestoneToEdit, {
        ...milestone,
        date: parseDate(milestone.date)
      })
    } else {
      Object.assign(milestoneToEdit, {
        date: day,
        name: undefined,
        id: undefined,
        milestone_type: undefined,
        color: undefined,
        department_id: undefined
      })
    }
  }
}

const editMilestone = milestone => {
  showEditMilestoneModal(null, milestone)
}

// A single milestone opens straight in the editor; a merged flag lists them in
// the popover, where each one is picked.
const onMilestoneGroupClick = (group, event) => {
  if (group.milestones.length === 1) {
    editMilestone(group.milestones[0])
  } else {
    showMilestonePopover(group, event)
  }
}

const onMilestoneGroupKeydown = (group, event) => {
  if (group.milestones.length === 1) {
    editMilestone(group.milestones[0])
  } else {
    milestonePopoverRef.value?.show(group, event.currentTarget, {
      moveFocus: true
    })
  }
}

// Listens to Tab rather than focus: useModal gives the focus back to the flag
// on close, which must not reopen the popover.
const showMilestonePopover = (group, event) => {
  milestonePopoverRef.value?.show(group, event.currentTarget)
}

const hideMilestonePopover = () => {
  milestonePopoverRef.value?.hide()
}

const hideEditMilestoneModal = () => {
  modals.edit = false
}

// the modal closes once the milestone is saved or deleted
const runMilestoneAction = async (action, milestone) => {
  loading.edit = true
  try {
    await store.dispatch(action, milestone)
    modals.edit = false
  } catch (err) {
    console.error(err)
    errors.edit = true
  } finally {
    loading.edit = false
  }
}

const confirmEditMilestone = milestone =>
  runMilestoneAction('saveMilestone', milestone)

const removeMilestone = milestone =>
  runMilestoneAction('deleteMilestone', milestone)

const getDropForbiddenReason = (item, person) => {
  // person may be any root element (e.g. a task type row on the production
  // schedule): only actual person rows carry a departments list
  if (!item || !person?.departments) {
    return 'team'
  }
  if (person.inactive) {
    return 'inactive'
  }
  const production = openProductions.value.find(
    ({ id }) => id === item.project_id
  )
  if (!production || !production.team.includes(person.id)) {
    return 'team'
  }
  const reason = props.assignRule?.(item, person)
  if (reason) {
    return reason
  }
  const isDepartmentMember =
    !person.departments.length ||
    !item.department ||
    person.departments.includes(item.department.id)
  return isDepartmentMember ? null : 'department'
}

const checkUserIsAllowed = (item, person) =>
  !getDropForbiddenReason(item, person)

const cancelExpandHover = () => {
  clearTimeout(expandHoverTimer)
  expandHoverRootId = null
}

const onRootDragEnter = (event, rootElement) => {
  if (!props.draggedItems?.length) {
    return
  }
  if (rootElement.expanded || rootElement.loading) {
    return
  }
  if (expandHoverRootId === rootElement.id) {
    return
  }
  clearTimeout(expandHoverTimer)
  expandHoverRootId = rootElement.id
  expandHoverTimer = setTimeout(() => {
    expandHoverRootId = null
    expandRootElement(rootElement)
  }, 600)
}

const onRootDragLeave = (event, rootElement) => {
  if (event.currentTarget.contains(event.relatedTarget)) {
    return
  }
  if (expandHoverRootId === rootElement.id) {
    cancelExpandHover()
  }
}

const onTaskDragEnter = (event, rootElement) => {
  const items = props.draggedItems || []
  if (!items.length) {
    return
  }
  // one forbidden task forbids the whole batch: no silent partial drop
  const reason = items
    .map(item => getDropForbiddenReason(item, rootElement))
    .find(Boolean)
  if (reason) {
    dropTarget.rootElementId = rootElement.id
    dropTarget.forbidden = reason
    return
  }
  event.currentTarget.classList.add('droppable')
}

// resolve the hovered column the same way as the position bar: the
// previous math hardcoded a 300px entity panel offset and counted week
// cells as days, landing drops on the wrong date.
// Multiple tasks chain sequentially from the aimed day: each next task
// starts on the first business day after the previous one ends.
const getDropRanges = (event, rootElement, items) => {
  if (!columns.value.length) {
    return []
  }
  if (!wrapperRect) {
    wrapperRect = timelineContentWrapperRef.value.getBoundingClientRect()
  }
  const cursorX = getClientX(event) - wrapperRect.left
  const index = Math.floor(
    (timelineContentWrapperRef.value.scrollLeft + cursorX) / cellWidth.value
  )
  const dropDate =
    columns.value[Math.min(Math.max(index, 0), columns.value.length - 1)]
  let cursorDate = addBusinessDays(dropDate, 0, rootElement.daysOff)
  return items.map(item => {
    const startDate = cursorDate
    const endDate = item?.estimation
      ? addBusinessDays(
          startDate,
          minutesToDays(organisation.value, item.estimation) - 1,
          rootElement.daysOff
        )
      : startDate
    cursorDate = addBusinessDays(endDate, 1, rootElement.daysOff)
    return { item, startDate, endDate }
  })
}

const onTaskDragOver = (event, rootElement) => {
  const items = props.draggedItems || []
  if (
    items.length &&
    dropTarget.forbidden &&
    dropTarget.rootElementId === rootElement.id
  ) {
    // the explanation pill follows the cursor so it cannot be missed,
    // through a CSS variable: a reactive left would render the whole
    // timeline on every mouse move
    if (!wrapperRect) {
      wrapperRect = timelineContentWrapperRef.value.getBoundingClientRect()
    }
    const left =
      timelineContentWrapperRef.value.scrollLeft +
      getClientX(event) -
      wrapperRect.left +
      16
    event.currentTarget.style.setProperty('--drop-message-left', `${left}px`)
    // no preventDefault: the browser shows the native no-drop cursor
    return
  }
  event.preventDefault()
  if (!items.length) {
    return
  }
  const ranges = getDropRanges(event, rootElement, items)
  if (!ranges.length) {
    return
  }
  const segments = ranges.map(({ item, startDate, endDate }) => ({
    id: item.id,
    left: getTimebarLeft({ startDate }),
    width: getTimebarWidth({ startDate, endDate }),
    color: item.type_color || null
  }))
  // dragover fires on every mouse move: a new array would render the whole
  // timeline each time, while the ghost only changes with the aimed day
  if (
    dropTarget.rootElementId !== rootElement.id ||
    !isSameSegments(dropTarget.segments, segments)
  ) {
    dropTarget.rootElementId = rootElement.id
    dropTarget.segments = segments
  }
}

const isSameSegments = (segments, others) =>
  segments.length === others.length &&
  segments.every(
    (segment, index) =>
      segment.id === others[index].id &&
      segment.left === others[index].left &&
      segment.width === others[index].width
  )

const clearDropTarget = () => {
  dropTarget.rootElementId = null
  dropTarget.forbidden = null
  dropTarget.segments = []
}

const onTaskDragLeave = event => {
  // child elements fire dragleave too: only react when the cursor
  // actually leaves the row
  if (event.currentTarget.contains(event.relatedTarget)) {
    return
  }
  event.currentTarget.classList.remove('droppable')
  clearDropTarget()
}

const onTaskDrop = (event, rootElement) => {
  event.currentTarget.classList.remove('droppable')
  clearDropTarget()

  const items = [...(props.draggedItems || [])]
  if (
    !items.length ||
    items.some(item => !checkUserIsAllowed(item, rootElement))
  ) {
    return
  }

  const ranges = getDropRanges(event, rootElement, items)
  ranges.forEach(({ item, startDate, endDate }) => {
    // a copy: the task of a refused drop stays in the unassigned tasks as
    // it was, under the name the page gave it (with its sequence)
    const scheduleItem = {
      ...item,
      full_entity_name:
        item.full_entity_name ||
        `${item.entity_type_name} / ${item.entity_name}`,
      start_date: startDate.format('YYYY-MM-DD'),
      due_date: endDate.format('YYYY-MM-DD'),
      parentElement: rootElement
    }

    emit(
      'item-drop',
      scheduleItem,
      rootElement,
      props.multiline ? refreshItemPositions : undefined
    )
  })
}

const exportData = () => {
  return {
    header: daysAvailable.value,
    hierarchy: props.hierarchy
  }
}

/**
 * Set the position of items in the schedule, avoiding collisions.
 * Add a `line` attribute to each item.
 *
 * @param {Array<Object>} items - The list of items to position.
 * @param {Moment.unitOfTime} unitOfTime - A unit of time (eg. 'days', 'weeks', 'months', ...).
 */
// A cut item occupies its pieces, not the whole stretch between the first and
// the last one: the gaps are exactly where something else may sit. Measuring it
// by one aggregate range pushed anything that fits inside a gap down onto a
// second line, where it read as a bar stranded below its own row's label.
const itemRanges = (item, period, unitOfTime, minDate) => {
  const bars = item.segments?.length ? item.segments : [item]
  return bars.map(bar => [
    toRaw(bar.startDate).clone().startOf(period).diff(minDate, unitOfTime),
    toRaw(bar.endDate).clone().endOf(period).diff(minDate, unitOfTime)
  ])
}

const setItemPositions = (items, unitOfTime = 'days') => {
  if (!items?.length) {
    return
  }
  // the week columns start on Monday whatever the locale
  const period = unitOfTime === 'weeks' ? 'isoWeek' : unitOfTime
  const minDate = moment
    .min(items.map(item => toRaw(item.startDate)))
    .clone()
    .startOf(period)

  // one entry per line: the [start, end] ranges already placed on it
  const lines = []
  const lineByItemId = new Map()
  items.forEach(item => {
    const ranges = itemRanges(item, period, unitOfTime, minDate)
    let line = 0
    while (
      lines[line]?.some(([s, e]) =>
        ranges.some(([start, end]) => start <= e && end >= s)
      )
    ) {
      line++
    }
    if (!lines[line]) {
      lines[line] = []
    }
    lines[line].push(...ranges)
    item.line = line
    lineByItemId.set(item.id, line)
  })
  rowLines.set(toRaw(items), lineByItemId)
}

// Watchers
// --------------------------------------------------------------------------
// the drag can end anywhere (drop elsewhere, Escape): dragleave alone
// cannot be trusted to clear the drop preview or the spring-load timer
watch(
  () => props.draggedItems,
  items => {
    if (!items?.length) {
      clearDropTarget()
      cancelExpandHover()
    }
  }
)

watch([() => props.startDate, () => props.endDate], resetScheduleSize)

// the full project zoom refits its columns to the width
watch(cellWidth, resetScheduleSize)

watch(
  () => props.zoomLevel,
  () => {
    resetScheduleSize()
    refreshAllItemPositions()
    setScrollPosition(0)
    if (timelineContentWrapperRef.value) {
      timelineContentWrapperRef.value.scrollLeft = 0
    }
    if (timelineHeaderRef.value) {
      timelineHeaderRef.value.scrollLeft = 0
    }
  }
)

watch(
  () => props.isLoading,
  () => {
    nextTick(resetScheduleSize)
  }
)

watch(
  currentProduction,
  () => {
    if (props.withMilestones && !props.milestones) {
      store.dispatch('loadMilestones', currentProduction.value)
    }
  },
  { immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  moveEvents = [
    ['mousemove', onMouseMove],
    ['touchmove', onMouseMove]
  ]
  domEvents = [
    ['mouseup', stopBrowsing],
    ['mouseleave', stopBrowsing],
    ['touchend', stopBrowsing],
    ['touchcancel', stopBrowsing]
  ]
  resetScheduleSize()
  addEvents(domEvents)
  // `resize` only fires on window, never on document.
  window.addEventListener('resize', resetScheduleSize)
  if (
    typeof ResizeObserver !== 'undefined' &&
    timelineContentWrapperRef.value
  ) {
    wrapperObserver = new ResizeObserver(() => {
      wrapperWidth.value = timelineContentWrapperRef.value?.clientWidth || 0
    })
    wrapperObserver.observe(timelineContentWrapperRef.value)
  }
})

onBeforeUnmount(() => {
  cancelExpandHover()
  removeEvents(domEvents)
  removeEvents(moveEvents)
  if (positionBarFrame) cancelAnimationFrame(positionBarFrame)
  if (moveFrame) cancelAnimationFrame(moveFrame)
  window.removeEventListener('resize', resetScheduleSize)
  wrapperObserver?.disconnect()
  document.body.style.cursor = 'default'
})

// The entity rows read the widget state (zoom, dates, selection) through
// these helpers rather than through a dozen function props.
provide('scheduleRowHelpers', {
  cachedDayOffRange,
  cutGapCatcherStyle,
  dateStatusStyle,
  dayOffStyle,
  displayDate,
  formatDuration,
  getBars,
  getNbLines,
  isCut,
  isDarkTheme,
  isDurationInHours,
  isOverlapping,
  isVisible,
  lineOf,
  statuses,
  taskTimesheets,
  timebarChildStyle,
  timebarSubchildStyle,
  timebarSubchildTitle,
  timelineMultilineStyle,
  timelineSubchildrenStyle,
  timesheetStyle
})

defineExpose({
  applyMoveToLoadedRows,
  exportData,
  getShownDate,
  isEditingDates,
  refreshAllItemPositions,
  refreshItemPositions,
  refreshManDays,
  resetScheduleSize,
  resetSelection,
  scrollByPeriod,
  scrollToDate,
  scrollToToday,
  setScrollPosition
})
</script>

<style lang="scss" scoped>
.dark {
  .entities {
    background: inherit;
  }

  .schedule.zoom-level-0 {
    .timeline-content {
      background-image: url('@/assets/background/schedule-dark-1.svg');
    }
  }

  .schedule.zoom-level-1 {
    .timeline-content {
      background-image: url('@/assets/background/schedule-dark-1.svg');
    }
  }

  .timeline {
    .timeline-header {
      background: transparent;

      .day .day-name {
        margin: 0;
        padding-bottom: 0;
        &.new-month {
          border-left: 2px solid var(--text-strong);
        }
      }
    }

    // the task bars carry their own light color
    .timeline-content .entity-line.child-line :deep(.timebar) {
      color: $dark-grey;
    }
  }
}

.schedule-wrapper {
  position: relative;
  height: 100%;
}

.schedule {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  bottom: 0;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: row;
}

.entities {
  background: $white;
  min-width: 300px;
  padding-bottom: 20px; //hack due to custom scrollbar
  overflow: hidden;
  z-index: 2;

  .entity-line {
    max-width: 300px;
    min-width: 300px;
  }
}

.schedule-wrapper :deep(.status-date) {
  position: absolute;
  top: 2px;
  width: 4px;
  height: 36px;
  z-index: 100;

  .dark & {
    box-shadow: var(--shadow-sm);
  }
}

.schedule-wrapper :deep(.status-date-wip) {
  background-color: blue;
  text-align: left;
}
.schedule-wrapper :deep(.status-date-wip.status-date-gap) {
  transform: translateX(calc(-100% - 2px));
}
.schedule-wrapper :deep(.status-date-wfa) {
  background-color: purple;
  text-align: center;
}
.schedule-wrapper :deep(.status-date-done) {
  background-color: green;
  text-align: right;
}
.schedule-wrapper :deep(.status-date-done.status-date-gap) {
  transform: translateX(calc(100% + 2px));
}

.entity-name-list {
  padding-top: 85px;

  &.without-milestones {
    padding-top: 54px;
  }
}

.entity-line {
  font-size: var(--font-size-lg);
  height: 40px;
  margin-bottom: 10px;
  padding: var(--space-2);

  .flexrow-item {
    margin: 0;

    &.mr1 {
      margin-right: var(--space-2);
    }
  }

  .expand {
    cursor: pointer;
    margin-right: var(--space-2);
  }

  .root-element-link,
  .root-element-link + * {
    margin-left: var(--space-2);
  }

  // the icon centered on the name: set on its baseline, it stood above the
  // capitals
  .root-element-link {
    align-items: center;
    display: flex;
  }

  &.child-line {
    height: 40px;
    margin-bottom: 0;
    font-size: 1em;

    &:not(.multiline) {
      &:nth-child(odd) {
        background: rgba(200, 200, 200, 0.2);
      }
    }
  }
}

.timeline {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-top: 0;

  .timeline-header {
    white-space: nowrap;
    position: relative;
    margin-left: 2px;
    padding-right: 20px; //hack due to custom scrollbar
    padding-bottom: 0;
    overflow: hidden;
    z-index: 0;
    min-height: 85px;
    color: var(--text-strong);

    &.without-milestones {
      min-height: 54px;
    }

    .day {
      display: inline-block;
      font-size: var(--font-size-2xs);

      &.without-milestones {
        margin-top: 17px;
      }

      &.week {
        margin-top: 8px;
      }

      &.without-milestones.week {
        margin-top: 20px;
      }

      .week-number {
        color: var(--text-alt);
        display: inline-block;
        font-size: var(--font-size-3xs);
        padding-left: 3px;
      }

      .day-name {
        color: var(--text-alt);
        padding-left: 1px;
        text-align: center;
        text-transform: uppercase;

        &.new-week {
          border-left: 2px solid var(--text-strong);

          .zoom-level-2 & {
            border-left: none;
          }
        }

        // The gray of the weekday letters reads at 2.2:1 on the orange
        &.closure {
          background-color: var(--closure-header);
          color: var(--text-strong);
          font-weight: 600;
        }
      }

      .day-number {
        color: var(--text-strong);
        padding-top: var(--space-1);
      }

      .closure-icon,
      .day-off-icon {
        margin-right: 1px;
        vertical-align: -1px;
      }

      .closure-icon {
        color: var(--closure-icon);
      }

      .day-off-icon {
        color: var(--day-off-text);
      }

      .month-name {
        background: var(--background);
        border-left: 2px solid var(--text-strong);
        bottom: 0;
        color: var(--text-strong);
        font-size: var(--font-size-3xs);
        padding-bottom: 24px;
        padding-left: var(--space-1);
        top: 10px;
        text-transform: uppercase;
        position: absolute;
        z-index: -1;
      }
    }
  }

  .timeline-content-wrapper {
    margin-left: 2px;
    overflow: auto;

    .timeline-content {
      position: relative;
      overflow: hidden;

      .timeline-position {
        visibility: hidden;
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        background: rgba(200, 255, 200, 0.3);
        // purely visual overlay: crossing it must not fire dragleave on
        // the row below (it made the drop ghost flicker)
        pointer-events: none;
        z-index: 100;

        &.today {
          visibility: visible;
          background: rgba(255, 200, 255, 0.3);
        }
      }

      .timeline-element {
        position: relative;
      }

      .milestone-vertical-line {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 1px;
        border-left: 2px dashed var(--text-strong);
        margin-left: -1px;
        pointer-events: none;
        z-index: 100;
      }

      .entity-line {
        width: 100%;
        position: relative;

        &.multiline {
          position: absolute;
          width: auto;

          :deep(.timebar) {
            display: flex;
            align-items: center;
            height: calc(100% - 3px);
            padding: 2px;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
          }
        }

        :deep(.timebar) {
          position: absolute;
          top: 0;
          height: 14px;
          border-radius: var(--radius-xs);
          display: flex;
          z-index: 101;

          &.selected {
            box-shadow: 0 0 0 3px var(--background-selected);
          }

          .timebar-center {
            width: 100%;
          }

          .timebar-left-hand {
            cursor: w-resize;
            width: 30px;
          }

          .timebar-right-hand {
            cursor: e-resize;
            width: 30px;
          }
        }

        :deep(.subchildren .subchild .timebar) {
          position: absolute;
          color: var(--text-strong);
          height: 34px;
          line-height: 34px;
          font-size: var(--font-size-xs);
          padding: 0 5px;
          white-space: nowrap;

          // A cut bar is drawn as one piece per segment, and a piece can be
          // a single day wide. The 5px padding above is sized for a normal
          // multi-day bar's label; on a single-day piece it eats most of the
          // width, leaving next to nothing to grab with the mouse.
          &.timebar-cut {
            padding: 0 1px;
          }
        }

        // A cut bar is drawn as one piece per segment. Squaring the inner
        // edges keeps the pieces reading as parts of one interrupted bar
        // rather than as separate tasks sitting on the same row.
        .timebar.timebar-cut {
          border-radius: 2px;
        }

        .timebar-wrapper {
          .timebar {
            width: 100%;
            height: 100%;
          }
        }
        &.child-line {
          padding: 0;

          // A child bar is drawn as one piece per segment once it is cut, and
          // the pieces below are in the flow, so each extra one would claim
          // another line of its own and shove the person rows underneath out
          // of line with their names. This holds the one line they share, no
          // matter how many pieces there are.
          :deep(.child-bars) {
            position: relative;
            height: 20px;

            .timebar {
              position: absolute;
            }
          }

          &.multiline :deep(.timebar) {
            top: 0;
            font-size: var(--font-size-2xs);
          }

          :deep(.timebar) {
            position: relative;
            overflow: initial;
            background: rgba(0, 0, 50, 0.2);
            top: 13px;
            font-size: var(--font-size-3xs);

            &.invalid {
              box-shadow: 0 0 4px 2px $red;
            }

            &.with-timesheets {
              top: 18px;
            }

            &.timebar-ghost {
              position: absolute;

              &-before {
                margin-top: -7px;
              }
              &-after {
                margin-top: 7px;
              }
            }

            &.timebar-subchildren {
              top: 0;
              height: 20px;
              font-size: var(--font-size-xs);
              font-weight: 600;
            }
          }

          :deep(.timebar-left-hand),
          :deep(.timebar-right-hand) {
            position: absolute;
            top: 0;
            bottom: 0;
            width: 20px;
          }
          :deep(.timebar-left-hand) {
            left: -12px;
          }
          :deep(.timebar-right-hand) {
            right: -12px;
          }

          :deep(.timesheet) {
            position: absolute;
            height: 6px;
            border-radius: var(--radius-xs);
            z-index: 101;
            transition: top var(--duration-fast);
          }
        }
      }
    }

    .timeline-content:hover {
      .timeline-position {
        visibility: visible;
      }
    }
  }
}

.zoom-level-0 {
  // the timeline takes the free width for its columns to fit in, instead of
  // the width of its columns
  .timeline {
    flex: 1 1 0;
    min-width: 0;
  }
  .timeline-content {
    background-image: url('@/assets/background/schedule-white-1.svg');
  }
}

.zoom-level-1 {
  .timeline-content {
    background-image: url('@/assets/background/schedule-white-1.svg');
  }
  .day {
    width: 20px;
  }
}

.zoom-level-2 {
  .day {
    width: 20px;
  }
}

.schedule.zoom-level-3 {
  .day {
    width: 40px;
  }
}

.schedule.zoom-level-4 {
  .day {
    width: 60px;
  }
}

.schedule.zoom-level-5 {
  .day {
    width: 120px;
  }
}

.entity-name {
  display: flex;
  align-items: center;
  line-height: 1.1em;

  &.root {
    border-top-left-radius: var(--radius-md);
    border-bottom-left-radius: var(--radius-md);
  }

  &.root.expanded {
    border-bottom-left-radius: 0;
  }

  input {
    width: 30px;
    text-align: right;
    background: transparent;
    color: var(--text-strong);
    margin-right: var(--space-1);
    font-size: var(--font-size-lg);
  }

  .man-days-unit {
    color: var(--text-strong);
    font-size: var(--font-size-2xs);
    margin-right: var(--space-1);
    display: inline;
  }

  .avatar {
    margin: 0;
    padding: 0;
  }

  // the flag of an inactive person sits on the corner of the avatar
  &.root.inactive > .avatar {
    overflow: visible;
    position: relative;
  }
}

.child-name .entity-name span.man-days-unit-wrapper {
  padding-left: 0;
  width: 60px;
  text-align: right;
}

.children-loader {
  display: flex;
  align-items: center;
  justify-content: center;

  // the skeleton of the rows takes the width of its column
  > * {
    flex: 1;
    min-width: 0;
  }
}

.skeleton-line {
  align-items: center;
  display: flex;

  // the bars stay in view, wherever the timeline is scrolled
  .timeline-content & {
    left: 0;
    position: sticky;
    width: 480px;

    .skeleton-block {
      border-radius: var(--radius-sm);
      height: 20px;
    }
  }
}

// Keep the expanded row at a stable two-line height while its tasks
// load, so the content doesn't jump in under the skeleton.
.children-loading {
  align-items: center;
  display: flex;
  min-height: 90px;

  .children-loader {
    flex: 1;
  }
}

.children {
  position: relative;
  margin-bottom: var(--space-4);
  min-height: 40px;
}

// preview of where the dragged task would land, at its estimated span
.drop-ghost {
  background: color-mix(
    in srgb,
    var(--timebar-color, #888) 25%,
    var(--background)
  );
  border: 2px dashed var(--timebar-color, #888);
  border-radius: var(--radius-sm);
  height: 30px;
  pointer-events: none;
  position: absolute;
  top: 5px;
  z-index: 200;
}

.dark .drop-ghost {
  // the dark background swallows the 25% tint: raise the color share
  background: color-mix(
    in srgb,
    var(--timebar-color, #888) 55%,
    var(--background)
  );
}

// crossed-out row: the person cannot receive the dragged task
.drop-forbidden {
  align-items: center;
  background: repeating-linear-gradient(
    -45deg,
    rgba(229, 57, 53, 0.08),
    rgba(229, 57, 53, 0.08) 10px,
    transparent 10px,
    transparent 20px
  );
  bottom: 0;
  display: flex;
  left: 0;
  pointer-events: none;
  position: absolute;
  right: 0;
  top: 0;
  z-index: 200;

  .drop-forbidden-message {
    align-items: center;
    background: var(--background-alt-2);
    border: 1px solid $red;
    border-radius: var(--radius-pill);
    color: $red;
    display: flex;
    font-size: var(--font-size-sm);
    gap: var(--space-1);
    padding: var(--space-1) var(--space-2);
    // follows the drag cursor: dragover sets the variable on the row
    left: var(--drop-message-left, 16px);
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    white-space: nowrap;
  }
}
.timeline-element:last-child .children {
  margin-bottom: 0;
}

.child {
  padding-bottom: 1px;
  padding-top: 1px;
}

.child-name .entity-name span {
  color: var(--text-strong);
  padding-left: var(--space-8);

  .filler {
    margin: 0;
  }
}

.total-man-days {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  position: absolute;
  background: var(--background);
  color: var(--text-strong);
  height: 85px;
  min-width: 300px;
  padding-bottom: 2px;
  padding-left: 5px;
  padding-right: 5px;
  z-index: 2;

  .actions .button {
    opacity: 0.5;

    &:hover {
      opacity: 1;
    }
  }

  .total-value {
    font-size: var(--font-size-xl);
  }

  &.without-milestones {
    padding-top: 20px;
    height: 54px;
  }
}

.milestone {
  min-height: 48px;
  text-align: center;

  .day.new-week & {
    transform: translateY(16.5px);
  }

  .bull {
    font-size: var(--font-size-xl);
    line-height: 10px;
  }
}

.milestone-flags {
  position: absolute;
  top: 0;
  left: 0;
  height: 0;
  z-index: 2;
}

.milestone-flag {
  align-items: center;
  background: var(--background-alt-2);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  box-shadow: var(--shadow-sm);
  color: var(--text-strong);
  display: flex;
  font-size: var(--font-size-2xs);
  font-weight: 600;
  height: 18px;
  overflow: hidden;
  position: absolute;
  // Between the month names and the week numbers.
  top: 25px;
  // Centers the color stripe on the day.
  margin-left: -2px;
  white-space: nowrap;

  &:focus-visible {
    outline: 2px solid var(--milestone-color);
  }

  &.compact {
    background: transparent;
    box-shadow: none;
  }
}

// One stripe per milestone of the day: a merged flag shows every color.
.milestone-flag-stripes {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: 4px;

  .milestone-flag-stripe {
    flex: 1;
  }

  .compact & {
    border-radius: var(--radius-xs);
  }
}

.milestone-flag-label {
  align-items: center;
  display: flex;
  gap: 3px;
  min-width: 0;
  padding: 0 5px 0 4px;
}

.milestone-flag-name {
  overflow: hidden;
  text-overflow: ellipsis;
}

.milestone-flag-more {
  background: var(--milestone-color);
  border-radius: var(--radius-sm);
  color: $white;
  flex-shrink: 0;
  font-size: var(--font-size-sm);
  padding: 0 4px;
}

.root-element-name {
  cursor: pointer;
  padding-left: 10px;
  white-space: nowrap;
  color: var(--text-strong);
}

// The avatar and the bar of an inactive person go gray, not the flag on the
// avatar. The name keeps its color: the gray text tokens fail the contrast on
// white.
.entity-name.root.inactive > .avatar > :not(.inactive-flag),
.subchild-avatar.inactive > :not(.inactive-flag),
.root-element.inactive .timebar-wrapper {
  filter: grayscale(1);
  opacity: 0.5;
}

.inactive-flag {
  background: var(--background-alt);
  border-radius: 50%;
  bottom: -3px;
  box-shadow: 0 0 0 2px var(--background);
  color: var(--text);
  display: inline-flex;
  padding: 2px;
  position: absolute;
  right: -4px;
}

.child-element-name {
  padding-left: 10px;
  color: var(--text);
}

.date-widget {
  height: 20px;
  padding-top: 3px;

  .add-milestone {
    display: none;
    cursor: pointer;
    text-align: center;

    .button {
      background: black;
      border: none;
      color: $white;
      height: 20px;
      margin-top: -2px;
      padding: 0;
      width: 20px;
    }
  }

  &.with-milestones:hover {
    .add-milestone {
      background: $light-green-light;
      display: block;
    }

    .day-name {
      display: none;
    }
  }
}

.hidden-milestones {
  margin-top: 43px;
}

.timebar-wrapper {
  position: absolute;
  height: 30px;
  top: 4px;
  padding: 0;
  border-radius: var(--radius-sm);

  &.thinner {
    height: 14px;
    top: 14px;
  }
}

// Sits behind the actual bars (earlier in the DOM, so a bar always wins the
// hit test over its own area) and only exists while cutting, so it never
// changes normal appearance or interaction.
.schedule-wrapper :deep(.cut-gap-catcher) {
  z-index: 0;
}

.schedule-wrapper :deep(.day-off) {
  position: absolute;
  width: 19px;
  height: 100%;
  line-height: 40px;
  text-align: center;
  color: var(--text-strong);
  background-color: #f0f0f0;

  .dark & {
    background-color: #43474d;
  }

  &.day-off-sub-zone {
    background-color: initial;
  }

  .day-off-icon {
    position: absolute;
    left: 0;
    top: 15px;
    width: 100%;
    z-index: 100;
  }
}

.day-name-off,
.weekend {
  background-color: rgba(200, 200, 200, 0.3);

  .dark & {
    background-color: rgba(200, 200, 200, 0.1);
  }
}

input::-webkit-outer-spin-button,
input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type='number'] {
  -moz-appearance: textfield;
}

.dark {
  .sub-zone {
    opacity: 0.8;
  }
}
.sub-zone {
  background: $black;
  position: absolute;
  opacity: 0.4;
  top: 0;
  bottom: 0;
}

.closure-band {
  position: absolute;
  top: 0;
  bottom: 0;
  background-color: var(--closure-band);
  pointer-events: none;
}

.droppable {
  background-color: rgba(var(--selectable-accent-rgb), 0.5) !important;

  :deep(*) {
    pointer-events: none;
  }
}

.schedule-wrapper :deep(.subchildren) {
  margin-top: 7px;
}

.subchild-avatar {
  display: inline-flex;
  position: relative;
}

.subchild-label {
  display: flex;
  padding: 5px 5px 5px 15px;
  margin-left: 40px;
  margin-bottom: 10px;
  align-items: center;
  gap: 10px;
  border-top-left-radius: var(--radius-lg);
  border-bottom-left-radius: var(--radius-lg);
  font-weight: 600;
  color: var(--text);
}

.schedule-wrapper :deep(.subchild) {
  position: relative;
}

.schedule-wrapper :deep(.subchild + .subchild) {
  margin-top: 10px;
}

.schedule-wrapper :deep(.subchild),
.subchild-label {
  box-shadow: var(--shadow-sm);

  .dark & {
    box-shadow: 0 0 1px 0 $white;
  }
}

// where the assignee rows would be: muted, no card (outranks the
// nth-child stripes below)
.child > .subchild-label.empty,
.child-empty {
  background: none;
  box-shadow: none;
  color: var(--text);
  font-style: italic;
  font-weight: 400;
  height: 40px;
}

// the count above its button, in the 40px of an assignee row
.child > .subchild-label.empty {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 0;
  line-height: 1.2;
  padding-top: 0;
  padding-bottom: 0;
}

.child-empty {
  display: flex;
  align-items: center;
  padding-left: 15px;
}

.plan-entity {
  font-style: normal;
  height: auto;
  opacity: 0.7;
  padding: 0;

  &:hover {
    opacity: 1;
  }
}

.subchild-label:nth-child(even),
.schedule-wrapper :deep(.subchild:nth-child(odd)) {
  background-color: rgba(0, 0, 0, 0.15);
}

.subchild-label:nth-child(odd),
.schedule-wrapper :deep(.subchild:nth-child(even)) {
  background-color: rgba(0, 0, 0, 0.05);
}

.schedule-wrapper :deep(.subchild .day-off) {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: -1px;

  .day-off-icon {
    position: initial;
  }
}

.schedule-wrapper :deep(.subchild:nth-child(odd) .day-off) {
  background-color: #c4c4c4;

  .dark & {
    background-color: #515357;
  }
}

.schedule-wrapper :deep(.subchild:nth-child(even) .day-off) {
  background-color: #e2e2e2;

  .dark & {
    background-color: #414349;
  }
}
// On a phone or a tablet the names go over the timeline (see isNamesOver):
// their column becomes a layer that lets the touches through, and each row
// grows by a floor (--name-floor) where its name is written, above its bar.
.schedule.names-over {
  // (!important: the pages pad the column of names, there is none left)
  padding-left: 0 !important;

  .entities {
    background: transparent;
    bottom: 0;
    left: 0;
    min-width: 0;
    pointer-events: none;
    position: absolute;
    right: 0;
    // under the dates: the names scroll out below them
    top: 85px;
    // over the day off icons and the today column (100) the names cross,
    // under the drop ghost (200)
    z-index: 150;

    &.without-milestones {
      top: 54px;
    }

    .entity-line {
      max-width: none;
      min-width: 0;
    }

    // the timeline shows its own
    .children-loader {
      visibility: hidden;
    }

    // a tablet still plans and estimates: the button and the fields answer
    .plan-entity,
    input {
      pointer-events: auto;
    }
  }

  // (its expand-all button goes with it: a page that shows one offers it
  // in its own toolbar there, as ProductionSchedule does)
  .total-man-days {
    display: none;
  }

  .entity-name-list,
  .entity-name-list.without-milestones {
    padding-top: 0;
  }

  // What still answers a finger, no wider than its text. A swipe that
  // starts there browses the rows (startBrowsing): without touch-action
  // the browser scrolled the timeline under it too, twice as far.
  .expand,
  .root-element-name,
  .root-element-link,
  .child-element-name {
    flex: none;
    pointer-events: auto;
    touch-action: none;
  }

  // the name stands in the floor, the 40px under it are those of the bar
  // (!important: the tints and the borders of the column are inline styles)
  .entity-name.root,
  .child-name .entity-name {
    background: none !important;
    border-color: transparent !important;
    font-size: 1em;
    height: calc(40px + var(--name-floor));
    padding: 0 var(--space-1) 40px;
  }

  // the floor parts the rows: no gap between them
  .entity-line:not(.child-line) {
    margin-bottom: 0;
  }

  .entity-name.root {
    font-weight: 600;

    .expand {
      height: var(--name-floor);
      margin: 0 var(--space-1) 0 0 !important;

      svg {
        height: var(--name-floor);
        width: 18px;
      }
    }

    // the flag of an inactive person stays, before the name
    > .avatar > :not(.inactive-flag) {
      display: none;
    }

    .inactive-flag {
      background: none;
      box-shadow: none;
      padding: 0;
      position: static;
    }

    // the name gives way to the link and the estimate, its label no wider
    .root-element-name {
      flex: 0 1 auto;
      min-width: 0;
      padding-left: var(--space-1);
    }
  }

  // Each name stands on a label in the colors of the page, the width of its
  // text: the columns, the lines and the icons of the timeline go on under
  // it, out of the way of the text and of its buttons.
  .entity-name.root,
  .child-name .entity-name,
  .subchild-label:not(.empty) {
    isolation: isolate;
    max-width: 100%;
    position: relative;
    width: max-content;

    &::before {
      background: var(--background);
      border-radius: var(--radius-sm);
      content: '';
      height: var(--name-floor);
      left: 0;
      opacity: 0.85;
      pointer-events: none;
      position: absolute;
      right: 0;
      top: 0;
      z-index: -1;
    }
  }

  // the label starts at the name, past the indent of the row
  .child-name .entity-name::before,
  .subchild-label::before {
    left: var(--space-4);
  }

  .subchild-label:not(.empty) {
    padding-right: var(--space-1);
  }

  .child-name .entity-name {
    font-size: var(--font-size-sm);

    // the name only: the estimate beside it keeps its own layout
    .filler {
      display: block;
      max-width: 100%;
      overflow: hidden;
      padding-left: var(--space-5);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .entities .children,
  .child {
    background: none !important;
    border-color: transparent !important;
  }

  // an assignee: the name alone, the floor above the bars of its row
  .subchild-label {
    align-items: flex-start;
    background: none;
    box-shadow: none;
    font-size: var(--font-size-sm);
    line-height: var(--name-floor);
    margin-bottom: calc(10px + var(--name-floor));
    margin-left: 0;
    padding: 0 0 0 var(--space-5);
    white-space: nowrap;

    :deep(.avatar) {
      display: none;
    }

    // the flag of an inactive person stays, before the name, on its line
    .subchild-avatar {
      align-items: center;
      height: var(--name-floor);

      &:not(.inactive) {
        display: none;
      }
    }

    .inactive-flag {
      background: none;
      box-shadow: none;
      padding: 0;
      position: static;
    }

    // no bar under it: no floor either
    &.empty {
      margin-bottom: 10px;
    }
  }

  .timeline {
    flex: 1;

    .timeline-content-wrapper .timeline-content {
      .entity-line.root-element,
      .entity-line.child-line:not(.multiline) {
        height: calc(40px + var(--name-floor));
      }

      .timebar-wrapper {
        top: calc(4px + var(--name-floor));

        &.thinner {
          top: calc(14px + var(--name-floor));
        }
      }

      // (the bar of an entity above its assignees follows the padding of
      // its row, the bars of an assignee their own row)
      .entity-line.child-line:not(.multiline)
        > :deep(.timebar:not(.timebar-subchildren)) {
        top: calc(13px + var(--name-floor));
      }

      :deep(.subchild) {
        margin-top: var(--name-floor);
      }

      :deep(.subchild + .subchild) {
        margin-top: calc(10px + var(--name-floor));
      }
    }
  }
}
</style>
