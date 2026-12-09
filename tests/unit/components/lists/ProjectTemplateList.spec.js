import { RouterLinkStub, shallowMount } from '@vue/test-utils'

import ProjectTemplateList from '@/components/lists/ProjectTemplateList.vue'
import CardsLoadingSkeleton from '@/components/widgets/CardsLoadingSkeleton.vue'

const entries = [
  {
    id: 't1',
    name: 'Series',
    description: 'A TV show',
    production_type: 'tvshow',
    production_style: 'motion-design',
    fps: '24',
    ratio: '16:9',
    resolution: '1920x1080',
    task_types: ['tt1', 'tt2', 'tt3'],
    asset_types: ['at1', 'at2'],
    task_statuses: ['ts1'],
    metadata_descriptors: [{ name: 'Difficulty' }]
  },
  { id: 't2', name: 'Short' }
]

const mountList = props =>
  shallowMount(ProjectTemplateList, {
    props: { entries, ...props },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })

describe('ProjectTemplateList', () => {
  test('shows a card for each template, linked to its settings', () => {
    const wrapper = mountList()

    const cards = wrapper.findAll('.template-card')
    expect(cards).toHaveLength(2)
    expect(cards[0].find('.template-name').text()).toBe('Series')
    expect(
      cards[0].findComponent(RouterLinkStub).props('to')
    ).toEqual({
      name: 'project-template-settings',
      params: { template_id: 't1' }
    })
    expect(cards[0].findAll('.tag').map(tag => tag.text())).toEqual([
      'productions.type.tvshow',
      'productions.style.motion_design'
    ])
    expect(cards[0].find('.template-description').text()).toBe('A TV show')
  })

  test('sums up the format and the content of a template', () => {
    const card = mountList().findAll('.template-card')[0]

    const facts = card
      .findAll('.fact')
      .map(fact => [fact.find('dt').text(), fact.find('dd').text()])
    expect(facts).toEqual([
      ['productions.fields.fps', '24'],
      ['productions.fields.ratio', '16:9'],
      ['productions.fields.resolution', '1920x1080'],
      ['project_templates.tabs.task_types', '3'],
      ['project_templates.tabs.asset_types', '2'],
      ['project_templates.tabs.task_statuses', '1'],
      ['project_templates.tabs.metadata_descriptors', '1']
    ])
  })

  test('shows no empty line for a template without type nor description', () => {
    const card = mountList().findAll('.template-card')[1]

    expect(card.find('.tag').exists()).toBe(false)
    expect(card.find('.template-description').exists()).toBe(false)
    expect(card.findAll('.fact dd').map(value => value.text())).toEqual([
      '-',
      '-',
      '-',
      '0',
      '0',
      '0',
      '0'
    ])
  })

  test('opens the settings of a template from an explicit button', () => {
    const button = mountList()
      .findAll('.template-card')[0]
      .findAllComponents(RouterLinkStub)
      .find(link => link.classes('edit-template'))

    expect(button.text()).toBe('project_templates.edit_template')
    expect(button.props('to')).toEqual({
      name: 'project-template-settings',
      params: { template_id: 't1' }
    })
  })

  // the settings page edits the name and the description: no edit button
  test('sends the delete of a template, and offers no edit button', async () => {
    const wrapper = mountList()
    const card = wrapper.findAll('.template-card')[1]

    await card.find('[data-test="button-delete"]').trigger('click')

    expect(wrapper.emitted('delete-clicked')).toEqual([[entries[1]]])
    expect(card.find('[data-test="button-edit"]').exists()).toBe(false)
  })

  test('shows skeleton cards while it loads', () => {
    const wrapper = mountList({ isLoading: true })

    expect(wrapper.findComponent(CardsLoadingSkeleton).exists()).toBe(true)
    expect(wrapper.find('.template-card').exists()).toBe(false)
  })

  test('tells a loading error', () => {
    const wrapper = mountList({ isError: true })

    expect(wrapper.find('.error').exists()).toBe(true)
  })
})
