<template>
  <base-modal
    :active="active"
    :title="$t('main.csv.preview_title')"
    @cancel="$emit('cancel')"
  >
    <p>
      {{ $t('main.csv.preview_required') }}
    </p>
    <div class="preview-info">
      <div v-if="!disableUpdate">
        <span class="group-label">{{ $t('main.csv.options.title') }}</span>
        <checkbox
          :toggle="true"
          :label="$t('main.csv.options.update')"
          v-model="updateData"
        />
      </div>
      <div class="legend-items">
        <span class="legend-item" :key="item.label" v-for="item in legendItems">
          <span class="legend-term" :class="item.state"></span>
          {{ item.label }}
        </span>
      </div>
    </div>

    <div class="render-container">
      <table class="render">
        <colgroup>
          <col
            :key="`col-missing-${item}`"
            class="missing"
            v-for="item in columnsRequired"
          />
          <col
            :key="`col-${index}`"
            :class="stateColumn(cell)"
            v-for="(cell, index) in parsedCsv[0]"
          />
          <col
            :key="`col-missing-${item}`"
            class="missing-optional"
            v-for="item in columnsOptional"
          />
        </colgroup>
        <thead>
          <tr class="render-headers">
            <th
              class="required-header"
              :key="`header-${cell}`"
              v-for="cell in columnsRequired"
            >
              {{ cell }}
            </th>
            <th :key="`header-${index}`" v-for="(cell, index) in parsedCsv[0]">
              <div class="render-select">
                <combobox
                  :options="columnOptions"
                  :error="isDuplicated(index)"
                  v-model="columnSelect[index]"
                  @update:model-value="checkForDuplicate"
                />
              </div>
              {{ getHeaderText(cell, index) }}
            </th>
            <th
              class="optional-header"
              :key="`header-${cell}`"
              v-for="cell in columnsOptional"
            >
              {{ cell }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            :class="{
              'error-row': lineNumber === errorLine,
              incomplete: incompleteLineSet.has(lineNumber),
              overwrite: updateData && existingData(lineNumber),
              disabled: !updateData && existingData(lineNumber)
            }"
            :key="`line-${lineNumber}`"
            v-for="{ line, lineNumber } in displayedLines"
          >
            <td v-for="cell in columnsRequired" :key="`cell-${cell}`">
              {{ '-' }}
            </td>
            <td v-for="(cell, index) in line" :key="`cell-${index}`">
              {{ cell || '-' }}
            </td>
            <td v-for="cell in columnsOptional" :key="`cell-${cell}`">
              {{ '-' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="new-entities" v-if="updateData && newEntityNames.length > 0">
      <p class="new-entities-text">
        {{
          $t('main.csv.new_entities_to_create', {
            count: newEntityNames.length
          })
        }}
      </p>
      <p class="new-entities-names">
        {{ newEntityNames.join(', ') }}
      </p>
      <checkbox
        :label="
          $t('main.csv.new_entities_confirmation', {
            count: newEntityNames.length
          })
        "
        v-model="newEntitiesConfirmed"
      />
    </div>

    <div
      class="import-error"
      v-if="blockMissingColumns && columnsRequired.length > 0"
    >
      <p class="import-error-title">
        {{
          $t('main.csv.missing_columns', {
            columns: columnsRequired.join(', '),
            count: columnsRequired.length
          })
        }}
      </p>
    </div>

    <div class="import-error" v-if="incompleteLines.length > 0">
      <p class="import-error-title">
        {{
          $t('main.csv.missing_values', {
            columns: requiredValues.join(', '),
            count: incompleteLines.length,
            lines: incompleteLines.join(', ')
          })
        }}
      </p>
    </div>

    <div class="import-error is-timeout" v-if="isError && isTimeout">
      <p class="import-error-title">{{ $t('main.csv.error_timeout') }}</p>
      <p>{{ $t('main.csv.error_timeout_hint') }}</p>
    </div>
    <div class="import-error" v-else-if="isError">
      <p class="import-error-title">{{ $t('main.csv.error_upload') }}</p>
      <p v-if="serverError">
        <span class="line-badge" v-if="errorLine">
          {{ $t('main.csv.error_line', { line: errorLine }) }}
        </span>
        {{ serverError.message }}
      </p>
      <p class="imported-rows" v-if="serverError?.imported_rows > 0">
        {{
          $t('main.csv.error_imported_rows', {
            count: serverError.imported_rows
          })
        }}
      </p>
    </div>

    <div class="import-success" v-if="importedRows !== null">
      {{ $t('main.csv.import_success', { count: importedRows }) }}
    </div>

    <div class="render-footer">
      <button-simple
        :text="$t('main.csv.preview_reupload')"
        @click="$emit('reupload')"
      />
      <modal-footer
        :confirm-label="$t('main.csv.import_data')"
        :is-loading="isLoading"
        :is-disabled="isConfirmDisabled"
        @confirm="$emit('confirm', parsedCsv, updateData)"
        @cancel="$emit('cancel')"
      />
    </div>
  </base-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import csv from '@/lib/csv'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import Combobox from '@/components/widgets/Combobox.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: false },
  // Most pages let Zou answer a file missing a data matcher column.
  blockMissingColumns: { type: Boolean, default: false },
  columns: { type: Array, default: () => [] },
  dataMatchers: { type: Array, default: () => [] },
  database: { type: Object, default: () => ({}) },
  disableUpdate: { type: Boolean, default: false },
  // The entity type of the imported rows ('Edit', 'Sequence', ...): their
  // metadata columns are known. Without it, the route tells.
  entityType: { type: String, default: null },
  // The headers of the file: a column left unmatched shows its own header
  // under its menu. Without them, it shows the header the page sent.
  fileHeaders: { type: Array, default: () => [] },
  importError: { type: Error, default: null },
  // The row count of a confirmed import, which then shows instead of a
  // second import of the same rows.
  importedRows: { type: Number, default: null },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  parsedCsv: { type: Array, default: () => [] },
  // Columns that must hold a value on every line: Zou rejects a line
  // missing one of them.
  requiredValues: { type: Array, default: () => [] }
})

