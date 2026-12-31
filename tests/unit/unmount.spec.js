import { mount } from '@vue/test-utils'
import { onUnmounted } from 'vue'

describe('component left mounted by a test', () => {
  test('is unmounted at the end of the test', () => {
    const onUnmount = vi.fn()
    mount({
      setup() {
        onUnmounted(onUnmount)
        return () => null
      }
    })

    onTestFinished(() => expect(onUnmount).toHaveBeenCalledTimes(1))
    expect(onUnmount).not.toHaveBeenCalled()
  })
})
