import { readdirSync, readFileSync } from 'node:fs'
import { sep } from 'node:path'

import { parse } from '@vue/compiler-sfc'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import TopbarSectionList from '@/components/tops/TopbarSectionList.vue'
import ButtonHrefLink from '@/components/widgets/ButtonHrefLink.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

vi.mock('vue-router', async importOriginal => ({
  ...(await importOriginal()),
  useRoute: () => ({ params: {}, query: {} })
}))

// Node types of the template AST (NodeTypes in @vue/compiler-core).
const ELEMENT = 1
const ATTRIBUTE = 6
const DIRECTIVE = 7

// The components that draw the icon one of their props names.
const ICON_PROPS = {
  'button-href-link': 'icon',
  'button-simple': 'icon',
  'kitsu-icon': 'name'
}

const kebabCase = tag => tag.replace(/\B([A-Z])/g, '-$1').toLowerCase()

// The source of every component, by its path: /src/App.vue.
const SOURCES = Object.fromEntries(
  readdirSync('src', { recursive: true })
    .filter(file => file.endsWith('.vue'))
    .map(file => [
      `/src/${file.split(sep).join('/')}`,
      readFileSync(`src/${file}`, 'utf8')
    ])
)

// The names a template gives in full: `icon="trash"`, or the strings of a
// bound one, `:icon="isMuted ? 'soundoff' : 'soundon'"`.
const iconNames = (file, source) => {
  const { descriptor } = parse(source, { filename: file })
  if (!descriptor.template?.ast) return []
  const found = []
  const visit = node => {
    if (node.type !== ELEMENT) return
    const component = kebabCase(node.tag)
    const propName = ICON_PROPS[component]
    if (propName) {
      const line = source.slice(0, node.loc.start.offset).split('\n').length
      node.props.forEach(prop => {
        const names =
          prop.type === ATTRIBUTE && prop.name === propName
            ? [prop.value?.content ?? '']
            : prop.type === DIRECTIVE &&
                prop.name === 'bind' &&
                prop.arg?.content === propName
              ? [...(prop.exp?.content ?? '').matchAll(/'([^']*)'/g)].map(
                  m => m[1]
                )
              : []
        names
          .filter(Boolean)
          .forEach(name => found.push({ at: `${file}:${line}`, component, name }))
      })
    }
    node.children.forEach(visit)
  }
  descriptor.template.ast.children.forEach(visit)
  return found
}

const allIconNames = () =>
  Object.entries(SOURCES).flatMap(([file, source]) =>
    iconNames(file.slice(1), source)
  )

// The sections of a production the top bar lists, as option('label', 'value').
const sectionValues = (source = SOURCES['/src/components/tops/Topbar.vue']) => [
  ...new Set(
    [...source.matchAll(/option\(\s*'[^']+',\s*'([^']+)'\s*\)/g)].map(
      m => m[1]
    )
  )
]

// A Lucide icon, or a Kitsu icon with an SVG drawing as its mask, inlined
// when small: a name such as constructor finds a function in the table of
// KitsuIcon.
const isDrawn = icon =>
  icon.exists() &&
  (icon.element.tagName.toLowerCase() === 'svg' ||
    /^url\("(data:image\/svg\+xml,.*|.*\.svg)"\)$/.test(
      icon.element.style.getPropertyValue('--icon')
    ))

const drawsAnIcon = (wrapper, selector) => {
  const drawn = isDrawn(wrapper.find(selector))
  wrapper.unmount()
  return drawn
}

const MOUNTS = {
  'button-href-link': name =>
    mount(ButtonHrefLink, { props: { icon: name, path: '/export.csv' } }),
  'button-simple': name => mount(ButtonSimple, { props: { icon: name } }),
  'kitsu-icon': name => mount(KitsuIcon, { props: { name } })
}

const mountSection = async value => {
  const wrapper = mount(TopbarSectionList, {
    global: {
      plugins: [
        createStore({
          getters: { currentProduction: () => ({ id: 'production-1' }) },
          actions: {
            setCurrentSection: () => {},
            setLastProductionScreen: () => {}
          }
        })
      ],
      stubs: { RouterLink: RouterLinkStub }
    },
    props: { sectionList: [{ value, label: `Label ${value}` }], section: value }
  })
  await nextTick()
  return wrapper
}

// A name with no drawing shows nothing: KitsuIcon finds no file.
describe('icon names', () => {
  it('finds the names to check', () => {
    const files = Object.keys(SOURCES)
    expect(files.length).toBeGreaterThan(100)
    expect(files).toContain('/src/App.vue')
    // The same-name shorthand, :name for :name="name", has no expression.
    expect(
      iconNames('Shorthand.vue', '<template><kitsu-icon :name /></template>')
    ).toEqual([])
    const components = new Set(allIconNames().map(found => found.component))
    expect([...components].sort()).toEqual(Object.keys(ICON_PROPS))
    expect(sectionValues().length).toBeGreaterThan(15)
    // Prettier splits a long call over several lines.
    expect(
      sectionValues("option(\n  'main.long_label',\n  'long-section'\n)")
    ).toEqual(['long-section'])
  })

  it('draw an icon for each name a template gives', () => {
    const missing = allIconNames()
      .filter(
        ({ component, name }) => !drawsAnIcon(MOUNTS[component](name), 'svg, .kitsu-icon')
      )
      .map(({ at, component, name }) => `${at} <${component}> ${name}`)

    expect(missing).toEqual([])
  })

  it('draw an icon for each section of the top bar and of its menu', async () => {
    const missing = await Promise.all(
      sectionValues().map(async value => {
        const wrapper = await mountSection(value)
        const inBar = isDrawn(
          wrapper.find('.selected-section-line .section-icon')
        )
        await wrapper.get('[role="button"]').trigger('click')
        const inMenu = isDrawn(wrapper.find('.section-line .section-icon'))
        wrapper.unmount()
        return [inBar ? [] : `${value} in the bar`, inMenu ? [] : `${value} in the menu`]
      })
    )

    expect(missing.flat(2)).toEqual([])
  })
})
