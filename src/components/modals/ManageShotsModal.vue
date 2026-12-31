<template>
  <div
    :class="{
      modal: true,
      'is-active': active
    }"
  >
    <div class="modal-background" @click="$emit('cancel')"></div>

    <div class="modal-content">
      <div class="box">
        <page-title class="title" :text="$t('shots.new_shots')" />
        <div class="mt1 mb1">{{ $t('shots.creation_explanation') }}</div>
        <div class="shot-columns">
          <div class="shot-column" v-if="isTVShow">
            <h2 class="subtitle">{{ $t('shots.episodes') }}</h2>

            <div class="list">
              <div
                :class="{
                  'entity-line': true,
                  selected: episode.id === selectedEpisodeId
                }"
                :key="episode.id"
                role="button"
                tabindex="0"
                @click="selectEpisode(episode.id)"
                @keydown.enter.prevent="selectEpisode(episode.id)"
                @keydown.space.prevent="selectEpisode(episode.id)"
                v-for="episode in episodes"
              >
                {{ episode.name }}
              </div>
            </div>
            <div class="field">
              <input
                class="input"
                ref="addEpisodeInput"
                :placeholder="$t('episodes.fields.placeholder')"
                type="text"
                @keyup.tab="focusAddSequence"
                @keyup.enter="addEpisode"
                v-model="names.episode"
                v-focus
              />
              <button
                :class="{
                  button: true,
                  'is-success': true,
                  'is-loading': loading.addEpisode
                }"
                :disabled="!isAddEpisodeAllowed"
                @click="addEpisode"
              >
                {{ $t('main.add') }}
              </button>
            </div>
            <p class="error" v-if="errors.addEpisode">
              {{ $t('shots.add_error') }}
            </p>
          </div>

          <div class="shot-column">
            <h2 class="subtitle">{{ $t('shots.sequences') }}</h2>
            <div class="list">
              <div
                :class="{
                  'entity-line': true,
                  selected: sequence.id === selectedSequenceId
                }"
                :key="sequence.id"
                role="button"
                tabindex="0"
                @keyup.tab="focusAddShot"
                @click="selectSequence(sequence.id)"
                @keydown.enter.prevent="selectSequence(sequence.id)"
                @keydown.space.prevent="selectSequence(sequence.id)"
                v-for="sequence in episodeSequences"
              >
                {{ sequence.name }}
              </div>
            </div>
            <div class="field">
              <input
                class="input"
                ref="addSequenceInput"
                :placeholder="$t('sequences.fields.placeholder')"
                type="text"
                @keyup.enter="addSequence"
                v-model="names.sequence"
              />
              <button
                :class="{
                  button: true,
                  'is-success': true,
                  'is-loading': loading.addSequence
                }"
                :disabled="!isAddSequenceAllowed"
                @click="addSequence"
              >
                {{ $t('main.add') }}
              </button>
            </div>
            <p class="error" v-if="errors.addSequence">
              {{ $t('shots.add_error') }}
            </p>
          </div>

          <div class="shot-column">
            <h2 class="subtitle">{{ $t('shots.title') }}</h2>

            <div class="shot-tabs mb1">
              <button
                :class="['tab-button', { active: shotMode === 'single' }]"
                @click="selectShotMode('single')"
              >
                {{ $t('shots.single_tab') }}
              </button>
              <button
                :class="['tab-button', { active: shotMode === 'bulk' }]"
                @click="selectShotMode('bulk')"
              >
                {{ $t('shots.bulk_tab') }}
              </button>
            </div>

            <template v-if="shotMode === 'single'">
              <combobox
                class="shot-step mb1"
                :label="$t('shots.numbering_step')"
                is-inline
                :options="shotStepOptions"
                :with-margin="false"
                v-model="shotStep"
              />
              <div class="list">
                <div
                  class="entity-line"
                  :key="shot.id"
                  v-for="shot in displayedShots"
                >
                  {{ shot.name }}
                </div>
              </div>

              <div class="field">
                <input
                  class="input"
                  :placeholder="$t('shots.fields.placeholder')"
                  ref="addShotInput"
                  type="text"
                  @keydown.enter="onShotEnterDown"
                  @keyup.enter="onShotEnterUp"
                  v-model="names.shot"
                />
              </div>
              <div class="field">
                <button
                  :class="{
                    button: true,
                    'is-success': true,
                    'is-loading': loading.addShot
                  }"
                  :disabled="!isAddShotAllowed || loading.addShot"
                  @click="addShot"
                >
                  {{ $t('main.add') }}
                </button>
              </div>
              <p class="error" v-if="errors.addShot">
                {{ $t('shots.add_error') }}
              </p>
            </template>

            <template v-else>
              <div class="bulk-fields">
                <text-field
                  ref="bulkStartField"
                  input-class=" is-small"
                  :label="$t('shots.fields.start')"
                  :placeholder="$t('shots.fields.placeholder')"
                  :errored="bulkStartError"
                  :error-text="$t('shots.bulk_invalid_start')"
                  v-model="bulk.start"
                  @enter="generateShots"
                />
                <text-field
                  input-class=" is-small"
                  type="number"
                  :label="$t('shots.fields.count')"
                  :min="1"
                  :max="500"
                  :step="1"
                  v-model="bulk.count"
                  @enter="generateShots"
                />
                <text-field
                  input-class=" is-small"
                  type="number"
                  :label="$t('shots.fields.step')"
                  :min="1"
                  :step="1"
                  v-model="bulk.step"
                  @enter="generateShots"
                />
                <p v-if="bulkError" class="error">
                  {{ $t('shots.bulk_error') }}
                </p>
              </div>
              <p class="success bulk-created" role="status">
                {{ bulkCreatedText }}
              </p>
              <div class="list bulk-list">
                <p class="bulk-hint" v-if="isBulkFieldEmpty && !bulkStartError">
                  {{ $t('shots.bulk_preview_empty') }}
                </p>
                <div
                  v-for="name in bulkPreviewNames"
                  :key="name"
                  :class="[
                    'entity-line',
                    { collision: isBulkNameCollision(name) }
                  ]"
                >
                  {{ name }}
                </div>
              </div>
              <div class="field">
                <button
                  :class="{
                    button: true,
                    'is-success': true,
                    'is-loading': loading.bulkGenerate
                  }"
                  :disabled="!isBulkGenerateAllowed"
                  @click="generateShots"
                >
                  {{ $t('shots.bulk_generate') }}
                </button>
              </div>
            </template>
          </div>
        </div>

        <p class="has-text-right modal-footer">
          <button @click="$emit('cancel')" class="button is-link">
            {{ $t('main.close') }}
          </button>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, reactive, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useModal } from '@/composables/modal'
