import { mount } from '@vue/test-utils'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import PanelLayout from '@/components/layouts/PanelLayout.vue'

import { applyStyles } from '../../fixtures/styles'

const mountLayout = (props = {}, slots = {}) =>
  mount(PanelLayout, {
    props,
    global: { mocks: { $t: key => key } },
    slots: {
      filters: '<p class="my-filters" />',
      list: '<p class="my-list" />',
      side: '<p class="my-side" />',
      ...slots
    }
  })

describe('PanelLayout', () => {
  it('lays the filters and the list in two panels of the main column', () => {
    const wrapper = mountLayout()

    const panels = wrapper.findAll('.main-column .page-panel')
    expect(panels).toHaveLength(2)
    expect(panels[0].classes()).toContain('filters-panel')
    expect(panels[0].find('.my-filters').exists()).toBe(true)
    expect(panels[1].classes()).toContain('list-panel')
    expect(panels[1].find('.my-list').exists()).toBe(true)
  })

  it('draws no filters panel for a page without filters', () => {
    const wrapper = mount(PanelLayout, {
      slots: { list: '<p class="my-list" />' }
    })

    expect(wrapper.find('.filters-panel').exists()).toBe(false)
  })

  it('lays the tabs of a page above its columns', () => {
    expect(mountLayout().find('.page-tabs').exists()).toBe(false)

    const wrapper = mountLayout({}, { tabs: '<p class="my-tabs" />' })

    expect(wrapper.classes()).toContain('with-tabs')
    expect(wrapper.find('.page-tabs .my-tabs').exists()).toBe(true)
    expect(wrapper.find('.page-tabs').element.parentElement).toBe(
      wrapper.element
    )
  })

  // TaskInfo resizes the element holding it when it is the side column.
  it('holds the side content right in its side column, when it has one', () => {
    expect(mountLayout().find('.side-column').exists()).toBe(false)

    const wrapper = mountLayout({ side: true })

    expect(wrapper.classes()).toContain('with-side')
    expect(wrapper.find('.my-side').element.parentElement.className).toBe(
      'column side-column'
    )
  })

  // Concepts keeps the task panel of the other pages: a full-height column.
  it('frames its side as a panel unless asked for the plain column', () => {
    expect(mountLayout({ side: true }).classes()).toContain('paneled-side')

    const wrapper = mountLayout({ plainSide: true, side: true })

    expect(wrapper.classes()).not.toContain('paneled-side')
  })

  it('marks a side shown in place of the list on phones', () => {
    const wrapper = mountLayout({ side: true, sideFocused: true })

    expect(wrapper.classes()).toContain('side-focused')
  })

  // On a tablet the side panel left the list half of the page: it slides
  // over it instead, when the page asks for it.
  it('marks a side that slides over the list on tablets', () => {
    expect(mountLayout({ side: true }).classes()).not.toContain('side-drawer')

    const wrapper = mountLayout({ side: true, sideDrawer: true })

    expect(wrapper.classes()).toContain('side-drawer')
  })

  // A landscape tablet is wider than 1024px: the side panel there took a
  // third of the page, selection or not.
  it('marks a drawer kept on landscape tablets', () => {
    const drawer = mountLayout({ side: true, sideDrawer: true })

    expect(drawer.classes()).not.toContain('wide-drawer')

    const wrapper = mountLayout({
      side: true,
      sideDrawer: true,
      wideDrawer: true
    })

    expect(wrapper.classes()).toContain('wide-drawer')
  })

  // a side panel of tools a page folds away at every width, desktop included
  it('marks a drawer kept at every width', () => {
    const drawer = mountLayout({ side: true, sideDrawer: true })

    expect(drawer.classes()).not.toContain('always-drawer')

    const wrapper = mountLayout({
      side: true,
      sideDrawer: true,
      alwaysDrawer: true
    })

    expect(wrapper.classes()).toContain('always-drawer')
  })

  // A side panel of tools (an import, a chart) has no selection to open it:
  // the layout gives its drawer a handle.
  it('opens the drawer of a side the page does not focus with its own handle', async () => {
    const wrapper = mountLayout({ side: true, sideDrawer: true })
    const handle = wrapper.find('.side-handle')

    expect(handle.attributes('aria-expanded')).toBe('false')
    // an icon alone: the name is not left to the title
    expect(handle.attributes('aria-label')).toBe('main.show')
    expect(wrapper.classes()).not.toContain('side-open')

    await handle.trigger('click')

    expect(handle.attributes('aria-expanded')).toBe('true')
    expect(handle.attributes('aria-label')).toBe('main.close')
    expect(wrapper.classes()).toContain('side-open')
  })

  it('draws no handle for a drawer the page opens, nor without a drawer', () => {
    const focused = mountLayout({
      side: true,
      sideDrawer: true,
      sideFocused: false
    })

    expect(focused.find('.side-handle').exists()).toBe(false)
    expect(mountLayout({ side: true }).find('.side-handle').exists()).toBe(false)
    expect(mountLayout({ sideDrawer: true }).find('.side-handle').exists()).toBe(
      false
    )
  })

  it('caps the width of its panels on request', () => {
    expect(mountLayout().find('.panels').attributes('style')).toBeUndefined()

    const wrapper = mountLayout({ maxWidth: 940 })

    expect(wrapper.find('.panels').element.style.maxWidth).toBe('940px')
  })

  describe('filters folded on phones', () => {
    it('leaves the filters panel alone unless asked', () => {
      const panel = mountLayout().find('.filters-panel')

      expect(panel.classes()).not.toContain('phone-fold')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
    })

    // the hook of the rules that fold the header up to 1024px too
    it('folds them on tablets too when asked', () => {
      const fold = props =>
        mountLayout(props).find('.filters-panel').classes('tablet-fold')

      expect(fold({ phoneFold: true })).toBe(false)
      expect(fold({ phoneFold: true, tabletFold: true })).toBe(true)
    })

    it('folds the filters behind a funnel of its own', async () => {
      const panel = mountLayout({ phoneFold: true }).find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      expect(panel.classes()).not.toContain('phone-unfolded')

      await panel.find('.phone-toggle .filters-toggle').trigger('click')

      expect(panel.classes()).toContain('phone-unfolded')
    })

    it('shows on its funnel the number of filters it hides', () => {
      const wrapper = mountLayout({ phoneFold: true, phoneFoldCount: 2 })

      expect(wrapper.find('.phone-toggle .filters-toggle').text()).toBe('2')
    })

    it('gives its funnel the icon the page asks for', () => {
      const icon = props =>
        mountLayout({ phoneFold: true, ...props })
          .findComponent({ name: 'FiltersToggle' })
          .props('icon')

      expect(icon()).toBe('funnel')
      expect(icon({ phoneFoldIcon: 'more' })).toBe('more')
    })

    it('follows the funnel of the page when it has one', async () => {
      const wrapper = mountLayout({ filtersShown: false, phoneFold: true })
      const panel = wrapper.find('.filters-panel')

      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.classes()).toContain('phone-fold')
      expect(panel.classes()).not.toContain('phone-unfolded')

      await wrapper.setProps({ filtersShown: true })

      expect(panel.classes()).toContain('phone-unfolded')
    })
  })

  // The frame runs down to the bottom of the panel, past the last row of a
  // short list: a rounded row looked like the end of the frame.
  describe('frame of its list', () => {
    let removeStyles

    beforeAll(() => {
      removeStyles = applyStyles(
        PanelLayout,
        'src/components/layouts/PanelLayout.vue'
      )
    })

    afterAll(() => removeStyles())

    const CORNERS = [
      'borderTopLeftRadius',
      'borderTopRightRadius',
      'borderBottomRightRadius',
      'borderBottomLeftRadius'
    ]

    const table = (classes, header = 'td') => {
      const row = `
        <tr class="datatable-row">
          <${header} class="datatable-row-header"></${header}>
          <td></td>
        </tr>`
      return `
        <table class="datatable ${classes}">
          <tbody>${row}${row}</tbody>
        </table>`
    }

    // The radii of the corners of its cells, each one once.
    const radiiOf = list => {
      const wrapper = mount(PanelLayout, {
        attachTo: document.body,
        slots: { list }
      })
      const radii = wrapper.findAll('.datatable-row > *').flatMap(cell => {
        const style = getComputedStyle(cell.element)
        return CORNERS.map(corner => style[corner])
      })
      wrapper.unmount()
      return [...new Set(radii)]
    }

    it.each([
      ['a plain list', table('')],
      ['a list in sections', table('multi-section', 'th')]
    ])('keeps the rows of %s square in it', (_, list) => {
      expect(radiiOf(`<div class="datatable-wrapper">${list}</div>`)).toEqual([
        '0px'
      ])
    })

    // such as the details of a shot, on its page
    it('leaves its round corners to a table without a frame', () => {
      expect(radiiOf(table(''))).toContain('8px')
    })
  })

  it('renders what a page adds beside its columns', () => {
    const wrapper = mountLayout({}, { default: '<p class="my-backdrop" />' })

    expect(wrapper.find('.my-backdrop').element.parentElement).toBe(
      wrapper.element
    )
  })
})
