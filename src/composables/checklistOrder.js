import { ref } from 'vue'

import preferences from '@/lib/preferences'

const PREFERENCE = 'comments:checklist-frame-order'

// One choice for every comment on screen: they share the ref.
const isFrameOrder = ref(preferences.getBoolPreference(PREFERENCE, false))

export const useChecklistOrder = () => ({
  isFrameOrder,
  toggleFrameOrder: () => {
    isFrameOrder.value = !isFrameOrder.value
    preferences.setPreference(PREFERENCE, isFrameOrder.value)
  }
})
