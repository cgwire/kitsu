import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'

import GridLoadingSkeleton from '@/components/widgets/GridLoadingSkeleton.vue'
import ListLoadingSkeleton from '@/components/widgets/ListLoadingSkeleton.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

// jsdom lays nothing out: the header cells take their width from the test.
const mockLayout = () =>
  vi
    .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
    .mockImplementation(function () {
      return Number(this.dataset.width || 0)
    })

// The skeleton reads the header once it is mounted, then draws again.
const mountList = async ({ widths = [], shapes = [], props = {} } = {}) => {
  const wrapper = mount(
    {
      components: { TableInfo },
      template: `
        <div class="data-list">
          <div class="datatable-wrapper">
            <table>
              <thead>
                <tr>
                  <th :data-skeleton="shapes[index]" :data-width="width" :key="index" v-for="(width, index) in widths"></th>
                </tr>
              </thead>
            </table>
          </div>
          <table-info is-loading v-bind="props" />
        </div>`,
      data: () => ({ props, shapes, widths })
    },
    { attachTo: document.body }
  )
  await flushPromises()
  return wrapper
}

const columnWidths = row =>
  row.findAll('.skeleton-column').map(column => column.element.style.width)

describe('widgets/ListLoadingSkeleton', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  test('draws one column per header cell of its list, as wide', async () => {
    mockLayout()
    const wrapper = await mountList({ widths: [200, 80, 120], props: { rows: 3 } })

    const rows = wrapper.findAll('.skeleton-row')
    expect(rows).toHaveLength(3)
    rows.forEach(row =>
      expect(columnWidths(row)).toEqual(['200px', '80px', '120px'])
    )
    expect(wrapper.find('.skeleton-block.name').exists()).toBe(false)
  })

  test('puts its thumbnail in the first column only', async () => {
    mockLayout()
    const wrapper = await mountList({ widths: [200, 80] })

    const columns = wrapper.find('.skeleton-row').findAll('.skeleton-column')
    expect(columns[0].find('.thumbnail').exists()).toBe(true)
    expect(columns[1].find('.thumbnail').exists()).toBe(false)
  })

  // The header of an entity list has no task type column while it loads.
  test('adds the task type columns before the actions', async () => {
    mockLayout()
    const wrapper = await mountList({
      widths: [200, 80, 60],
      props: { bigCells: true, cells: 2 }
    })

    const columns = wrapper.find('.skeleton-row').findAll('.skeleton-column')
    expect(columns.map(column => column.classes('big'))).toEqual([
      false,
      false,
      true,
      true,
      false
    ])
  })

  // A header cell names what its column holds: a text bar says nothing of
  // a tag or of a picture.
  test('draws the shape its header cell asks for', async () => {
    mockLayout()
    const wrapper = await mountList({
      widths: [200, 63, 120, 140, 60],
      shapes: [undefined, 'thumbnail', 'task-type', 'status', 'color'],
      props: { rows: 1 }
    })

    const blocks = wrapper
      .findAll('.skeleton-column')
      .map(column => column.findAll('.skeleton-block').at(-1))
    expect(blocks.map(block => block.classes().sort())).toEqual([
      ['bar', 'skeleton-block'],
      ['bar', 'is-thumbnail', 'skeleton-block'],
      ['bar', 'is-task-type', 'skeleton-block'],
      ['bar', 'is-status', 'skeleton-block'],
      ['bar', 'is-color', 'skeleton-block']
    ])
    // the stylesheet sizes a picture, a tag and a dot, a type keeps a varied
    // length
    expect(blocks.map(block => Boolean(block.element.style.width))).toEqual([
      true,
      false,
      true,
      false,
      false
    ])
  })

  // The columns of the task types of a stats list come with its stats.
  test('adds columns of the shape asked for, as wide as its like', async () => {
    mockLayout()
    const wrapper = await mountList({
      widths: [150, 170, 300],
      shapes: ['name-count', 'stats', 'none'],
      props: {
        cells: 2,
        extraShape: 'stats',
        rows: 1,
        withThumbnail: false
      }
    })

    const columns = wrapper.findAll('.skeleton-column')
    expect(columnWidths(wrapper.find('.skeleton-row'))).toEqual([
      '150px',
      '170px',
      '170px',
      '170px',
      '300px'
    ])
    expect(
      columns
        .slice(0, 4)
        .map(column => column.find('.skeleton-block').classes()[2])
    ).toEqual(['is-name-count', 'is-stats', 'is-stats', 'is-stats'])
    // nothing stands in an empty column
    expect(columns[4].find('.skeleton-block').exists()).toBe(false)
  })

  test('keeps its own columns when no header is in view', async () => {
    const wrapper = await mountList({ widths: [200, 80], props: { cells: 4 } })

    expect(wrapper.find('.skeleton-column').exists()).toBe(false)
    const row = wrapper.find('.skeleton-row')
    expect(row.find('.skeleton-block.name').exists()).toBe(true)
    expect(row.findAll('.skeleton-block.cell')).toHaveLength(4)
  })

  test('is hidden from screen readers', () => {
    const wrapper = mount(ListLoadingSkeleton)
    expect(wrapper.attributes('aria-hidden')).toBe('true')
  })
})

describe('widgets/GridLoadingSkeleton', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  test('draws one chip per period column of its grid', async () => {
    mockLayout()
    const wrapper = await mountList({
      widths: [220, 40, 40, 40],
      props: { variant: 'grid' }
    })

    const row = wrapper.findComponent(GridLoadingSkeleton).find('.skeleton-row')
    expect(columnWidths(row)).toEqual(['220px', '40px', '40px', '40px'])
    expect(row.findAll('.skeleton-block.daytime')).toHaveLength(3)
    expect(row.findAll('.skeleton-block.avatar')).toHaveLength(1)
  })

  test('keeps a week of chips when no header is in view', () => {
    const wrapper = mount(GridLoadingSkeleton)
    const row = wrapper.find('.skeleton-row')
    expect(row.find('.skeleton-column').exists()).toBe(false)
    expect(row.findAll('.skeleton-block.daytime')).toHaveLength(7)
  })
})
