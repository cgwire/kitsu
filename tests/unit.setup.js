// Node specs never mount: they skip loading Vue Test Utils.
if (typeof document !== 'undefined') {
  // jsdom matches media queries against a fixed 1024x768 screen, the
  // tablet width of usePhoneLayout: specs render the desktop layout, and
  // stub matchMedia where they test the phone or tablet one.
  delete window.matchMedia

  const { config, enableAutoUnmount } = await import('@vue/test-utils')

  // A component left mounted renders again in the later tests of its file, each
  // time they change a store or a ref it reads.
  enableAutoUnmount(afterEach)

  config.global.mocks = {
    $t: tKey => tKey // just return translation key
  }

  // v-focus only exists on the real app built by main.js, which the specs
  // never load: mirror it here so mounted components resolve it instead of
  // logging a warning.
  config.global.directives = {
    focus: {
      mounted(el, binding) {
        el.focus(binding.value)
      }
    }
  }
}

// A page starts its onboarding tour when it mounts, which loads driver.js
// and takes the clicks of the page. The specs of the tours unmock it.
vi.mock('@/composables/tour', () => ({
  useCurrentTour: vi.fn(),
  useTour: vi.fn()
}))
