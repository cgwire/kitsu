import { createStore } from 'vuex'

import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'
import AssetTypeList from '@/components/lists/AssetTypeList.vue'
import BackgroundList from '@/components/lists/BackgroundList.vue'
import TaskStatusList from '@/components/lists/TaskStatusList.vue'
import TaskTypeList from '@/components/lists/TaskTypeList.vue'

import { shallowMountWithI18n } from '../../fixtures/i18n'

const entry = { id: 'entry-1', name: 'Main', short_name: 'main' }

describe.each([
  ['AssetTypeList', AssetTypeList],
  ['BackgroundList', BackgroundList],
  ['TaskStatusList', TaskStatusList],
  ['TaskTypeList', TaskTypeList]
])('lists/%s, productions column', (name, component) => {
  const mountList = links =>
    shallowMountWithI18n(component, {
      props: { entries: [entry], links },
      global: {
        plugins: [
          createStore({
            getters: {
              getDepartment: () => () => null,
              taskTypeMap: () => new Map()
            }
          })
        ],
        stubs: { draggable: false }
      }
    })

  it('comes last, before the actions', () => {
    const headers = mountList()
      .findAll('th')
      .map(th => th.text())

    expect(headers.slice(-2)).toEqual(['Productions', ''])
  })

  it('says which row to list the productions of', () => {
    const links = new Map([
      ['entry-1', { open: [], closed: [], templates: [] }]
    ])
    const wrapper = mountList(links)
    const cell = wrapper.findComponent(LinkedProductionsCell)
    expect(cell.props()).toEqual({
      entryId: 'entry-1',
      links,
      title: 'Where Main is used'
    })

    cell.vm.$emit('productions-clicked')

    expect(wrapper.emitted('productions-clicked')[0][0]).toMatchObject(entry)
  })
})

describe('lists/TaskStatusList, concept statuses', () => {
  it('has no column of productions, which cannot use them', () => {
    const wrapper = shallowMountWithI18n(TaskStatusList, {
      props: { entries: [entry], hideProductions: true, links: new Map() },
      global: { stubs: { draggable: false } }
    })

    expect(wrapper.text()).not.toContain('Productions')
    expect(wrapper.findComponent(LinkedProductionsCell).exists()).toBe(false)
  })
})
