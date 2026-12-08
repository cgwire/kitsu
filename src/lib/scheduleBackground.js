// The schedule timeline tiles one week of day cells from a Monday, grayed
// on the days off of the studio week.

const OPACITIES = {
  dark: { dayOff: 0.1, line: 0.3 },
  light: { dayOff: 0.3, line: 0.5 }
}

const getDayOffRuns = workingDays =>
  workingDays.reduce((runs, value, index) => {
    if (value <= 0) {
      const lastRun = runs[runs.length - 1]
      if (lastRun && lastRun.start + lastRun.length === index) {
        lastRun.length++
      } else {
        runs.push({ start: index, length: 1 })
      }
    }
    return runs
  }, [])

export const getWeekTile = (cellWidth, workingDays, isDark = false) => {
  const { dayOff, line } = OPACITIES[isDark ? 'dark' : 'light']
  const rect = (x, width, opacity) =>
    ` <rect x="${x}" y="0" width="${width}" height="100%" opacity="${opacity}"/>`
  return [
    `<svg width="${7 * cellWidth}" height="1" fill="#c8c8c8" xmlns="http://www.w3.org/2000/svg">`,
    ...getDayOffRuns(workingDays).map(({ start, length }) =>
      rect(start * cellWidth, length * cellWidth, dayOff)
    ),
    ...workingDays.map((value, index) => rect(index * cellWidth, 1, line)),
    '</svg>',
    ''
  ].join('\n')
}

export const getScheduleBackground = (cellWidth, workingDays, isDark) => {
  const tile = getWeekTile(cellWidth, workingDays, isDark)
  return `url("data:image/svg+xml,${encodeURIComponent(tile)}")`
}
