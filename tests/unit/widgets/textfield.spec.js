import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import TextField from '@/components/widgets/TextField.vue'

// A page holding the value with v-model, through toModel when it clamps the
// value typed
const mountNumberField = (toModel = value => value) => {
  const wrapper = mount(TextField, {
    props: {
      type: 'number',
      modelValue: null,
      'onUpdate:modelValue': value =>
        wrapper.setProps({ modelValue: toModel(value) })
    }
  })
  return wrapper
}

// Types into a number field key by key the way a browser does: the field
// keeps the text typed, which reads as an empty value while it is no number
// yet ("2."), and a value the page writes replaces that text.
const typeKeys = async (wrapper, keys) => {
  const field = wrapper.find('input').element
  const { get, set } = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )
  let text = get.call(field)
  let written
  Object.defineProperty(field, 'value', {
    configurable: true,
    get: () => get.call(field),
    set: value => {
      written = String(value)
      set.call(field, value)
    }
  })
  for (const key of keys) {
    text += key
    set.call(field, text)
    written = null
    field.dispatchEvent(new Event('input'))
    await nextTick()
    if (written !== null) text = written
  }
  delete field.value
  return text
}

const typedValues = wrapper =>
  wrapper.emitted('update:model-value').map(([value]) => value)

describe('TextField', () => {
  describe('enter key', () => {
    const mountField = () =>
      mount(TextField, { props: { modelValue: 'wip' } })

    it('emits enter for a key pressed in the field', async () => {
      const wrapper = mountField()
      const input = wrapper.find('input')

      await input.trigger('keydown', { key: 'Enter' })
      await input.trigger('keyup', { key: 'Enter' })

      expect(wrapper.emitted('enter')).toEqual([['wip']])
    })

    it('emits enter once for a key held in the field', async () => {
      const wrapper = mountField()
      const input = wrapper.find('input')

      await input.trigger('keydown', { key: 'Enter' })
      await input.trigger('keydown', { key: 'Enter', repeat: true })
      await input.trigger('keyup', { key: 'Enter' })

      expect(wrapper.emitted('enter')).toEqual([['wip']])
    })

    // The key that opened a modal comes up in the field the modal focuses.
    it('ignores a key pressed elsewhere', async () => {
      const wrapper = mountField()

      await wrapper.find('input').trigger('keyup', { key: 'Enter' })

      expect(wrapper.emitted('enter')).toBeUndefined()
    })

    it('ignores a key held since elsewhere', async () => {
      const wrapper = mountField()
      const input = wrapper.find('input')

      await input.trigger('keydown', { key: 'Enter', repeat: true })
      await input.trigger('keyup', { key: 'Enter' })

      expect(wrapper.emitted('enter')).toBeUndefined()
    })

    // The Enter that confirms a word typed with an input method belongs to the
    // composition: Chrome flags it with isComposing, Safari with the keyCode
    // 229.
    it('ignores the key that confirms a composition in Chrome', async () => {
      const wrapper = mountField()
      const input = wrapper.find('input')

      await input.trigger('keydown', { key: 'Enter', isComposing: true })
      await input.trigger('keyup', { key: 'Enter' })

      expect(wrapper.emitted('enter')).toBeUndefined()
    })

    it('ignores the key that confirms a composition in Safari', async () => {
      const wrapper = mountField()
      const input = wrapper.find('input')

      await input.trigger('keydown', { key: 'Enter', keyCode: 229 })
      await input.trigger('keyup', { key: 'Enter' })

      expect(wrapper.emitted('enter')).toBeUndefined()
    })
  })

  describe('number', () => {
    // Written back from the number, "2.0" turned into "2": typing 2.05 key
    // by key gave 25.
    it.each([
      ['2.05', [2, null, 2, 2.05]],
      ['0.05', [0, null, 0, 0.05]]
    ])(
      'keeps the zero typed after the decimal point of %s',
      async (keys, values) => {
        const wrapper = mountNumberField()

        expect(await typeKeys(wrapper, keys)).toBe(keys)
        expect(typedValues(wrapper)).toEqual(values)
        expect(wrapper.props('modelValue')).toBe(values[3])
        wrapper.unmount()
      }
    )

    it('drops a leading zero typed', async () => {
      const wrapper = mountNumberField()

      expect(await typeKeys(wrapper, '05')).toBe('5')
      expect(typedValues(wrapper)).toEqual([0, 5])
      wrapper.unmount()
    })

    it('shows the value the page sets in place of the one typed', async () => {
      const wrapper = mountNumberField(value => Math.min(value, 10))

      expect(await typeKeys(wrapper, '12')).toBe('10')
      wrapper.unmount()
    })

    it('clears the field when the page resets the value', async () => {
      const wrapper = mountNumberField()
      await typeKeys(wrapper, '2.0')

      await wrapper.setProps({ modelValue: null })

      expect(wrapper.find('input').element.value).toBe('')
      wrapper.unmount()
    })
  })

  describe('trim', () => {
    // A page holding the name with v-model.trim, the field focused.
    const mountTrimField = modelValue => {
      const wrapper = mount(TextField, {
        attachTo: document.body,
        props: {
          modelValue,
          modelModifiers: { trim: true },
          'onUpdate:modelValue': value => wrapper.setProps({ modelValue: value })
        }
      })
      wrapper.find('input').element.focus()
      return wrapper
    }

    // Each text is what the field holds after a key, as a browser leaves it.
    const editTo = async (wrapper, texts) => {
      const field = wrapper.find('input').element
      for (const text of texts) {
        field.value = text
        field.dispatchEvent(new Event('input'))
        await nextTick()
      }
      return field.value
    }

    it('keeps the space left at the end by a deletion', async () => {
      const wrapper = mountTrimField('Layout 2D')

      expect(await editTo(wrapper, ['Layout 2', 'Layout '])).toBe('Layout ')
      expect(wrapper.props('modelValue')).toBe('Layout')
      expect(await editTo(wrapper, ['Layout 3', 'Layout 3D'])).toBe(
        'Layout 3D'
      )
      wrapper.unmount()
    })

    it('keeps the space left at the start by a deletion', async () => {
      const wrapper = mountTrimField('Layout 2D')

      expect(await editTo(wrapper, [' 2D'])).toBe(' 2D')
      expect(wrapper.props('modelValue')).toBe('2D')
      wrapper.unmount()
    })

    it('shows the value the page sets in place of the one typed', async () => {
      const wrapper = mountTrimField('Layout 2D')
      await editTo(wrapper, ['Layout 2', 'Layout '])

      await wrapper.setProps({ modelValue: 'Other' })

      expect(wrapper.find('input').element.value).toBe('Other')
      wrapper.unmount()
    })

    it('drops the spaces at the ends once the field is left', async () => {
      const wrapper = mountTrimField('Layout 2D')
      const field = wrapper.find('input').element
      await editTo(wrapper, [' 2D'])

      field.dispatchEvent(new Event('change'))

      expect(field.value).toBe('2D')
      expect(wrapper.props('modelValue')).toBe('2D')
      wrapper.unmount()
    })

    // jsdom fires no change when the focus leaves: only the redraw can show
    // the value of the page.
    it('shows the value of the page in a field the focus has left', async () => {
      const wrapper = mountTrimField('Layout 2D')
      const field = wrapper.find('input').element
      await editTo(wrapper, ['Layout 2', 'Layout '])
      field.blur()

      await wrapper.setProps({ errored: true })

      expect(field.value).toBe('Layout')
      wrapper.unmount()
    })

    it('keeps the spaces of a field that does not trim', async () => {
      const wrapper = mount(TextField, { props: { modelValue: 'Layout' } })
      const field = wrapper.find('input').element
      field.value = ' Layout '

      field.dispatchEvent(new Event('change'))

      expect(field.value).toBe(' Layout ')
      wrapper.unmount()
    })
  })

  describe('description', () => {
    it('shows the description under the field and reads it with the field', () => {
      const wrapper = mount(TextField, {
        props: { label: 'Bitrate', description: 'Full-resolution version.' }
      })
      const description = wrapper.find('.help')

      expect(description.text()).toBe('Full-resolution version.')
      expect(wrapper.find('input').attributes('aria-describedby')).toBe(
        description.attributes('id')
      )
      wrapper.unmount()
    })

    it('reads both the description and the error of an errored field', () => {
      const wrapper = mount(TextField, {
        props: {
          description: 'Full-resolution version.',
          errored: true,
          errorText: 'Too high'
        }
      })

      expect(
        wrapper.find('input').attributes('aria-describedby').split(' ')
      ).toEqual([
        wrapper.find('.help').attributes('id'),
        wrapper.find('.error').attributes('id')
      ])
      wrapper.unmount()
    })

    it('describes nothing without a description or an error', () => {
      const wrapper = mount(TextField)

      expect(wrapper.find('.help').exists()).toBe(false)
      expect(
        wrapper.find('input').attributes('aria-describedby')
      ).toBeUndefined()
      wrapper.unmount()
    })
  })

  describe('input class', () => {
    // Most pages start the class with a space, some do not
    it.each([
      ['task-status-name', false, ['input', 'flexrow-item', 'task-status-name']],
      [
        'task-status-name',
        true,
        ['input', 'flexrow-item', 'errored', 'task-status-name']
      ],
      [' is-small', false, ['input', 'flexrow-item', 'is-small']]
    ])(
      'adds "%s" to the classes of the input, errored: %s',
      (inputClass, errored, classes) => {
        const wrapper = mount(TextField, { props: { errored, inputClass } })

        expect(wrapper.find('input').classes()).toEqual(classes)
        wrapper.unmount()
      }
    )
  })
})
