import { store } from '@/plugins/2.pinia'
import { useAuthStore } from '@/stores/auth'

export const setupGuards = router => {
  router.beforeEach(to => {
    if (to.meta.public)
      return

    const authStore = useAuthStore(store)
    const isLoggedIn = authStore.isAuthenticated

    if (to.meta.unauthenticatedOnly) {
      if (isLoggedIn)
        return '/'

      return undefined
    }

    if (!isLoggedIn) {
      return {
        name: 'login',
        query: {
          ...to.query,
          to: to.fullPath !== '/' ? to.fullPath : undefined,
        },
      }
    }

    const requiredPermission = to.meta?.permission
    if (requiredPermission && !authStore.can(requiredPermission))
      return { name: 'not-authorized' }
  })
}
