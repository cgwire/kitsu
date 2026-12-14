// @vitest-environment node
import { getRowTop, getRowsWindow } from '@/lib/listwindow'

// Rows of 10px under headers of 20px, but the rows of the `tall` set.
const row = id => ({ id })
const rows = (prefix, count) =>
  Array.from({ length: count }, (_, i) => row(`${prefix}${i}`))

const layout = (tall = []) => ({
  headerHeight: 20,
  getRowHeight: entity => (tall.includes(entity.id) ? 30 : 10)
})

const shown = section => section.rows.map(({ entity }) => entity.id)

describe('rows window', () => {
  test('shows every row of a list shorter than the view', () => {
    const groups = [rows('a', 2), rows('b', 1)]

    const rowsWindow = getRowsWindow(groups, {
      top: -100,
      bottom: 500,
      ...layout()
    })

    expect(rowsWindow.before).toBe(0)
    expect(rowsWindow.after).toBe(0)
    expect(rowsWindow.sections).toEqual([
      {
        group: groups[0],
        k: 0,
        rows: [
          { entity: groups[0][0], i: 0 },
          { entity: groups[0][1], i: 1 }
        ],
        before: 0,
        after: 0
      },
      {
        group: groups[1],
        k: 1,
        rows: [{ entity: groups[1][0], i: 0 }],
        before: 0,
        after: 0
      }
    ])
  })

  // Header from 0 to 20, then a row every 10px.
  test('leaves the rows out of the view to the spacers of their group', () => {
    const groups = [rows('a', 20)]

    const [section] = getRowsWindow(groups, {
      top: 75,
      bottom: 105,
      ...layout()
    }).sections

    expect(shown(section)).toEqual(['a5', 'a6', 'a7', 'a8'])
    expect(section.rows[0].i).toBe(5)
    expect(section.before).toBe(50)
    expect(section.after).toBe(110)
  })

  // The stripes come from the place of a row among its siblings, the header
  // and the spacer included: an even number of rows left out shifts them.
  test('leaves an odd number of rows out before the view', () => {
    const groups = [rows('a', 20)]

    const [section] = getRowsWindow(groups, {
      top: 85,
      bottom: 105,
      ...layout()
    }).sections

    expect(shown(section)).toEqual(['a5', 'a6', 'a7', 'a8'])
    expect(section.before).toBe(50)
  })

  // Groups of 220px: the view starts in the second one.
  test('counts the groups out of the view in the outer spacers', () => {
    const groups = [rows('a', 20), rows('b', 20), rows('c', 20), rows('d', 20)]

    const rowsWindow = getRowsWindow(groups, {
      top: 400,
      bottom: 470,
      ...layout()
    })

    expect(rowsWindow.before).toBe(220)
    expect(rowsWindow.after).toBe(220)
    expect(rowsWindow.sections.map(({ k }) => k)).toEqual([1, 2])
    // b16 is the first one in the view, b15 keeps the stripes.
    expect(shown(rowsWindow.sections[0])).toEqual([
      'b15',
      'b16',
      'b17',
      'b18',
      'b19'
    ])
    expect(rowsWindow.sections[0].before).toBe(150)
    expect(rowsWindow.sections[0].after).toBe(0)
    // The header of the third group and its first row.
    expect(shown(rowsWindow.sections[1])).toEqual(['c0'])
    expect(rowsWindow.sections[1].before).toBe(0)
    expect(rowsWindow.sections[1].after).toBe(190)
  })

  // Its header stays over the rows of its group, whatever the scroll.
  test('keeps a group in the view for its header alone', () => {
    const groups = [rows('a', 2), rows('b', 5)]

    const rowsWindow = getRowsWindow(groups, {
      top: -10,
      bottom: 50,
      ...layout()
    })

    expect(rowsWindow.sections).toHaveLength(2)
    expect(rowsWindow.sections[1]).toMatchObject({
      rows: [],
      before: 0,
      after: 50
    })
  })

  test('skips the groups without any row', () => {
    const groups = [[], rows('a', 1), []]

    const rowsWindow = getRowsWindow(groups, {
      top: 0,
      bottom: 100,
      ...layout()
    })

    expect(rowsWindow.sections.map(({ k }) => k)).toEqual([1])
  })

  test('gives each row its own height', () => {
    const groups = [rows('a', 20)]

    const [section] = getRowsWindow(groups, {
      top: 115,
      bottom: 125,
      ...layout(['a1', 'a3'])
    }).sections

    // a0 20..30, a1 30..60, a2 60..70, a3 70..100, a4 100..110, a5 110..120.
    expect(shown(section)).toEqual(['a5', 'a6'])
    expect(section.before).toBe(90)
    expect(section.after).toBe(130)
  })

  // A collapsed group shows its header alone.
  test('leaves the rows of a collapsed group out, spacers included', () => {
    const groups = [rows('a', 5), rows('b', 5), rows('c', 5)]

    const rowsWindow = getRowsWindow(groups, {
      top: 30,
      bottom: 60,
      ...layout(),
      isCollapsed: group => group !== groups[2]
    })

    // The first header ends at 20, over the view.
    expect(rowsWindow.before).toBe(20)
    expect(rowsWindow.sections.map(({ k }) => k)).toEqual([1, 2])
    expect(rowsWindow.sections[0]).toMatchObject({
      rows: [],
      before: 0,
      after: 0
    })
    // The third group starts at 40, its rows at 60.
    expect(rowsWindow.sections[1]).toMatchObject({ rows: [], after: 50 })
  })
})

describe('row top', () => {
  const groups = [rows('a', 3), [], rows('b', 3)]

  test('counts the header alone for a collapsed group', () => {
    const isCollapsed = group => group === groups[0]

    expect(getRowTop(groups, 3, { ...layout(), isCollapsed })).toBe(40)
  })

  test('adds up the headers and the rows before a row', () => {
    expect(getRowTop(groups, 0, layout())).toBe(20)
    expect(getRowTop(groups, 2, layout(['a1']))).toBe(60)
    // The second header comes before the fourth row.
    expect(getRowTop(groups, 3, layout())).toBe(70)
  })

  test('has no place for a row out of the list', () => {
    expect(getRowTop(groups, 6, layout())).toBeNull()
  })
})