import { logRequestFailure } from '@/lib/errors'
import { isSendingEnter } from '@/lib/keyboard'
import { sortByName } from '@/lib/sorting'
import stringHelpers from '@/lib/string'
import sequenceStore from '@/store/modules/sequences'
import shotStore from '@/store/modules/shots'

import Combobox from '@/components/widgets/Combobox.vue'
import PageTitle from '@/components/widgets/PageTitle.vue'
import TextField from '@/components/widgets/TextField.vue'

const { t } = useI18n()
const router = useRouter()
const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: true }
})

const emit = defineEmits(['cancel'])

useModal(toRef(props, 'active'), emit)

const shotStepOptions = [
  { label: '1', value: '1' },
  { label: '2', value: '2' },
  { label: '10', value: '10' }
]

const addEpisodeInput = ref(null)
const addSequenceInput = ref(null)
const addShotInput = ref(null)
const bulkStartField = ref(null)

const names = reactive({ episode: '', sequence: '', shot: '' })
const loading = reactive({
  addEpisode: false,
  addSequence: false,
  addShot: false,
  bulkGenerate: false
})
const errors = reactive({
  addEpisode: false,
  addSequence: false,
  addShot: false
})
const displayedShots = ref([])
const selectedEpisodeId = ref(null)
const selectedSequenceId = ref(null)
const shotStep = ref('1')
const shotMode = ref('single')
const bulk = reactive({ start: '', count: 10, step: 1 })
const bulkError = ref(false)
const bulkCreatedNames = ref([])
let autoBulkStart = ''
let isShotEnterPressed = false

const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
// Every episode of the production: the list of the Episodes page follows its
// search, and stays on the previous production until its episodes load.
const episodes = computed(() => store.getters.episodes)
const displayedSequences = computed(() => store.getters.displayedSequences)
const isShotsLoading = computed(() => store.getters.isShotsLoading)
const isTVShow = computed(() => store.getters.isTVShow)

