import { mount } from '@vue/test-utils'
import { vi } from 'vitest'

import BreakdownSkeleton from '@/components/pages/breakdown/BreakdownSkeleton.vue'

describe('BreakdownSkeleton', () => {
  test('draws the casting as lines of asset type columns, under a header', () => {
    const wrapper = mount(BreakdownSkeleton, {
      props: { columns: 3, nameWidth: 320, rows: 4 }
    })

    const rows = wrapper.findAll('.skeleton-row')
    expect(rows).toHaveLength(4)
    expect(wrapper.findAll('.skeleton-header .skeleton-cell')).toHaveLength(3)
    rows.forEach(row =>
      expect(row.findAll('.skeleton-cell')).toHaveLength(3)
    )
    // as wide as the name column of the lines, which the user resizes
    wrapper.findAll('.skeleton-name').forEach(cell => {
      expect(cell.element.style.minWidth).toBe('320px')
      expect(cell.element.style.maxWidth).toBe('320px')
    })
  })

  test('keeps the name column of the lines when it was never resized', () => {
    const wrapper = mount(BreakdownSkeleton)

    expect(wrapper.find('.skeleton-name').element.style.minWidth).toBe('250px')
  })

  // A resize gives the page a number, the preference read back a string.
  test('takes the width of the name column as the preferences store it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = mount(BreakdownSkeleton, { props: { nameWidth: '320.5' } })

    expect(wrapper.find('.skeleton-name').element.style.minWidth).toBe('320.5px')
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  test.each(['casting', 'picker'])(
    'carries the display modes of the page on its %s',
    variant => {
      const wrapper = mount(BreakdownSkeleton, {
        props: { bigMode: true, textMode: true, variant }
      })

      expect(wrapper.classes()).toEqual(
        expect.arrayContaining([`${variant}-skeleton`, 'big-mode', 'text-mode'])
      )
    }
  )

  test('draws the asset picker as titled groups of tiles', () => {
    const wrapper = mount(BreakdownSkeleton, { props: { variant: 'picker' } })

    const groups = wrapper.findAll('.skeleton-group')
    expect(groups.length).toBeGreaterThan(1)
    groups.forEach(group => {
      expect(group.find('.skeleton-type').exists()).toBe(true)
      expect(group.findAll('.skeleton-tile').length).toBeGreaterThan(0)
    })
    expect(wrapper.find('.skeleton-row').exists()).toBe(false)
  })

  test('is left out of the accessibility tree', () => {
    ;['casting', 'picker'].forEach(variant => {
      const wrapper = mount(BreakdownSkeleton, { props: { variant } })
      expect(wrapper.attributes('aria-hidden')).toBe('true')
    })
  })
})
