import { store } from '@/plugins/2.pinia'
import { useAuthStore } from '@/stores/auth'

// 👉 Redirects
export const redirects = [
  {
    path: '/',
    name: 'index',
    redirect: to => {
      const authStore = useAuthStore(store)
      if (!authStore.isAuthenticated)
        return { name: 'login', query: to.query }

      return { path: '/dashboard' }
    },
  },
]

export const routes = []
