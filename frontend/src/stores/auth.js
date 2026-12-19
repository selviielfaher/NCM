import { defineStore } from 'pinia'
import authService from '@/services/auth.service'

const safeParse = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: safeParse('ncm_user', null),
    accessToken: localStorage.getItem('ncm_access_token') || null,
    refreshToken: localStorage.getItem('ncm_refresh_token') || null,
    permissions: safeParse('ncm_permissions', []),
    loading: false,
  }),

  getters: {
    isAuthenticated: state => Boolean(state.accessToken && state.user),
    primaryRoleName: state => state.user?.roles?.[0]?.name || 'Pengguna',
    can: state => permission => {
      if (!permission)
        return true

      const perms = state.permissions || []
      if (perms.includes('*'))
        return true

      if (Array.isArray(permission))
        return permission.some(p => perms.includes(p))

      if (perms.includes(permission))
        return true

      const parts = String(permission).split(':')
      if (parts.length >= 2 && perms.includes(`${parts[0]}:*`))
        return true
      if (parts.length === 3 && perms.includes(`${parts[0]}:${parts[1]}:*`))
        return true

      return false
    },
  },

  actions: {
    setSession({ user, accessToken, refreshToken, permissions }) {
      if (user !== undefined) {
        this.user = user
        localStorage.setItem('ncm_user', JSON.stringify(user))
      }
      if (accessToken !== undefined) {
        this.accessToken = accessToken
        localStorage.setItem('ncm_access_token', accessToken)
      }
      if (refreshToken !== undefined) {
        this.refreshToken = refreshToken
        localStorage.setItem('ncm_refresh_token', refreshToken)
      }
      if (permissions !== undefined) {
        this.permissions = permissions
        localStorage.setItem('ncm_permissions', JSON.stringify(permissions))
      }
    },

    clearSession() {
      this.user = null
      this.accessToken = null
      this.refreshToken = null
      this.permissions = []
      localStorage.removeItem('ncm_access_token')
      localStorage.removeItem('ncm_refresh_token')
      localStorage.removeItem('ncm_user')
      localStorage.removeItem('ncm_permissions')
    },

    async login(credentials) {
      this.loading = true
      try {
        const res = await authService.login(credentials)
        const data = res.data
        this.setSession({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          permissions: data.permissions || data.user?.permissions || [],
        })

        return data
      } finally {
        this.loading = false
      }
    },

    async fetchMe() {
      const res = await authService.getMe()
      const user = res.data
      this.setSession({
        user,
        permissions: user.permissions || [],
      })

      return user
    },

    async updateProfile(payload) {
      this.loading = true
      try {
        const res = await authService.updateMe(payload)
        const user = res.data
        this.setSession({
          user,
          permissions: user.permissions || this.permissions,
        })

        return user
      } finally {
        this.loading = false
      }
    },

    async changePassword(payload) {
      this.loading = true
      try {
        return await authService.changePassword(payload)
      } finally {
        this.loading = false
      }
    },

    async logout() {
      try {
        if (this.accessToken)
          await authService.logout(this.refreshToken)
      } catch {
        // Tetap bersihkan sesi lokal meskipun request logout gagal
      } finally {
        this.clearSession()
      }
    },
  },
})
