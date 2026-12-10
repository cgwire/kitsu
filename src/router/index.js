import { createRouter, createWebHistory } from 'vue-router'

import { checkClientAccess, checkRoleAccess, routes } from '@/router/routes'

const loadSavedScrollPosition = (to, from, savedPosition) => {
  if (savedPosition) {
    return savedPosition
  }
  return { left: 0, top: 0 }
}

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: loadSavedScrollPosition,
  routes
})

router.beforeEach(checkRoleAccess)
router.beforeEach(checkClientAccess)

export default router
