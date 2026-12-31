import { mount } from '@vue/test-utils'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import RouteTabs from '@/components/widgets/RouteTabs.vue'

import { applyStyles } from '../fixtures/styles'

const mountTabs = async (component, props) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }]
  })
  await router.push('/')
  return mount(component, {
    attachTo: document.body,
    global: { plugins: [router] },
    props: { ...props, tabs: [{ label: 'Active', name: 'active' }] }
  })
}

// jsdom has no layout: the bar shows 300px, and a letter takes 10px.
const layOut = (wrapper, { start, scroll }) => {
  const bar = wrapper.element
  const tab = wrapper.find('li a').element
  bar.scrollLeft = scroll
  bar.getBoundingClientRect = () => ({ left: 0, right: 300 })
  tab.getBoundingClientRect = () => {
    const left = start - bar.scrollLeft
    return { left, right: left + tab.textContent.trim().length * 10 }
  }
  return { bar, tab }
}

// The bar scrolls sideways, which clips what goes past its edges.
describe.each([
  ['RouteTabs', RouteTabs, {}],
  ['RouteSectionTabs', RouteSectionTabs, { route: { path: '/' } }]
])('%s', (_, component, props) => {
  let removeStyles

  beforeAll(() => {
    removeStyles = applyStyles()
  })

  afterAll(() => removeStyles())

  // A ring around the tab lost its top and its bottom.
  it('draws the focus ring of a tab inside it', async () => {
    const wrapper = await mountTabs(component, props)

    const tab = wrapper.find('li a').element
    tab.focus()
    const { outlineOffset, outlineStyle, outlineWidth } = getComputedStyle(tab)

    expect(outlineStyle).toBe('solid')
    expect(parseInt(outlineWidth)).toBeGreaterThan(0)
    expect(parseInt(outlineOffset)).toBe(-parseInt(outlineWidth))
    wrapper.unmount()
  })

  // On a phone, the ring of a tab at the edge of the bar lost a side.
  it.each([
    ['cut on the right', { start: 270, scroll: 0 }, 30],
    ['cut on the left', { start: 50, scroll: 80 }, 50],
    ['already whole', { start: 100, scroll: 20 }, 20]
  ])('shows the whole of a focused tab %s', async (_, layout, scroll) => {
    const wrapper = await mountTabs(component, props)
    const { bar, tab } = layOut(wrapper, layout)

    tab.focus()

    expect(bar.scrollLeft).toBe(scroll)
    wrapper.unmount()
  })
})

describe('RouteTabs', () => {
  const setLabel = (wrapper, label) =>
    wrapper.setProps({ tabs: [{ label, name: 'active' }] })

  // The guests of the People page are counted once their tab is open.
  it('shows the whole of a focused tab whose label grows', async () => {
    const wrapper = await mountTabs(RouteTabs)
    const { bar, tab } = layOut(wrapper, { start: 240, scroll: 0 })
    tab.focus()
    expect(bar.scrollLeft).toBe(0)

    await setLabel(wrapper, 'Active (12)')

    expect(bar.scrollLeft).toBe(50)
    wrapper.unmount()
  })

  it('leaves a bar scrolled by hand in place', async () => {
    const wrapper = await mountTabs(RouteTabs)
    const { bar, tab } = layOut(wrapper, { start: 0, scroll: 0 })
    tab.focus()
    bar.scrollLeft = 40

    await setLabel(wrapper, 'Active')
    expect(bar.scrollLeft).toBe(40)

    tab.blur()
    await setLabel(wrapper, 'Active (12)')
    expect(bar.scrollLeft).toBe(40)
    wrapper.unmount()
  })
})
