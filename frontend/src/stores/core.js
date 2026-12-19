import { defineStore } from 'pinia'
import coreService from '@/services/core.service'

export const useCoreStore = defineStore('core', {
  state: () => ({
    users: [],
    usersMeta: { page: 1, limit: 20, total: 0 },
    roles: [],
    rolesMeta: { page: 1, limit: 20, total: 0 },
    auditLogs: [],
    auditLogsMeta: { page: 1, limit: 20, total: 0 },
    loading: false,
  }),

  actions: {
    async fetchUsers(params = {}) {
      this.loading = true
      try {
        const res = await coreService.getUsers(params)
        this.users = res.data || []
        this.usersMeta = res.meta || { page: 1, limit: 20, total: this.users.length }

        return res
      } finally {
        this.loading = false
      }
    },

    async createUser(payload) {
      return coreService.createUser(payload)
    },

    async updateUser(id, payload) {
      return coreService.updateUser(id, payload)
    },

    async deleteUser(id) {
      return coreService.deleteUser(id)
    },

    async fetchRoles(params = {}) {
      this.loading = true
      try {
        const res = await coreService.getRoles(params)
        this.roles = res.data || []
        this.rolesMeta = res.meta || { page: 1, limit: 20, total: this.roles.length }

        return res
      } finally {
        this.loading = false
      }
    },

    async createRole(payload) {
      return coreService.createRole(payload)
    },

    async updateRole(id, payload) {
      return coreService.updateRole(id, payload)
    },

    async deleteRole(id) {
      return coreService.deleteRole(id)
    },

    async fetchAuditLogs(params = {}) {
      this.loading = true
      try {
        const res = await coreService.getAuditLogs(params)
        this.auditLogs = res.data || []
        this.auditLogsMeta = res.meta || { page: 1, limit: 20, total: this.auditLogs.length }

        return res
      } finally {
        this.loading = false
      }
    },
  },
})
