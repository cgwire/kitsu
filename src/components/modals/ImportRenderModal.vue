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

    <div class="new-columns" v-if="unknownColumns.length > 0">
      <div class="new-columns-header">
        <p class="new-columns-title">
          {{ $t('main.csv.new_columns', { count: unknownColumns.length }) }}
        </p>
        <input
          class="input new-columns-filter"
          type="search"
          :aria-label="$t('main.csv.new_columns_filter')"
          :placeholder="$t('main.csv.new_columns_filter')"
          v-model="columnFilter"
        />
      </div>
      <p class="new-columns-help">{{ $t('main.csv.new_columns_help') }}</p>
      <div class="new-columns-list">
        <table>
          <tbody>
            <tr
              class="new-column"
              :class="{ 'is-refused': column.refusal }"
              :key="`new-column-${column.index}`"
              v-for="column in displayedUnknownColumns"
            >
              <td class="new-column-name">
                <checkbox
                  :disabled="Boolean(column.refusal)"
                  :label="column.name"
                  :model-value="checkedIndexes.includes(column.index)"
                  @update:model-value="
                    isChecked => checkColumn(column.index, isChecked)
                  "
                />
              </td>
              <td class="new-column-type">
                <combobox
                  :aria-label="
                    $t('main.csv.column_type', { name: column.name })
                  "
                  :model-value="getColumnType(column)"
                  :options="typeOptions"
                  :with-margin="false"
                  thin
                  @update:model-value="type => setColumnType(column, type)"
                  v-if="!column.refusal"
                />
              </td>
              <td class="new-column-detail">
                {{
                  column.refusal || column.sample || $t('main.csv.empty_column')
                }}
              </td>
            </tr>
          </tbody>
        </table>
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
            :class="stateColumn(cell, index)"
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

    <div class="import-error is-warning" v-if="duplicateEntries.length > 0">
      <p class="import-error-title">
        {{
          $t('main.csv.duplicate_entries', { count: duplicateEntries.length })
        }}
      </p>
      <ul class="duplicate-entries">
        <li :key="lines[0]" v-for="{ lines, name } in duplicateEntries">
          {{
            $t('main.csv.duplicate_entry_lines', {
              lines: lines.join(', '),
              name
            })
          }}
        </li>
      </ul>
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

    <div class="import-error" v-if="columnError">
      <p class="import-error-title">
        {{ $t('main.csv.create_column_error', { name: columnError.name }) }}
      </p>
      <p v-if="columnErrorReason">{{ columnErrorReason }}</p>
    </div>

    <div class="import-error is-warning" v-if="isError && isTimeout">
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
        :disabled="isLoading"
        :text="
          isPasted
            ? $t('main.csv.preview_edit_paste')
            : $t('main.csv.preview_reupload')
        "
        @click="$emit('reupload')"
      />
      <modal-footer
        :confirm-label="$t('main.csv.import_data')"
        :is-loading="isLoading"
        :is-disabled="isConfirmDisabled"
        @confirm="$emit('confirm', parsedCsv, updateData, newColumns)"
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
import {
  DESCRIPTOR_TYPES,
  getDescriptorFieldName,
  guessDescriptorType,
  isBuiltInDescriptorName,
  isBuiltInDescriptorNameError,
  isPlainDescriptorName,
  isTakenDescriptorName,
  isTakenDescriptorNameError
} from '@/lib/descriptors'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import Combobox from '@/components/widgets/Combobox.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

// Zou stores a column name in 120 characters, and fails on a longer one.
const MAX_COLUMN_NAME_LENGTH = 120
// A checklist holds the state of its items, which no CSV cell gives.
const CREATED_TYPES = DESCRIPTOR_TYPES.filter(
  ({ value }) => value !== 'checklist'
)