// The route moves to an episode before the page loads it: until then, the
// store still holds the sequences of the previous one. Sequences loaded with
// their tasks carry an episode_id and no parent_id.
const episodeSequences = computed(() =>
  isTVShow.value
    ? displayedSequences.value.filter(
        sequence =>
          (sequence.parent_id || sequence.episode_id) ===
          selectedEpisodeId.value
      )
    : displayedSequences.value
)

const shots = computed(() => shotStore.cache.shots)

const isAddEpisodeAllowed = computed(() => {
  if (!names.episode) return false
  return !episodes.value.find(episode => names.episode === episode.name)
})

const isAddSequenceAllowed = computed(() => {
  if (!names.sequence) return false
  // The search of the Sequences page narrows the list: check the cache too,
  // which is not reactive, while the list keeps the check in step with loads.
  const exists =
    episodeSequences.value.some(({ name }) => name === names.sequence) ||
    sequenceStore.cache.sequences.some(
      sequence =>
        sequence.name === names.sequence &&
        (!isTVShow.value || sequence.episode_id === selectedEpisodeId.value)
    )
  return (
    !exists &&
    (selectedEpisodeId.value || !isTVShow.value) &&
    !isShotsLoading.value
  )
})

const bulkStartError = computed(
  () => bulk.start.length > 0 && !/\d+$/.test(bulk.start)
)

// A decimal or out of range number already turns its field red
const isBulkFieldEmpty = computed(
  () => !bulk.start || bulk.count === null || bulk.step === null
)

// Without a numbered shot in the sequence, the example name takes the step as
// its number: SH10 for a step of 10.
const suggestedBulkStart = computed(() => {
  const step = Number.isInteger(bulk.step) && bulk.step > 0 ? bulk.step : 1
  const lastNumberedShot = [...displayedShots.value]
    .reverse()
    .find(shot => /\d+$/.test(shot.name))
  if (lastNumberedShot) {
    return stringHelpers.generateNextName(lastNumberedShot.name, step)
  }
  return t('shots.fields.placeholder').replace(/\d+$/, digits =>
    String(step).padStart(digits.length, '0')
  )
})

const bulkPreviewNames = computed(() => {
  if (
    !bulk.start ||
    bulkStartError.value ||
    !Number.isInteger(bulk.count) ||
    !Number.isInteger(bulk.step) ||
    bulk.count < 1 ||
    bulk.count > 500 ||
    bulk.step < 1
  ) {
    return []
  }
  return stringHelpers.generateBulkShotNames(bulk.start, bulk.count, bulk.step)
})

const isBulkGenerateAllowed = computed(
  () =>
    !bulkStartError.value &&
    bulkPreviewNames.value.length > 0 &&
    !!selectedSequenceId.value &&
    (!isTVShow.value || !!selectedEpisodeId.value) &&
    !bulkPreviewNames.value.some(name => isBulkNameCollision(name)) &&
    !loading.bulkGenerate &&
    !isShotsLoading.value
)

const bulkCreatedText = computed(() => {
  const createdNames = bulkCreatedNames.value
  if (createdNames.length === 0) return ''
  return t('shots.bulk_created', {
    count: createdNames.length,
    first: createdNames[0],
    last: createdNames[createdNames.length - 1]
  })
})

const isAddShotAllowed = computed(() => {
  if (!names.shot) return false
  const exists = displayedShots.value.find(shot => names.shot === shot.name)
  return !exists && selectedSequenceId.value && !isShotsLoading.value
})

const focusAddSequence = () => {
  addSequenceInput.value?.focus()
}

const focusAddShot = () => {
  addShotInput.value?.focus()
}

const selectShotMode = async mode => {
  shotMode.value = mode
  await nextTick()
  if (mode === 'bulk') {
    bulkStartField.value?.focus()
    bulkStartField.value?.select()
  } else {
    focusAddShot()
  }
}

const selectSequence = sequenceId => {
  selectedSequenceId.value = sequenceId
  displayedShots.value = sortByName(
    shots.value.filter(shot => shot.sequence_id === sequenceId)
  )
}

const selectFirstSequence = () => {
  const [firstSequence] = episodeSequences.value
  if (firstSequence) {
    selectSequence(firstSequence.id)
  } else {
    selectedSequenceId.value = null
    displayedShots.value = []
  }
}

