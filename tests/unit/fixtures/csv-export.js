import { flushPromises } from '@vue/test-utils'

import csv from '@/lib/csv'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'

// Clicks the export button of the page: returns the entries the export
// wrote and its file. The file is the real one, only the download is left
// out.
export const exportFile = async wrapper => {
  const spies = [
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:kitsu/export'),
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {}),
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  ]
  const buildCsvFile = vi.spyOn(csv, 'buildCsvFile')
  try {
    await wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'export')
      .vm.$emit('click')
    await flushPromises()
    const [[, entries]] = buildCsvFile.mock.calls
    const [{ value: file }] = buildCsvFile.mock.results
    return { entries, file }
  } finally {
    ;[buildCsvFile, ...spies].forEach(spy => spy.mockRestore())
  }
}