defineEmits(['cancel', 'confirm', 'reupload'])

const duplicates = ref([])
const newEntitiesConfirmed = ref(false)
const updateData = ref(false)
// The header row as the page sent it: the menus write into parsedCsv[0].
const receivedHeaders = ref([])

const assetMetadataDescriptors = computed(
  () => store.getters.assetMetadataDescriptors
)
const shotMetadataDescriptors = computed(
  () => store.getters.shotMetadataDescriptors
)
const editMetadataDescriptors = computed(
  () => store.getters.editMetadataDescriptors
)
const taskMetadataDescriptors = computed(
  () => store.getters.taskMetadataDescriptors
)

const columnsRequired = computed(() => {
  if (props.parsedCsv.length === 0) return []
  return props.columns.filter(
    item =>
      !props.parsedCsv[0].includes(item) && props.dataMatchers.includes(item)
  )
})

const columnsOptional = computed(() => {
  if (props.parsedCsv.length === 0) return []
  return props.columns.filter(
    item =>
      !props.parsedCsv[0].includes(item) && !props.dataMatchers.includes(item)
  )
})

const metadataDescriptors = computed(() => {
  // The route of the sequences of a TV show holds "episodes" too.
  if (props.entityType) {
    const type = props.entityType.toLowerCase()
    return store.getters[`${type}MetadataDescriptors`] || []
  }
  const path = route.path
  // The task type route also contains the entity type segment
  // (/productions/:id/:type/task-types/:id), so check task-types first.
  if (path.indexOf('task-types') > 0) {
    return taskMetadataDescriptors.value.filter(
      descriptor => descriptor.task_type_id === route.params.task_type_id
    )
  }
  if (path.indexOf('assets') > 0) return assetMetadataDescriptors.value
  if (path.indexOf('shots') > 0) return shotMetadataDescriptors.value
  if (path.indexOf('edits') > 0) return editMetadataDescriptors.value
  return []
})

const columnsAllowed = computed(() => {
  const list = [...props.columns]
  metadataDescriptors.value.forEach(item => {
    if (!list.includes(item.name)) list.push(item.name)
  })
  return list
})

const columnOptions = computed(() => {
  const options = [
    { label: t('main.csv.choose'), value: t('main.csv.unknown') }
  ]
  columnsAllowed.value.forEach(item => {
    options.push({ label: item, value: item })
  })
  return options
})

const legendItems = computed(() => {
  const items = [
    { state: '', label: t('main.csv.legend_ok') },
    { state: 'ignored', label: t('main.csv.legend_ignored') },
    { state: 'missing', label: t('main.csv.legend_missing') },
    { state: 'missing-optional', label: t('main.csv.legend_missing_optional') },
    { state: '', label: t('main.csv.legend_line_ok') },
    { state: 'disabled', label: t('main.csv.legend_disabled') }
  ]
  if (!props.disableUpdate) {
    items.push({ state: 'overwrite', label: t('main.csv.legend_overwrite') })
  }
  if (props.requiredValues.length > 0) {
    items.push({ state: 'incomplete', label: t('main.csv.legend_incomplete') })
  }
  return items
})

