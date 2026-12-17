// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LIST_TOURS } from '@/composables/tours/list'

const readAll = (folder, extension) =>
  readdirSync(folder, { recursive: true })
    .filter(file => file.endsWith(extension))
    .map(file => readFileSync(join(folder, file), 'utf8'))
    .join('\n')

const findMarkers = source =>
  Array.from(source.matchAll(/data-tour="([a-z-]+)"/g), match => match[1])

// A tour skips a step whose element is missing: without this check, a page
// that loses a marker in a redesign loses the step in silence.
describe('composables/tours markers', () => {
  const markers = new Set(findMarkers(readAll('src/components', '.vue')))

  test('are all on a page', () => {
    const tourMarkers = findMarkers(readAll('src/composables/tours', '.js'))
    expect(tourMarkers.length).toBeGreaterThan(0)
    expect(tourMarkers.filter(marker => !markers.has(marker))).toEqual([])
  })

  test.each(Object.entries(LIST_TOURS))(
    'are on the form, the list and the header of %s',
    (id, { newElement }) => {
      const listMarkers = [`${id}-form`, `${id}-list`]
      if (!newElement) listMarkers.push(`${id}-header`)
      expect(listMarkers.filter(marker => !markers.has(marker))).toEqual([])
    }
  )
})
