/*
 * The rows a scrolled view shows of a list made of groups, each group under
 * a header: the list renders these rows only, and spacers take the height
 * of the others.
 *
 * Options, shared by both functions:
 * - headerHeight: the height of a group header
 * - getRowHeight: the height of the row of an entity
 *
 * Pixels are counted from the top of the first header.
 */

// The stripes of a row come from its place among its siblings (nth-child),
// the header and the spacer included: the spacer stands for an odd number
// of rows.
const keepStripes = (section, getRowHeight) => {
  const first = section.rows[0]
  if (!first || first.i === 0 || first.i % 2 === 1) return section
  const entity = section.group[first.i - 1]
  return {
    ...section,
    rows: [{ entity, i: first.i - 1 }, ...section.rows],
    before: section.before - getRowHeight(entity)
  }
}

/*
 * Returns a section per group in the view, from `top` to `bottom`: its rows
 * in the view (the entity and its index in the group) and the height of its
 * rows before and after them. `before` and `after` are the heights of the
 * groups out of the view. A group without any row has no header.
 */
// A collapsed group keeps its header and leaves its rows out.
export const getRowsWindow = (
  groups,
  { top, bottom, headerHeight, getRowHeight, isCollapsed = () => false }
) => {
  const rowsWindow = { before: 0, sections: [], after: 0 }
  let y = 0
  groups.forEach((group, k) => {
    if (group.length) {
      const groupTop = y
      const section = { group, k, rows: [], before: 0, after: 0 }
      y += headerHeight
      const rows = isCollapsed(group) ? [] : group
      rows.forEach((entity, i) => {
        const height = getRowHeight(entity)
        if (y + height <= top) section.before += height
        else if (y >= bottom) section.after += height
        else section.rows.push({ entity, i })
        y += height
      })
      if (y <= top) rowsWindow.before += y - groupTop
      else if (groupTop >= bottom) rowsWindow.after += y - groupTop
      else rowsWindow.sections.push(keepStripes(section, getRowHeight))
    }
  })
  return rowsWindow
}

/*
 * The top of a row, from its index among the rows of every group. Null out
 * of the list.
 */
export const getRowTop = (
  groups,
  x,
  { headerHeight, getRowHeight, isCollapsed = () => false }
) => {
  let y = 0
  let index = 0
  let top = null
  groups.forEach(group => {
    if (group.length) y += headerHeight
    const isShown = !isCollapsed(group)
    group.forEach(entity => {
      if (index === x) top = y
      if (isShown) y += getRowHeight(entity)
      index++
    })
  })
  return top
}
