import { shallowMount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createStore } from 'vuex'

import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'

import productionStoreFixture from '../fixtures/production-store'

// Minimal i18n in non-legacy mode so `useI18n()` works without colliding with
// the global `$t` mock installed in tests/unit.setup.js. Missing-key warnings
// are silenced because the component reads keys we don't bother populating.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {},
  missingWarn: false,
  fallbackWarn: false
})

describe('BuildFilterModal', () => {
  let store, assetStore, peopleStore, shotStore, taskStore
  let wrapper

  // Mutate reactive state exposed via defineExpose. Mirrors what the legacy
  // tests did with vue-test-utils' `setData`, which no longer works for
  // <script setup> components.
  const setState = patch => {
    Object.entries(patch).forEach(([key, value]) => {
      const current = wrapper.vm[key]
      if (current && typeof current === 'object' && !Array.isArray(current)) {
        Object.assign(current, value)
      } else {
        wrapper.vm[key] = value
      }
    })
  }

  beforeEach(() => {
    assetStore = {
      state: {
        assetSearchText: ''
      },
      getters: {
        assetMetadataDescriptors: () => [
          {
            id: 'descriptor-1',
            name: 'Difficulty',
            choices: ['easy', 'hard']
          },
          { id: 'descriptor-2', name: 'Size' },
          {
            id: 'descriptor-5',
            name: 'Approved',
            data_type: 'boolean',
            choices: []
          }
        ],
        assetSearchText: state => state.assetSearchText,
        assetValidationColumns: () => ['task-type-1', 'task-type-2'],
        assetTypeMap: () =>
          new Map(
            Object.entries({
              'asset-type-1': { id: 'asset-type-1', name: 'chars' },
              'asset-type-2': { id: 'asset-type-2', name: 'sets' },
              'asset-type-3': { id: 'asset-type-3', name: 'props' }
            })
          ),
        assetTypes: () => [
          { id: 'asset-type-1', name: 'chars' },
          { id: 'asset-type-2', name: 'sets' },
          { id: 'asset-type-3', name: 'props' }
        ]
      },
      mutations: {
        CHANGE_SEARCH: (state, query) => {
          state.assetSearchText = query
        }
      },
      actions: {
        changeSearch({ commit }, query) {
          commit('CHANGE_SEARCH', query)
        }
      }
    }
    shotStore = {
      getters: {
        shotMetadataDescriptors: () => [
          { id: 'descriptor-3', name: 'Style' },
          { id: 'descriptor-4', name: 'Length' }
        ],
        shotSearchText: () => '',
        shotValidationColumns: () => ['task-type-3', 'task-type-4']
      },
      actions: {}
    }
    peopleStore = {
      getters: {
        isCurrentUserVendor: () => false,
        people: () => [
          { id: 'person-1', name: 'John', first_name: 'John', active: true },
          { id: 'person-2', name: 'James', first_name: 'James', active: true },
          { id: 'person-3', name: 'Ema', first_name: 'Ema', active: true }
        ],
        personMap: () =>
          new Map(
            Object.entries({
              'person-1': { id: 'person-1', name: 'John', first_name: 'John', active: true },
              'person-2': { id: 'person-2', name: 'James', first_name: 'James', active: true },
              'person-3': { id: 'person-3', name: 'Ema', first_name: 'Ema', active: true }
            })
          )
      },
      actions: {}
    }
    taskStore = {
      getters: {
        taskTypes: () => [
          { id: 'task-type-1', name: 'Modeling' },
          { id: 'task-type-2', name: 'Rigging' },
          { id: 'task-type-3', name: 'Layout' },
          { id: 'task-type-4', name: 'Animation' }
        ],
        taskStatus: () => [
          { id: 'task-status-1', short_name: 'Done' },
          { id: 'task-status-2', short_name: 'WIP' },
          { id: 'task-status-3', short_name: 'Retake' }
        ],
        taskTypeMap: () =>
          new Map(
            Object.entries({
              'task-type-1': { id: 'task-type-1', name: 'Modeling' },
              'task-type-2': { id: 'task-type-2', name: 'Rigging' },
              'task-type-3': { id: 'task-type-3', name: 'Layout' },
              'task-type-4': { id: 'task-type-4', name: 'Animation' }
            })
          ),
        taskStatusMap: () =>
          new Map(
            Object.entries({
              'task-status-1': { id: 'task-status-1', short_name: 'Done' },
              'task-status-2': { id: 'task-status-2', short_name: 'WIP' },
              'task-status-3': { id: 'task-status-3', short_name: 'Retake' }
            })
          )
      },
      actions: {}
    }
    store = createStore({
      strict: true,
      modules: {
        assets: assetStore,
        // The asset types of the production match the ones of assetStore.
        productions: {
          ...productionStoreFixture,
          getters: {
            ...productionStoreFixture.getters,
            productionAssetTypes: () => [
              { id: 'asset-type-1', name: 'chars' },
              { id: 'asset-type-2', name: 'sets' },
              { id: 'asset-type-3', name: 'props' }
            ]
          }
        },
        people: peopleStore,
        shots: shotStore,
        tasks: taskStore
      }
    })

    wrapper = shallowMount(BuildFilterModal, {
      global: {
        plugins: [store, i18n]
      },
      props: {
        entityType: 'asset'
      }
    })
  })

  describe('UI', () => {
    describe('mount with query', () => {
      it('task types', async () => {
          expect(wrapper.find('.task-type-filter').exists()).toBeFalsy()
          setState({
            taskTypeFilters: {
              values: [
                {
                  id: 'task-type-1',
                  operator: '=',
                  values: ['task-status-2']
                }
              ]
            }
          })
          await wrapper.vm.$nextTick()
          expect(wrapper.find('.task-type-filter').exists()).toBeTruthy()
        })
      it('descriptors', async () => {
          expect(wrapper.find('.descriptor-filter').exists()).toBeFalsy()
          setState({
            metadataDescriptorFilters: {
              values: [
                {
                  id: 'descriptor-1',
                  operator: '=',
                  values: ['easy'],
                  is_checklist: false
                }
              ]
            }
          })
          await wrapper.vm.$nextTick()
          expect(wrapper.find('.descriptor-filter').exists()).toBeTruthy()
        })
    })

    // A field margin under one of the two selects of a centered row lifts it
    // above the other.
    it('aligns the two selects of the assets ready row', async () => {
      await wrapper.setProps({ entityType: 'shot' })
      const readyValue = wrapper
        .findAllComponents(Combobox)
        .find(combo =>
          combo.props('options').some(option => option.value === 'assetsready')
        )
      expect(readyValue.props('withMargin')).toBe(false)
    })

    describe('row changes', () => {
      // The real combobox, whose select emits the operator chosen.
      const mountOnQuery = async query => {
        store.commit('CHANGE_SEARCH', query)
        const modal = shallowMount(BuildFilterModal, {
          global: { plugins: [store, i18n], stubs: { Combobox: false } },
          props: { entityType: 'asset' }
        })
        await modal.vm.$nextTick()
        return modal
      }
      const operatorSelect = row =>
        row
          .findAll('select')
          .find(select => select.find('option[value="in"]').exists())
      const valueFields = row => row.findAll('.value-column > .flexrow-item')
      const confirmedQuery = modal => {
        modal.findComponent(ModalFooter).vm.$emit('confirm')
        return modal.emitted('confirm')[0][0]
      }

      it.each([
        [
          'asset type',
          'type=[chars,sets]',
          '.asset-type-filter',
          'type=[chars]'
        ],
        [
          'status',
          'Modeling=WIP,Done',
          '.task-type-filter',
          '[Modeling]=[WIP]'
        ],
        [
          'descriptor',
          'Difficulty=[easy,hard]',
          '.descriptor-filter',
          '[Difficulty]=[easy]'
        ]
      ])(
        'keeps only the first %s value when In becomes Equal',
        async (_, query, rowSelector, expected) => {
          const modal = await mountOnQuery(query)
          const row = modal.find(rowSelector)
          expect(valueFields(row)).toHaveLength(2)
          await operatorSelect(row).setValue('equal')
          expect(valueFields(row)).toHaveLength(1)
          expect(confirmedQuery(modal)).toBe(expected)
        }
      )

      it('keeps only the first descriptor value when In becomes Not equal', async () => {
        const modal = await mountOnQuery('Difficulty=[easy,hard]')
        const row = modal.find('.descriptor-filter')
        expect(valueFields(row)).toHaveLength(2)
        await operatorSelect(row).setValue('not_equal')
        expect(valueFields(row)).toHaveLength(1)
        expect(confirmedQuery(modal)).toBe('[Difficulty]=[-easy]')
      })

      it.each([
        [
          'asset type',
          'type=[chars,sets]',
          '.asset-type-filter',
          'type=[-chars,sets]'
        ],
        [
          'status',
          'Modeling=WIP,Done',
          '.task-type-filter',
          '[Modeling]=[-WIP,Done]'
        ],
        [
          'descriptor',
          'Difficulty=[easy,hard]',
          '.descriptor-filter',
          '[Difficulty]=[-easy,hard]'
        ]
      ])(
        'keeps every %s value when In becomes Not in',
        async (_, query, rowSelector, expected) => {
          const modal = await mountOnQuery(query)
          const row = modal.find(rowSelector)
          await operatorSelect(row).setValue('not_in')
          expect(valueFields(row)).toHaveLength(2)
          expect(confirmedQuery(modal)).toBe(expected)
        }
      )

      it('opens on Equal for an excluded asset type the search does not know', async () => {
        const modal = await mountOnQuery('type=-Chars')
        const row = modal.find('.asset-type-filter')
        expect(operatorSelect(row).element.value).toBe('equal')
        expect(row.find('.value-column select').element.value).toBe(
          'entities.build_filter.all_types'
        )
        expect(confirmedQuery(modal)).toBe('')
      })

      it('shows all asset types for an asset type the search does not know', async () => {
        const modal = await mountOnQuery('type=Chars')
        const row = modal.find('.asset-type-filter')
        expect(valueFields(row)).toHaveLength(1)
        await operatorSelect(row).setValue('in')
        const valueSelect = row.find('.value-column select')
        expect(valueSelect.find('option[value=""]').exists()).toBe(false)
        expect(valueSelect.element.value).toBe(
          'entities.build_filter.all_types'
        )
        expect(confirmedQuery(modal)).toBe('')
      })

      it.each([
        [
          'Not in',
          'Difficulty=[-easy,hard]',
          'not_checked',
          '[Approved]=[-true]'
        ],
        ['Not equal', 'Difficulty=-easy', 'checked', '[Approved]=[true]']
      ])(
        'filters on the checkbox value chosen when a %s row moves to a checkbox field',
        async (_, query, choice, expected) => {
          const modal = await mountOnQuery(query)
          const row = modal.find('.descriptor-filter')
          await row.findAll('select')[0].setValue('Approved')
          await row.findAll('select')[1].setValue(choice)
          expect(confirmedQuery(modal)).toBe(expected)
        }
      )

      // An empty id stands for All.
      const chooseTaskType = async (modal, row, taskTypeId) => {
        row
          .findComponent(ComboboxTaskType)
          .vm.$emit('update:model-value', taskTypeId)
        await modal.vm.$nextTick()
      }

      it.each([
        ['Without a task', 'Modeling=empty'],
        ['With a task', 'Modeling=-empty']
      ])(
        'goes back to Equal when a restored %s row moves to all task types',
        async (_, query) => {
          const modal = await mountOnQuery(query)
          const row = modal.find('.task-type-filter')
          expect(valueFields(row)).toHaveLength(0)
          await chooseTaskType(modal, row, '')
          const operator = operatorSelect(row)
          expect(operator.find('option[value=""]').exists()).toBe(false)
          expect(operator.element.value).toBe('equal')
          expect(valueFields(row)).toHaveLength(1)
          expect(confirmedQuery(modal)).toBe('status=[Done]')
        }
      )

      it('shows the status kept under Without a task when the row moves to all task types', async () => {
        const modal = await mountOnQuery('Modeling=WIP')
        const row = modal.find('.task-type-filter')
        await operatorSelect(row).setValue('without_task')
        expect(valueFields(row)).toHaveLength(0)
        await chooseTaskType(modal, row, '')
        const operator = operatorSelect(row)
        expect(operator.find('option[value=""]').exists()).toBe(false)
        expect(operator.element.value).toBe('equal')
        expect(valueFields(row)).toHaveLength(1)
        expect(confirmedQuery(modal)).toBe('status=[WIP]')
      })

      it('keeps Without a task when the row moves to another task type', async () => {
        const modal = await mountOnQuery('Modeling=empty')
        const row = modal.find('.task-type-filter')
        await chooseTaskType(modal, row, 'task-type-2')
        expect(valueFields(row)).toHaveLength(0)
        expect(confirmedQuery(modal)).toBe('[Rigging]=empty')
      })
    })
  })

  describe('Helpers', () => {
    describe('computed', () => {
      it('isAssets', async () => {
        expect(wrapper.vm.isAssets).toBe(true)
        await wrapper.setProps({ entityType: 'shot' })
        expect(wrapper.vm.isAssets).toBe(false)
      })
      it('taskTypeList', async () => {
        expect(wrapper.vm.taskTypeList[0].id).toBe('task-type-1')
        await wrapper.setProps({ entityType: 'shot' })
        expect(wrapper.vm.taskTypeList[0].id).toBe('task-type-3')
      })
      it('team', () => {
        expect(wrapper.vm.team[0].id).toBe('person-3')
      })
      it('descriptorOptions', async () => {
        expect(wrapper.vm.descriptorOptions[0]).toStrictEqual({
          label: 'Difficulty',
          value: 'descriptor-1'
        })
        await wrapper.setProps({ entityType: 'shot' })
        expect(wrapper.vm.descriptorOptions[0]).toStrictEqual({
          label: 'Style',
          value: 'descriptor-3'
        })
      })
      it('metadataDescriptors', async () => {
        expect(wrapper.vm.metadataDescriptors[0].id).toBe('descriptor-1')
        await wrapper.setProps({ entityType: 'shot' })
        expect(wrapper.vm.metadataDescriptors[0].id).toBe('descriptor-3')
      })
    })

    describe('methods', () => {
      it('applyFilter', () => {
        setState({
          taskTypeFilters: {
            values: [
              {
                id: 'task-type-1',
                operator: '=',
                values: ['task-status-2']
              }
            ]
          }
        })
        wrapper.vm.applyFilter()
        expect(wrapper.emitted().confirm).toBeTruthy()
        expect(wrapper.emitted().confirm[0][0]).toBe('[Modeling]=[WIP]')
      })
      describe('Build filter', () => {
        describe('asset types', () => {
          it('type is', () => {
            setState({
              assetTypeFilters: {
                operator: '=',
                values: ['asset-type-1']
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('type=[chars]')
          })
          it('type is not', () => {
            setState({
              assetTypeFilters: {
                operator: '=-',
                values: ['asset-type-1']
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('type=[-chars]')
          })
          it('type in', () => {
            setState({
              assetTypeFilters: {
                operator: 'in',
                values: ['asset-type-1', 'asset-type-3']
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('type=[chars,props]')
          })
          it('type not in', () => {
            setState({
              assetTypeFilters: {
                operator: 'notin',
                values: ['asset-type-1', 'asset-type-3']
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('type=[-chars,props]')
          })
        })
        describe('task types', () => {
          it('status is not', () => {
            setState({
              taskTypeFilters: {
                values: [
                  {
                    id: 'task-type-1',
                    operator: '=-',
                    values: ['task-status-2']
                  }
                ]
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Modeling]=[-WIP]')
          })
          it('status not in', () => {
            setState({
              taskTypeFilters: {
                values: [
                  {
                    id: 'task-type-1',
                    operator: 'notin',
                    values: ['task-status-2', 'task-status-1']
                  }
                ]
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Modeling]=[-WIP,Done]')
          })
          it.each([
            ['empty', '[Modeling]=empty'],
            ['-empty', '[Modeling]=-empty']
          ])('task presence %s', (operator, expected) => {
            setState({
              taskTypeFilters: {
                values: [{ id: 'task-type-1', operator, values: [] }]
              }
            })
            expect(wrapper.vm.buildFilter()).toBe(expected)
          })
        })
        describe('descriptors', () => {
          it('descriptor is', () => {
            setState({
              metadataDescriptorFilters: {
                values: [
                  {
                    id: 'descriptor-1',
                    operator: '=',
                    values: ['easy'],
                    is_checklist: false
                  }
                ]
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Difficulty]=[easy]')
          })
          it('descriptor is not', () => {
            setState({
              metadataDescriptorFilters: {
                values: [
                  {
                    id: 'descriptor-1',
                    operator: '=-',
                    values: ['easy'],
                    is_checklist: false
                  }
                ]
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Difficulty]=[-easy]')
          })
          it('descriptor in', () => {
            setState({
              metadataDescriptorFilters: {
                values: [
                  {
                    id: 'descriptor-1',
                    operator: 'in',
                    values: ['easy', 'hard'],
                    is_checklist: false
                  }
                ]
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Difficulty]=[easy,hard]')
          })
          it('descriptor not in', () => {
            setState({
              metadataDescriptorFilters: {
                values: [
                  {
                    id: 'descriptor-1',
                    operator: 'notin',
                    values: ['easy', 'hard'],
                    is_checklist: false
                  }
                ]
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Difficulty]=[-easy,hard]')
          })
        })
        describe('assignation', () => {
          it('assigned', () => {
            setState({
              assignation: {
                value: 'assigned',
                taskTypeId: 'task-type-1'
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Modeling]=assigned')
          })
          it('unassigned', () => {
            setState({
              assignation: {
                value: 'unassigned',
                taskTypeId: 'task-type-1'
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('[Modeling]=unassigned')
          })
          it('assigned to', () => {
            setState({
              assignation: {
                value: 'assignedto',
                taskTypeId: 'task-type-1',
                person: {
                  id: 'person-1',
                  name: 'John'
                }
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('assignedto[Modeling]=[John]')
          })
          it('not assigned to', () => {
            setState({
              assignation: {
                value: '-assignedto',
                taskTypeId: 'task-type-1',
                person: { id: 'person-1', name: 'John' }
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('assignedto[Modeling]=[-John]')
          })
        })
        describe('thumbnail', () => {
          it('with', () => {
            setState({
              hasThumbnail: {
                value: 'withthumbnail'
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('withthumbnail')
          })
          it('without', () => {
            setState({
              hasThumbnail: {
                value: '-withthumbnail'
              }
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('-withthumbnail')
          })
        })
        describe('union', () => {
          it('or', () => {
            setState({
              assignation: {
                value: 'assignedto',
                taskTypeId: 'task-type-1',
                person: { id: 'person-1', name: 'John' }
              },
              union: 'or'
            })
            const query = wrapper.vm.buildFilter()
            expect(query).toBe('+(assignedto[Modeling]=[John])')
          })
        })
      })

      describe('Set values from query', () => {
        const changeSearch = query => {
          assetStore.actions.changeSearch(
            {
              commit: store.commit,
              state: store.state
            },
            query
          )
        }

        describe('task types', () => {
          it('status is', () => {
            changeSearch('Modeling=WIP')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.taskTypeFilters.values).toMatchObject([
              {
                id: 'task-type-1',
                operator: '=',
                values: ['task-status-2']
              }
            ])
          })
          it('status is not', () => {
            changeSearch('Modeling=-WIP')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.taskTypeFilters.values).toMatchObject([
              {
                id: 'task-type-1',
                operator: '=-',
                values: ['task-status-2']
              }
            ])
          })
          it('status in', () => {
            changeSearch('Modeling=WIP,Done')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.taskTypeFilters.values).toMatchObject([
              {
                id: 'task-type-1',
                operator: 'in',
                values: ['task-status-2', 'task-status-1']
              }
            ])
          })
          it('status not in', () => {
            changeSearch('Modeling=-WIP,Done')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.taskTypeFilters.values).toMatchObject([
              {
                id: 'task-type-1',
                operator: 'notin',
                values: ['task-status-2', 'task-status-1']
              }
            ])
          })
          it.each(['empty', '-empty'])('task presence %s', operator => {
            changeSearch(`Modeling=${operator}`)
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.taskTypeFilters.values).toMatchObject([
              { id: 'task-type-1', operator }
            ])
          })
        })
        describe('asset types', () => {
          it('type not in', () => {
            changeSearch('type=[-chars,props]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.assetTypeFilters).toMatchObject({
              operator: 'notin',
              values: ['asset-type-1', 'asset-type-3']
            })
          })
        })
        describe('descriptors', () => {
          it('descriptor is', () => {
            changeSearch('Difficulty=easy')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.metadataDescriptorFilters.values).toMatchObject([
              {
                id: 'descriptor-1',
                operator: '=',
                values: ['easy'],
                is_checklist: false
              }
            ])
          })
          it('descriptor is not', () => {
            changeSearch('Difficulty=-easy')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.metadataDescriptorFilters.values).toMatchObject([
              {
                id: 'descriptor-1',
                operator: '=-',
                values: ['easy'],
                is_checklist: false
              }
            ])
          })
          it('descriptor in', () => {
            changeSearch('Difficulty=[easy,hard]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.metadataDescriptorFilters.values).toMatchObject([
              {
                id: 'descriptor-1',
                operator: 'in',
                values: ['easy', 'hard'],
                is_checklist: false
              }
            ])
          })
          it('descriptor not in', () => {
            changeSearch('Difficulty=[-easy,hard]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.metadataDescriptorFilters.values).toMatchObject([
              {
                id: 'descriptor-1',
                operator: 'notin',
                values: ['easy', 'hard'],
                is_checklist: false
              }
            ])
          })
        })
        describe('assignation', () => {
          it('assigned', () => {
            changeSearch('[Modeling]=assigned')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.assignation.value).toBe('assigned')
            expect(wrapper.vm.assignation.taskTypeId).toBe('task-type-1')
          })
          it('unassigned', () => {
            changeSearch('[Modeling]=unassigned')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.assignation.value).toBe('unassigned')
            expect(wrapper.vm.assignation.taskTypeId).toBe('task-type-1')
          })
          it('assigned to', () => {
            changeSearch('assignedto[Modeling]=[John]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.assignation.value).toBe('assignedto')
            expect(wrapper.vm.assignation.person.id).toBe('person-1')
          })
          it('not assigned to', () => {
            changeSearch('assignedto[Modeling]=[-John]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.assignation.value).toBe('-assignedto')
            expect(wrapper.vm.assignation.taskTypeId).toBe('task-type-1')
            expect(wrapper.vm.assignation.person.id).toBe('person-1')
          })
          it('leaves out assigned to on an unknown task type', () => {
            changeSearch('assignedto[Unknown]=[John]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.assignation.value).toBe('nofilter')
          })
        })
        describe('thumbnail', () => {
          it('with', () => {
            changeSearch('withthumbnail')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.hasThumbnail.value).toBe('withthumbnail')
          })
          it('without', () => {
            changeSearch('-withthumbnail')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.hasThumbnail.value).toBe('-withthumbnail')
          })
        })
        describe('union', () => {
          it('and', () => {
            changeSearch('[Modeling]=assigned assignedto=[John]')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.union).toBe('and')
          })
          it('or', () => {
            changeSearch('+([Modeling]=assigned assignedto=[John])')
            wrapper.vm.setFiltersFromCurrentQuery()
            expect(wrapper.vm.union).toBe('or')
          })
        })
      })

      describe('Task type filters', () => {
        it('add', () => {
          expect(wrapper.vm.taskTypeFilters.values).toHaveLength(0)
          wrapper.vm.addTaskTypeFilter()
          expect(wrapper.vm.taskTypeFilters.values).toStrictEqual([
            {
              id: 'task-type-1',
              localId: wrapper.vm.taskTypeFilters.values[0].localId,
              operator: '=',
              values: ['task-status-1']
            }
          ])
          wrapper.vm.addTaskTypeFilter()
          expect(wrapper.vm.taskTypeFilters.values).toHaveLength(2)
        })
        it('remove', () => {
          wrapper.vm.addTaskTypeFilter()
          wrapper.vm.addTaskTypeFilter()
          const filter = wrapper.vm.addTaskTypeFilter()
          wrapper.vm.removeTaskTypeFilter(filter)
          expect(wrapper.vm.taskTypeFilters.values).toHaveLength(2)
        })
      })

      describe('descriptors', () => {
        it('add', () => {
          expect(wrapper.vm.taskTypeFilters.values).toHaveLength(0)
          wrapper.vm.addDescriptorFilter()
          expect(wrapper.vm.metadataDescriptorFilters.values).toStrictEqual([
            {
              id: 'descriptor-1',
              localId: wrapper.vm.metadataDescriptorFilters.values[0].localId,
              operator: '=',
              values: ['easy'],
              is_checklist: false
            }
          ])
          wrapper.vm.addDescriptorFilter()
          expect(wrapper.vm.metadataDescriptorFilters.values).toHaveLength(2)
        })
        it('remove', () => {
          wrapper.vm.addDescriptorFilter()
          wrapper.vm.addDescriptorFilter()
          const filter = wrapper.vm.addDescriptorFilter()
          wrapper.vm.removeDescriptorFilter(filter)
          expect(wrapper.vm.metadataDescriptorFilters.values).toHaveLength(2)
        })
        it('options', () => {
          const option = wrapper.vm.getDescriptorChoiceOptions('descriptor-1')
          expect(option).toStrictEqual([
            { label: 'easy', value: 'easy' },
            { label: 'hard', value: 'hard' }
          ])
        })
      })
    })
  })
})