const props = defineProps({
  active: { type: Boolean, default: false },
  // Most pages let Zou answer a file missing a required column.
  blockMissingColumns: { type: Boolean, default: false },
  // The columns of the file the production lacks can become metadata
  // columns of the entity type, which the page creates before the upload.
  canCreateColumns: { type: Boolean, default: false },
  // The column the page could not create, { name, error }: it uploaded
  // nothing.
  columnError: { type: Object, default: null },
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
  // The data come from a paste, edited on the way back, not from a file.
  isPasted: { type: Boolean, default: false },
  // The columns that tell two entries apart too, when the file has them.
  optionalMatchers: { type: Array, default: () => [] },
  parsedCsv: { type: Array, default: () => [] },
  // The columns Zou refuses a file without, besides the data matchers.
  requiredColumns: { type: Array, default: () => [] },
  // Columns that must hold a value on every line: Zou rejects a line
  // missing one of them.
  requiredValues: { type: Array, default: () => [] },
  // Columns of the file that hold no metadata, never offered to create.
  reservedColumns: { type: Array, default: () => [] }
})

defineEmits(['cancel', 'confirm', 'reupload'])

const duplicates = ref([])
const newEntitiesConfirmed = ref(false)
const updateData = ref(false)
// The header row as the page sent it: the menus write into parsedCsv[0].
const receivedHeaders = ref([])
// The columns to create, by their index in the file, and the types picked
// for them.
const checkedIndexes = ref([])
const pickedTypes = ref({})
const columnFilter = ref('')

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

const isRequired = column =>
  [...props.dataMatchers, ...props.requiredColumns].includes(column)

const columnsRequired = computed(() => {
  if (props.parsedCsv.length === 0) return []
  return props.columns.filter(
    item => !props.parsedCsv[0].includes(item) && isRequired(item)
  )
})

