import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

import CardsLoadingSkeleton from '@/components/widgets/CardsLoadingSkeleton.vue'
import ChartLoadingSkeleton from '@/components/widgets/ChartLoadingSkeleton.vue'
import KanbanLoadingSkeleton from '@/components/widgets/KanbanLoadingSkeleton.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import ScheduleLoadingSkeleton from '@/components/widgets/ScheduleLoadingSkeleton.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

describe('widgets/CardsLoadingSkeleton', () => {
  test('draws titled groups of cards, of the size of the real ones', () => {
    const wrapper = mount(CardsLoadingSkeleton, {
      props: { groups: 2, cards: 3, cardWidth: 150, previewHeight: 100 }
    })

    const groups = wrapper.findAll('.skeleton-group')
    expect(groups).toHaveLength(2)
    groups.forEach(group => {
      expect(group.find('.skeleton-title').exists()).toBe(true)
      expect(group.findAll('.skeleton-card')).toHaveLength(3)
    })
    const style = wrapper.element.style
    expect(style.getPropertyValue('--card-width')).toBe('150px')
    expect(style.getPropertyValue('--preview-height')).toBe('100px')
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })

  test('draws a grid with no title', () => {
    const wrapper = mount(CardsLoadingSkeleton, {
      props: { withTitle: false, lines: 1 }
    })

    expect(wrapper.find('.skeleton-title').exists()).toBe(false)
    expect(wrapper.find('.skeleton-card').findAll('.line')).toHaveLength(1)
  })

  test('is the cards variant of the table info', () => {
    const wrapper = mount(TableInfo, {
      props: { isLoading: true, variant: 'cards' }
    })

    expect(wrapper.findComponent(CardsLoadingSkeleton).exists()).toBe(true)
  })
})

describe('widgets/LinesLoadingSkeleton', () => {
  test('draws rows of lines behind an avatar or a thumbnail', () => {
    const wrapper = mount(LinesLoadingSkeleton, {
      props: { rows: 4, lines: 3, lead: 'avatar' }
    })

    const rows = wrapper.findAll('.skeleton-row')
    expect(rows).toHaveLength(4)
    rows.forEach(row => {
      expect(row.find('.lead.avatar').exists()).toBe(true)
      expect(row.findAll('.skeleton-lines .skeleton-block')).toHaveLength(3)
    })
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })

  test('draws lines only by default', () => {
    const wrapper = mount(LinesLoadingSkeleton)
    expect(wrapper.find('.lead').exists()).toBe(false)
  })

  test('draws its rows as cards on demand', () => {
    const wrapper = mount(LinesLoadingSkeleton, { props: { isCard: true } })
    expect(wrapper.classes()).toContain('is-card')
  })
})

describe('widgets/ChartLoadingSkeleton', () => {
  test('draws bars of several heights', () => {
    const wrapper = mount(ChartLoadingSkeleton)

    const heights = wrapper
      .findAll('.skeleton-block')
      .map(bar => bar.element.style.height)
    expect(heights.length).toBeGreaterThan(5)
    expect(new Set(heights).size).toBeGreaterThan(3)
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })
})

describe('widgets/ScheduleLoadingSkeleton', () => {
  test('draws one bar per row, set along the timeline', () => {
    const wrapper = mount(ScheduleLoadingSkeleton, { props: { rows: 3 } })

    const rows = wrapper.findAll('.skeleton-row')
    expect(rows).toHaveLength(3)
    const starts = rows.map(
      row => row.find('.skeleton-track .skeleton-block').element.style.marginLeft
    )
    expect(new Set(starts).size).toBe(3)
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })

  test('leaves the names out for the rows of a timeline', () => {
    const wrapper = mount(ScheduleLoadingSkeleton, {
      props: { withName: false }
    })
    expect(wrapper.find('.skeleton-block.name').exists()).toBe(false)
  })
})

// The skeleton components only set sizes: their blocks and their animations
// come from one global sheet, which nothing else would miss if it went away.
describe('styles/skeleton.scss', () => {
  test('defines the blocks and the animations the skeletons rely on', () => {
    const sheet = readFileSync('src/styles/skeleton.scss', 'utf8')
    ;[
      '.skeleton-block {',
      '.skeleton-enter {',
      '.skeleton-fade > .skeleton-enter {',
      '@keyframes skeleton-in {',
      '@keyframes skeleton-pulse {',
      'prefers-reduced-motion'
    ].forEach(rule => expect(sheet).toContain(rule))
  })

  test('is loaded by the app', () => {
    expect(readFileSync('src/App.vue', 'utf8')).toContain(
      'src="@/styles/skeleton.scss"'
    )
  })
})

describe('widgets/KanbanLoadingSkeleton', () => {
  // A card of the board: its picture with the assignee over it, then the
  // production above the entity and its task type.
  test('draws the parts of a board card under a status', () => {
    const wrapper = mount(KanbanLoadingSkeleton)
    const lane = wrapper.find('.skeleton-column')
    const card = lane.find('.skeleton-card')

    expect(
      lane.findAll('.column-title .skeleton-block').map(b => b.classes().at(-1))
    ).toEqual(['status', 'count'])
    expect(card.find('.preview .skeleton-block.avatar').exists()).toBe(true)
    expect(
      card.findAll('.infos .skeleton-block').map(b => b.classes().at(-1))
    ).toEqual(['production', 'entity', 'task-type'])
  })

  test('fills its lanes unevenly, as a board does', () => {
    const wrapper = mount(KanbanLoadingSkeleton)

    expect(
      wrapper
        .findAll('.skeleton-column')
        .map(lane => lane.findAll('.skeleton-card').length)
    ).toEqual([3, 2, 3, 1])
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })
})