// columnSelect intentionally returns parsedCsv[0] directly so that
// `v-model="columnSelect[index]"` mutates the underlying array — the
// template expects to write back into the parsed CSV header row.
const columnSelect = computed(() => props.parsedCsv[0])

const indexMatchers = computed(() =>
  props.dataMatchers.map(item => props.parsedCsv[0].indexOf(item))
)

// Physical lines a line of the file takes once uploaded: a quoted cell can
// hold line breaks, and Zou reads \r\n, \r, and \n as such.
const countUploadedLines = line =>
  line.reduce(
    (count, cell) => count + (String(cell).match(/\r\n|\r|\n/g)?.length ?? 0),
    1
  )

// The lines Kitsu uploads, empty ones left out (see turnEntriesToCsvString).
// The user reads the line numbers of their own file (header on line 1),
// Zou errors give the last physical line of the upload a line ends on.
const displayedLines = computed(() => {
  if (props.parsedCsv.length === 0) return []
  let uploadedLineNumber = countUploadedLines(props.parsedCsv[0])
  return props.parsedCsv
    .slice(1)
    .map((line, index) => ({ line, lineNumber: index + 2 }))
    .filter(({ line }) => line.length > 1 || line[0])
    .map(entry => {
      uploadedLineNumber += countUploadedLines(entry.line)
      return { ...entry, uploadedLineNumber }
    })
})

const requiredIndexes = computed(() => {
  if (props.parsedCsv.length === 0) return []
  return props.requiredValues
    .map(column => props.parsedCsv[0].indexOf(column))
    .filter(index => index >= 0)
})

// A blank line carries nothing to import: Zou skips it.
const incompleteLines = computed(() =>
  displayedLines.value
    .filter(
      ({ line }) =>
        line.some(cell => cell) &&
        requiredIndexes.value.some(index => !line[index])
    )
    .map(({ lineNumber }) => lineNumber)
)

const incompleteLineSet = computed(() => new Set(incompleteLines.value))

const newEntityNames = computed(() => {
  if (props.parsedCsv.length === 0) return []
  return csv.getNewEntityNames(
    props.parsedCsv,
    indexMatchers.value,
    props.database
  )
})

const isTimeout = computed(() => Boolean(props.importError?.isTimeout))

const isConfirmDisabled = computed(
  () =>
    incompleteLines.value.length > 0 ||
    props.importedRows !== null ||
    (props.blockMissingColumns && columnsRequired.value.length > 0) ||
    // Importing again right away would race the import still running.
    (props.isError && isTimeout.value) ||
    (updateData.value &&
      newEntityNames.value.length > 0 &&
      !newEntitiesConfirmed.value)
)

// Most pages keep the last error until the next upload, a new preview
// included: it only counts while it shows.
const serverError = computed(() =>
  props.isError && props.importError?.status === 400
    ? (props.importError.response?.body ?? null)
    : null
)

const errorLine = computed(() => {
  const uploadedLineNumber = serverError.value?.line_number
  if (!uploadedLineNumber) return null
  const entry = displayedLines.value.find(
    entry => entry.uploadedLineNumber === uploadedLineNumber
  )
  return entry?.lineNumber ?? uploadedLineNumber
})

// Under its menu, a column picked by hand or set to Choose keeps the header
// it has in the file.
const getHeaderText = (cell, index) => {
  const receivedHeader = receivedHeaders.value[index]
  const isPicked = cell === t('main.csv.unknown') || cell !== receivedHeader
  return (isPicked ? props.fileHeaders[index] || receivedHeader : cell) || '-'
}

const stateColumn = data =>
  columnsAllowed.value.includes(data) ? undefined : 'ignored'

const checkForDuplicate = () => {
  const ignoredItem = t('main.csv.unknown')
  duplicates.value = columnSelect.value
    .filter((item, index) => columnSelect.value.indexOf(item) !== index)
    .filter(item => item !== ignoredItem)
}

const isDuplicated = index =>
  duplicates.value.includes(columnSelect.value[index])

const existingData = lineNumber => {
  const line = props.parsedCsv[lineNumber - 1]
  let itemName = ''
  indexMatchers.value.forEach(col => {
    itemName += line[col]
  })
  return props.database[itemName]
}

watch(
  () => props.active,
  () => {
    newEntitiesConfirmed.value = false
  }
)

watch(
  () => props.parsedCsv,
  parsedCsv => {
    receivedHeaders.value = [...(parsedCsv[0] ?? [])]
  },
  { immediate: true }
)
</script>

