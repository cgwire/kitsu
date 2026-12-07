import { onScopeDispose, ref } from 'vue'

const PORTRAIT_QUERY = '(max-width: 768px)'
// a landscape phone is wider than 768px, up to 932px for the large ones:
// its short height tells it apart from a tablet
const LANDSCAPE_QUERY = '(max-height: 500px) and (orientation: landscape)'
// phones and tablets: the width the side panels become drawers at
const TABLET_QUERY = '(max-width: 1024px)'

export const usePhoneLayout = () => {
  const isPhone = ref(false)
  const isPhoneLandscape = ref(false)
  // what the styles written for 768px and less follow
  const isPhoneWidth = ref(false)
  // what the styles written for 1024px and less follow
  const isTabletWidth = ref(false)

  const portraitQuery = globalThis.matchMedia?.(PORTRAIT_QUERY)
  const landscapeQuery = globalThis.matchMedia?.(LANDSCAPE_QUERY)
  const tabletQuery = globalThis.matchMedia?.(TABLET_QUERY)

  const update = () => {
    isPhoneLandscape.value = Boolean(landscapeQuery?.matches)
    isPhoneWidth.value = Boolean(portraitQuery?.matches)
    isPhone.value = isPhoneWidth.value || isPhoneLandscape.value
    isTabletWidth.value = Boolean(tabletQuery?.matches)
  }

  update()
  portraitQuery?.addEventListener?.('change', update)
  landscapeQuery?.addEventListener?.('change', update)
  tabletQuery?.addEventListener?.('change', update)

  onScopeDispose(() => {
    portraitQuery?.removeEventListener?.('change', update)
    landscapeQuery?.removeEventListener?.('change', update)
    tabletQuery?.removeEventListener?.('change', update)
  })

  return { isPhone, isPhoneLandscape, isPhoneWidth, isTabletWidth }
}
