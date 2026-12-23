import { shallowMount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import PlaylistedEntity from '@/components/players/players/PlaylistedEntity.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import LightEntityThumbnail from '@/components/widgets/LightEntityThumbnail.vue'

const taskTypes = [
  { id: 'tt-anim', name: 'Animation', priority: 1 },
  { id: 'tt-compo', name: 'Compositing', priority: 2 }
]

const entity = {
  id: 's1',
  name: 'SH01',
  parent_name: 'SQ01',
  preview_file_id: 'pf-anim',
  preview_files: {
    'tt-anim': [{ id: 'pf-anim', revision: 1 }],
    'tt-compo': [
      { id: 'pf-compo-2', revision: 2 },
      { id: 'pf-compo-1', revision: 1 }
    ]
  }
}

// Another entry of the shot holds its latest compositing revision.
const mountEntity = ({
  attachTo,
  canChangeVersion = true,
  status = null
} = {}) => {
  const store = createStore({
    getters: {
      currentProduction: () => ({ id: 'production-1' }),
      clientAccess: () => ({
        isPlaylistVersionChangeAllowed: canChangeVersion
      }),
      isCurrentUserManager: () => true,
      isCurrentUserSupervisor: () => false,
      playlistEntryMap: () => new Map([['s1-pf-compo-2', {}]]),
      taskMap: () => new Map([['task-1', { task_status_id: 'status-1' }]]),
      taskStatusMap: () => new Map(status ? [['status-1', status]] : []),
      taskTypeMap: () => new Map(taskTypes.map(t => [t.id, t]))
    }
  })
  return shallowMount(PlaylistedEntity, {
    attachTo,
    props: { entity: { ...entity, preview_file_task_id: 'task-1' } },
    global: { plugins: [store] }
  })
}

describe('PlaylistedEntity.vue', () => {
  it('locks the task type and revision combos without the right to change versions', async () => {
    const wrapper = mountEntity({ canChangeVersion: false })
    await nextTick()
    const combos = wrapper.findAllComponents(Combobox)
    expect(combos).toHaveLength(2)
    expect(combos.map(combo => combo.props('disabled'))).toEqual([true, true])
    expect(
      mountEntity()
        .findAllComponents(Combobox)
        .map(combo => combo.props('disabled'))
    ).toEqual([false, false])
  })

  // The players draw the status their own way from its color.
  it('hands the color of the task status to its title', () => {
    const title = mountEntity({
      status: { name: 'Retake', color: '#ff3860' }
    }).find('.entity-title')
    expect(title.classes()).toContain('with-status')
    expect(title.element.style.getPropertyValue('--status-color')).toBe(
      '#ff3860'
    )
    expect(title.attributes('title')).toBe('Retake')

    expect(mountEntity().find('.entity-title').classes()).not.toContain(
      'with-status'
    )
  })

  // The area between two entities shows where the dragged one will land.
  it('marks its drop area while an entity is dragged over it', async () => {
    const wrapper = mountEntity()
    const dropArea = wrapper.find('.drop-area')
    expect(dropArea.classes()).not.toContain('is-over')

    await dropArea.trigger('dragover')
    expect(dropArea.classes()).toContain('is-over')

    await dropArea.trigger('dragleave')
    expect(dropArea.classes()).not.toContain('is-over')

    await dropArea.trigger('dragover')
    await dropArea.trigger('drop', { dataTransfer: { getData: () => 's2' } })
    expect(dropArea.classes()).not.toContain('is-over')
  })

  // A fast drag leaves an area without its dragleave: the mark would stay.
  it.each(['dragover', 'dragend', 'drop'])(
    'unmarks its drop area on a %s elsewhere in the page',
    async type => {
      const wrapper = mountEntity()
      const dropArea = wrapper.find('.drop-area')
      await dropArea.trigger('dragover')

      document.body.dispatchEvent(new Event(type, { bubbles: true }))
      await nextTick()
      expect(dropArea.classes()).not.toContain('is-over')
      wrapper.unmount()
    }
  )

  it('keeps its drop area marked while the drag stays over it', async () => {
    const wrapper = mountEntity({ attachTo: document.body })
    const dropArea = wrapper.find('.drop-area')
    await dropArea.trigger('dragover')
    await dropArea.trigger('dragover')
    expect(dropArea.classes()).toContain('is-over')
    wrapper.unmount()
  })

  // Like the revision files of the task panel, a sound shows its extension.
  it('asks the thumbnail for the extension of a file', () => {
    const thumbnail = mountEntity().findComponent(LightEntityThumbnail)
    expect(thumbnail.props('withExtension')).toBe(true)
  })

  // The playlist would hold the same revision of the shot twice.
  it('switches to a revision no other entry of the shot holds', async () => {
    const wrapper = mountEntity()
    await nextTick()

    wrapper
      .findAllComponents(Combobox)[0]
      .vm.$emit('update:modelValue', 'tt-compo')
    await nextTick()

    const [{ previewFile }] = wrapper.emitted('preview-changed').at(-1)
    expect(previewFile.id).toBe('pf-compo-1')
  })

  // An entry without preview drags its unset id as a string, while the
  // shots dragged from the addition panel carry none.
  it.each([
    ['an entry without preview', 'null', null],
    ['an entry whose row has no preview key', 'undefined', undefined],
    ['a shot from the addition panel', '', '']
  ])('reads the preview of %s dropped on it', (_, dragged, expected) => {
    const wrapper = mountEntity()
    const data = { entityId: 's2', previewFileId: dragged }

    wrapper.find('.drop-area').trigger('drop', {
      dataTransfer: { getData: key => data[key] }
    })

    const [{ after }] = wrapper.emitted('entity-dropped')[0]
    expect(after).toEqual({ entity_id: 's2', preview_file_id: expected })
  })
})