const isSelectedSequenceListed = () =>
  episodeSequences.value.some(
    sequence => sequence.id === selectedSequenceId.value
  )

const findPageEpisode = () =>
  episodes.value.find(episode => episode.id === currentEpisode.value?.id)

const selectEpisode = episodeId => {
  selectedEpisodeId.value = episodeId
  if (!isTVShow.value) {
    displayedShots.value = []
  } else {
    router.push({
      name: 'episode-shots',
      params: {
        production_id: currentProduction.value.id,
        episode_id: episodeId
      }
    })
  }
}

const isBulkNameCollision = name =>
  !!displayedShots.value.find(shot => shot.name === name)

const generateShots = async () => {
  if (!isBulkGenerateAllowed.value) return
  loading.bulkGenerate = true
  bulkError.value = false
  bulkCreatedNames.value = []
  const startUsed = bulk.start
  const sequenceId = selectedSequenceId.value
  const shotNames = bulkPreviewNames.value
  const sequence = episodeSequences.value.find(
    s => s.id === selectedSequenceId.value
  )
  const episode = isTVShow.value
    ? episodes.value.find(e => e.id === selectedEpisodeId.value)
    : null
  try {
    await store.dispatch('bulkCreateShots', {
      shotNames,
      sequenceName: sequence?.name,
      episodeName: episode?.name ?? null
    })
    await store.dispatch('loadShots')
    selectSequence(selectedSequenceId.value)
    // A start typed while the shots were being created stays
    if (bulk.start === startUsed) {
      autoBulkStart = suggestedBulkStart.value
      bulk.start = autoBulkStart
    }
    if (selectedSequenceId.value === sequenceId) {
      bulkCreatedNames.value = shotNames
    }
  } catch (err) {
    console.error(err)
    bulkError.value = true
  } finally {
    loading.bulkGenerate = false
  }
}

// Resolves to the entity created, or to nothing when the creation of the
// entity or of its tasks failed
const createEntity = async (key, action, entity) => {
  loading[key] = true
  errors[key] = false
  try {
    return await store.dispatch(action, entity)
  } catch (err) {
    errors[key] = true
    logRequestFailure(err)
  } finally {
    loading[key] = false
  }
}

const addEpisode = async () => {
  if (!isAddEpisodeAllowed.value) return
  const created = await createEntity('addEpisode', 'newEpisode', {
    name: names.episode,
    project_id: currentProduction.value.id
  })
  if (created) {
    // Another production opened meanwhile lacks the episode
    if (episodes.value.some(({ id }) => id === created.id)) {
      selectEpisode(created.id)
    }
    names.episode = stringHelpers.generateNextName(created.name)
  }
}

const addSequence = async () => {
  if (!isAddSequenceAllowed.value) return
  const created = await createEntity('addSequence', 'newSequence', {
    name: names.sequence,
    episode_id: isTVShow.value ? selectedEpisodeId.value : null,
    project_id: currentProduction.value.id
  })
  if (created) {
    // An episode picked meanwhile keeps its own sequence
    if (episodeSequences.value.some(({ id }) => id === created.id)) {
      selectSequence(created.id)
    }
    names.sequence = stringHelpers.generateNextName(created.name)
  }
}

const addShot = async () => {
  if (!isAddShotAllowed.value || loading.addShot) return
  const created = await createEntity('addShot', 'newShot', {
    name: names.shot,
    sequence_id: selectedSequenceId.value,
    project_id: currentProduction.value.id
  })
  if (created) {
    selectSequence(selectedSequenceId.value)
    names.shot = stringHelpers.generateNextName(
      created.name,
      parseInt(shotStep.value)
    )
  }
}

// Only an Enter pressed in the field adds the shot: a button acts on the
// keydown, so the Enter that picks the Single tab comes up in this field.
const onShotEnterDown = event => {
  if (isSendingEnter(event)) isShotEnterPressed = true
}

const onShotEnterUp = () => {
  if (isShotEnterPressed) addShot()
  isShotEnterPressed = false
}