<style lang="scss" scoped>
:deep(.modal-content) {
  max-width: calc(100vw - 4rem);
  min-width: min(800px, calc(100vw - 4rem));
  width: auto;
}

@media screen and (max-width: 768px) {
  // the margins of the other modals on a phone
  :deep(.modal-content) {
    max-width: calc(100vw - 1em);
    min-width: calc(100vw - 1em);
  }
}

:deep(.modal-content .box h2.title) {
  margin-bottom: var(--space-3);
}

.preview-info {
  background: $white-grey-light;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: var(--space-4) 0;
  padding: var(--space-3) var(--space-5);
}

.group-label {
  color: var(--text-alt);
  display: block;
  font-size: var(--font-size-sm);
  margin-bottom: var(--space-2);
}

.legend-items {
  column-gap: var(--space-5);
  display: flex;
  flex-wrap: wrap;
  row-gap: var(--space-2);
}

.legend-item {
  align-items: center;
  color: var(--text);
  display: flex;
  font-size: var(--font-size-sm);
  gap: var(--space-2);
}

.legend-term {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  display: inline-block;
  flex-shrink: 0;
  height: 1.2em;
  width: 1.2em;
}

.render-container {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  max-height: 50vh;
  overflow: auto;

  .render-headers .field {
    margin: 0;
  }

  .render {
    width: 100%;

    th,
    td {
      border: 1px solid var(--border);
      color: var(--text);
      padding: var(--space-3);
    }

    tr:hover {
      background: none;
    }

    tr:not(.render-headers):hover {
      background-color: var(--background-hover);
    }
  }
}

.render-select {
  border-bottom: 1px solid var(--border);
  margin-bottom: var(--space-3);
  padding-bottom: var(--space-3);
}

.new-entities {
  border: 1px solid $orange-carrot;
  border-radius: var(--radius-md);
  margin-top: var(--space-4);
  padding: var(--space-4);

  .new-entities-text {
    color: var(--text);
    font-weight: 600;
    margin-bottom: var(--space-2);
  }

  .new-entities-names {
    color: var(--text);
    margin-bottom: var(--space-4);
    max-height: 100px;
    overflow: auto;
  }
}

.import-error {
  background: rgba($red, 0.08);
  border: 1px solid $red;
  border-radius: var(--radius-md);
  color: var(--text);
  margin-top: var(--space-4);
  padding: var(--space-4);

  .import-error-title {
    font-weight: 600;
    margin-bottom: var(--space-2);
  }

  &.is-timeout {
    background: rgba($orange-carrot, 0.08);
    border-color: $orange-carrot;
  }

  .imported-rows {
    color: var(--text-alt);
    font-size: var(--font-size-sm);
    margin-top: var(--space-2);
  }
}

.import-success {
  background: rgba($green, 0.08);
  border: 1px solid $green;
  border-radius: var(--radius-md);
  color: var(--text);
  font-weight: 600;
  margin-top: var(--space-4);
  padding: var(--space-4);
}

.line-badge {
  background: $red;
  border-radius: var(--radius-sm);
  color: white;
  font-size: var(--font-size-xs);
  font-weight: 600;
  margin-right: var(--space-2);
  padding: 0.1em var(--space-2);
}

.error-row td {
  background-color: rgba($red, 0.15);
}

.incomplete {
  background-color: rgba($red, 0.15);
}

.render-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--space-4);

  // The row provides the spacing, neutralize ModalFooter's own top margin
  .modal-footer {
    margin-top: 0;
  }
}

.ignored {
  background-color: rgba($light-grey-light, 0.6);
}

.missing {
  background-color: rgba($red, 0.6);
}

.missing-optional {
  background-color: rgba($red, 0.2);
}

th.optional-header,
th.required-header {
  min-width: 150px;
  vertical-align: bottom;
}

.disabled {
  opacity: 0.4;
  background: repeating-linear-gradient(
    -45deg,
    rgba($light-grey-light, 0.7),
    rgba($light-grey-light, 0.7) 2px,
    transparent 2px,
    transparent 10px
  );
}

.overwrite {
  background-color: rgba($blue, 0.2);

  &:hover td {
    background-color: rgba($blue, 0.3);
  }
}

.dark {
  .preview-info {
    background: var(--background-alt);
  }

  // Lighter than the box, so the light text stands out less, as the dark
  // text does in the light theme.
  .ignored {
    background-color: rgba($dark-grey-lightest, 0.6);
  }

  .disabled {
    background: repeating-linear-gradient(
      -45deg,
      rgba($dark-grey, 0.6),
      rgba($dark-grey, 0.6) 2px,
      transparent 2px,
      transparent 10px
    );
  }
}
</style>