const columnsOptional = computed(() => {
  if (props.parsedCsv.length === 0) return []
  return props.columns.filter(
    item => !props.parsedCsv[0].includes(item) && !isRequired(item)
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

// Zou refuses a name whose field name is the key of a built-in field or
// another column's, an earlier column of the file included.
const getColumnRefusal = (name, earlierColumns) => {
  if (name.length > MAX_COLUMN_NAME_LENGTH) {
    return t('main.csv.long_column_name')
  }
  if (isBuiltInDescriptorName(props.entityType, name)) {
    return t('productions.metadata.built_in_name')
  }
  if (isTakenDescriptorName(metadataDescriptors.value, name)) {
    return t('productions.metadata.taken_name')
  }
  const earlierDescriptors = earlierColumns.map(column => ({
    name: column.name,
    field_name: isPlainDescriptorName(column.name)
      ? getDescriptorFieldName(column.name)
      : null
  }))
  if (isTakenDescriptorName(earlierDescriptors, name)) {
    return t('main.csv.duplicate_column')
  }
  return ''
}

// The columns of the file the production lacks, while their menu keeps
// their header, in the order of the file. The upload drops the Episode
// column of a film.
const unknownColumns = computed(() => {
  if (!props.canCreateColumns) return []
  const lines = props.parsedCsv.slice(1)
  return receivedHeaders.value.reduce((columns, name, index) => {
    if (
      name &&
      name !== 'Episode' &&
      name !== t('main.csv.unknown') &&
      columnSelect.value[index] === name &&
      !columnsAllowed.value.includes(name) &&
      !props.reservedColumns.includes(name)
    ) {
      const values = lines.map(line => line[index] ?? '')
      columns.push({
        index,
        name,
        guessedType: guessDescriptorType(values),
        refusal: getColumnRefusal(name, columns),
        sample: values.find(value => value) ?? '',
        values
      })
    }
    return columns
  }, [])
})

const displayedUnknownColumns = computed(() => {
  const filter = columnFilter.value.trim().toLowerCase()
  return unknownColumns.value.filter(column =>
    column.name.toLowerCase().includes(filter)
  )
})

const typeOptions = computed(() =>
  CREATED_TYPES.map(({ value, labelKey }) => ({ label: t(labelKey), value }))
)

const getColumnType = column =>
  pickedTypes.value[column.index] ?? column.guessedType

const columnsToCreate = computed(() =>
  unknownColumns.value.filter(
    column => !column.refusal && checkedIndexes.value.includes(column.index)
  )
)

// The choices of a list or tags column are the values of the file, the tags
// sorted as the column modal sorts them.
const getColumnChoices = (column, dataType) => {
  if (dataType === 'list') {
    return [...new Set(column.values.filter(value => value))]
  }
  if (dataType === 'taglist') {
    const tags = column.values.flatMap(value =>
      value.split(',').map(tag => tag.trim())
    )
    return [...new Set(tags.filter(tag => tag))].sort()
  }
  return []
}

const newColumns = computed(() =>
  columnsToCreate.value.map(column => {
    const dataType = getColumnType(column)
    return {
      name: column.name,
      data_type: dataType,
      values: getColumnChoices(column, dataType)
    }
  })
)

const columnErrorReason = computed(() => {
  const error = props.columnError?.error
  if (isTakenDescriptorNameError(error)) {
    return t('productions.metadata.taken_name')
  }
  if (isBuiltInDescriptorNameError(error)) {
    return t('productions.metadata.built_in_name')
  }
  return ''
})

const legendItems = computed(() => {
  const items = [
    { state: '', label: t('main.csv.legend_ok') },
    ...(unknownColumns.value.length > 0
      ? [{ state: 'to-create', label: t('main.csv.legend_create') }]
      : []),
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

// The entries the file holds on several lines, with these lines: Zou skips the
// next ones, or they overwrite the first one. A line names an entry once every
// data matcher has a value, except the episode when the page does not require
// it: Zou takes an asset or an edit without one.
const duplicateEntries = computed(() => {
  if (props.parsedCsv.length === 0) return []
  const getIndexes = columns =>
    columns.map(column => props.parsedCsv[0].indexOf(column))
  const matcherIndexes = getIndexes([
    ...props.optionalMatchers,
    ...props.dataMatchers
  ])
  const requiredMatcherIndexes = getIndexes(
    props.dataMatchers.filter(
      column => column !== 'Episode' || props.requiredValues.includes(column)
    )
  )
  const entries = new Map()
  displayedLines.value
    .filter(({ line }) => requiredMatcherIndexes.every(index => line[index]))
    .forEach(({ line, lineNumber }) => {
      const values = matcherIndexes.map(index => line[index] || '')
      // Joined as they are, 1 and 11 would read like 11 and 1.
      const key = JSON.stringify(values)
      const entry = entries.get(key) ?? {
        lines: [],
        name: values.filter(value => value).join(' / ')
      }
      entry.lines.push(lineNumber)
      entries.set(key, entry)
    })
  return [...entries.values()].filter(({ lines }) => lines.length > 1)
})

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

const stateColumn = (cell, index) => {
  if (columnsToCreate.value.some(column => column.index === index)) {
    return 'to-create'
  }
  return columnsAllowed.value.includes(cell) ? undefined : 'ignored'
}

const checkColumn = (index, isChecked) => {
  checkedIndexes.value = isChecked
    ? [...checkedIndexes.value, index]
    : checkedIndexes.value.filter(checkedIndex => checkedIndex !== index)
}

const setColumnType = (column, type) => {
  pickedTypes.value = { ...pickedTypes.value, [column.index]: type }
}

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
    itemName += line[col] || ''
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
    checkedIndexes.value = []
    pickedTypes.value = {}
    columnFilter.value = ''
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

.new-columns {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  margin-bottom: var(--space-4);
  padding: var(--space-3) var(--space-5);
}

.new-columns-header {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  justify-content: space-between;
}

.new-columns-title {
  color: var(--text);
  font-weight: 600;
}

.new-columns-filter {
  max-width: 16em;
}

.new-columns-help {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  margin: var(--space-1) 0 var(--space-2);
}

.new-columns-list {
  max-height: 30vh;
  overflow: auto;

  table {
    width: 100%;
  }

  td {
    color: var(--text);
    padding: var(--space-1) var(--space-2);
    vertical-align: middle;
  }

  :deep(.field) {
    margin-bottom: 0;
  }
}

.new-column-name {
  overflow-wrap: anywhere;
  width: 30%;
}

.new-column-type {
  width: 10em;
}

// No width of its own: the cut sample takes what the other cells leave.
.new-column-detail {
  color: var(--text-alt);
  max-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  width: 100%;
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

  &.is-warning {
    background: rgba($orange-carrot, 0.08);
    border-color: $orange-carrot;
  }

  .imported-rows {
    color: var(--text-alt);
    font-size: var(--font-size-sm);
    margin-top: var(--space-2);
  }
}

.duplicate-entries {
  list-style: none;
  margin-left: 0;
  max-height: 100px;
  overflow: auto;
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

.to-create {
  background-color: rgba($green, 0.2);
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