watch(
  () => props.active,
  active => {
    if (!active) return
    shotStep.value = '1'
    bulkCreatedNames.value = []
    Object.assign(errors, {
      addEpisode: false,
      addSequence: false,
      addShot: false
    })
    if (isTVShow.value) {
      const episode = findPageEpisode() ?? episodes.value[0]
      if (episode) {
        if (episode.id === currentEpisode.value?.id) {
          selectedEpisodeId.value = episode.id
        } else {
          selectEpisode(episode.id)
        }
      } else {
        // The page stays mounted from one production to the next
        selectedEpisodeId.value = null
      }
    }
    if (isSelectedSequenceListed()) {
      selectSequence(selectedSequenceId.value)
    } else {
      selectFirstSequence()
    }
    setTimeout(() => {
      if (isTVShow.value) {
        addEpisodeInput.value?.focus()
      } else {
        addSequenceInput.value?.focus()
      }
    }, 100)
  }
)

// The page can reach its episode after the opening: a cold link loads the
// episodes late, and the browser history moves the route.
watch(findPageEpisode, episode => {
  if (episode) {
    selectedEpisodeId.value = episode.id
  }
})

// A switch to another production empties the episodes before it loads its own
watch(episodes, () => {
  if (!episodes.value.some(({ id }) => id === selectedEpisodeId.value)) {
    selectedEpisodeId.value = null
  }
})

// A start the user typed stays: only the one the modal put there follows the
// sequence and the step. Two sequences can share a suggestion, SH01 when empty.
watch(
  [suggestedBulkStart, selectedSequenceId],
  ([suggestion]) => {
    if (!bulk.start || bulk.start === autoBulkStart) {
      autoBulkStart = suggestion
      bulk.start = suggestion
    }
  },
  { immediate: true }
)

watch(selectedSequenceId, () => {
  bulkCreatedNames.value = []
})

// A reload of the sequences keeps the one picked, and the shots listed until
// the shots reload too
watch(episodeSequences, () => {
  if (!isSelectedSequenceListed()) {
    selectFirstSequence()
  }
})

// The shots of an episode arrive after its sequences
watch(isShotsLoading, isLoading => {
  if (!isLoading && selectedSequenceId.value) {
    selectSequence(selectedSequenceId.value)
  }
})

defineExpose({ focusAddSequence, focusAddShot })
</script>

<style lang="scss" scoped>
.dark {
  .shot-column .list {
    border: 1px solid $dark-grey;
  }
}

.shot-columns {
  display: flex;
}

.shot-column {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.shot-column .list {
  border: 1px solid $light-grey;
  border-top-left-radius: var(--radius-md);
  border-top-right-radius: var(--radius-md);
  border-bottom: 0;
  flex: 1;
  margin-top: 4px;
  margin-right: 10px;
  overflow-y: scroll;
}

.shot-column .field {
  display: flex;
  margin-bottom: 0;
  margin-right: 10px;
  flex-direction: column;
}

.shot-column .button {
  margin-left: 0;
  border-radius: 0;
  border-bottom-left-radius: var(--radius-md);
  border-bottom-right-radius: var(--radius-md);
}

.shot-column .input {
  border-radius: 0;
}

.entity-line {
  cursor: pointer;
  padding: var(--space-1);
}

.entity-line:hover {
  background: var(--background-selectable);
}

.entity-line.selected {
  background: var(--background-selected);
  border: 0;
}

.modal-footer {
  padding: var(--space-4) var(--space-4) 0 var(--space-4);
}

:deep(input::placeholder) {
  color: var(--text-placeholder);
}

.subtitle {
  margin-bottom: 0;
}

.shot-step {
  margin-right: var(--space-4);
}

.shot-tabs {
  display: flex;
  margin-top: 4px;
  margin-right: 10px;
}

.tab-button {
  flex: 1;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  cursor: pointer;
  padding: 4px 0;

  &.active {
    background: var(--background-selected);
  }

  &:first-child {
    border-radius: var(--radius-md) 0 0 var(--radius-md);
  }

  &:last-child {
    border-radius: 0 var(--radius-md) var(--radius-md) 0;
    border-left: 0;
  }
}

.bulk-fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bulk-list.list {
  margin-top: var(--space-4);
  max-height: 200px;
}

.bulk-hint {
  color: var(--text-alt);
  font-style: italic;
  padding: var(--space-1);
}

.bulk-created:not(:empty) {
  margin-top: var(--space-2);
}

.entity-line.collision {
  color: $red;
  text-decoration: line-through;
}
</style>
