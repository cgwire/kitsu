// @vitest-environment node

import { getScheduleBackground, getWeekTile } from '@/lib/scheduleBackground'

// Two of the eight tiles the schedule used as files before the studio set
// its week: the default week draws them byte for byte.
const LIGHT_TILE_40 = `<svg width="280" height="1" fill="#c8c8c8" xmlns="http://www.w3.org/2000/svg">
 <rect x="200" y="0" width="80" height="100%" opacity="0.3"/>
 <rect x="0" y="0" width="1" height="100%" opacity="0.5"/>
 <rect x="40" y="0" width="1" height="100%" opacity="0.5"/>
 <rect x="80" y="0" width="1" height="100%" opacity="0.5"/>
 <rect x="120" y="0" width="1" height="100%" opacity="0.5"/>
 <rect x="160" y="0" width="1" height="100%" opacity="0.5"/>
 <rect x="200" y="0" width="1" height="100%" opacity="0.5"/>
 <rect x="240" y="0" width="1" height="100%" opacity="0.5"/>
</svg>
`
const DARK_TILE_120 = `<svg width="840" height="1" fill="#c8c8c8" xmlns="http://www.w3.org/2000/svg">
 <rect x="600" y="0" width="240" height="100%" opacity="0.1"/>
 <rect x="0" y="0" width="1" height="100%" opacity="0.3"/>
 <rect x="120" y="0" width="1" height="100%" opacity="0.3"/>
 <rect x="240" y="0" width="1" height="100%" opacity="0.3"/>
 <rect x="360" y="0" width="1" height="100%" opacity="0.3"/>
 <rect x="480" y="0" width="1" height="100%" opacity="0.3"/>
 <rect x="600" y="0" width="1" height="100%" opacity="0.3"/>
 <rect x="720" y="0" width="1" height="100%" opacity="0.3"/>
</svg>
`

const mondayToFriday = [1, 1, 1, 1, 1, 0, 0]
const dayOffRects = tile =>
  tile.split('\n').filter(line => / opacity="0\.[13]"/.test(line) && !line.includes('width="1"'))

describe('schedule background', () => {
  it('draws the tiles of the files for a week from Monday to Friday', () => {
    expect(getWeekTile(40, mondayToFriday)).toBe(LIGHT_TILE_40)
    expect(getWeekTile(120, mondayToFriday, true)).toBe(DARK_TILE_120)
  })

  it('grays the days off of the studio week', () => {
    const tile = getWeekTile(40, [1, 1, 1, 1, 0, 0, 1])
    expect(dayOffRects(tile)).toEqual([
      ' <rect x="160" y="0" width="80" height="100%" opacity="0.3"/>'
    ])
  })

  it('draws one rect per run of days off', () => {
    const tile = getWeekTile(20, [1, 1, 0, 1, 1, 1, 0])
    expect(dayOffRects(tile)).toEqual([
      ' <rect x="40" y="0" width="20" height="100%" opacity="0.3"/>',
      ' <rect x="120" y="0" width="20" height="100%" opacity="0.3"/>'
    ])
  })

  it('grays nothing in a week without day off', () => {
    expect(dayOffRects(getWeekTile(20, [1, 1, 1, 1, 1, 1, 1]))).toEqual([])
  })

  it('gives the tile as a CSS image', () => {
    const background = getScheduleBackground(40, mondayToFriday, false)
    const prefix = 'url("data:image/svg+xml,'
    expect(background.startsWith(prefix)).toBe(true)
    expect(background.endsWith('")')).toBe(true)
    expect(decodeURIComponent(background.slice(prefix.length, -2))).toBe(
      LIGHT_TILE_40
    )
  })
})
