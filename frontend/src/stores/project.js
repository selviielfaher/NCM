import { defineStore } from 'pinia'
import projectService from '@/services/project.service'

export const useProjectStore = defineStore('project', {
  state: () => ({
    projects: [],
    projectsMeta: { page: 1, limit: 20, total: 0 },
    selectedProject: null,
    boqItems: [],
    milestones: [],
    tasks: [],
    tasksMeta: { page: 1, limit: 50, total: 0 },
    workReports: [],
    bastList: [],
    loading: false,
  }),

  actions: {
    async fetchProjects(params = {}) {
      this.loading = true
      try {
        const res = await projectService.getProjects(params)
        this.projects = res.data || []
        this.projectsMeta = res.meta || { page: 1, limit: 20, total: this.projects.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchProjectDetail(id) {
      this.loading = true
      try {
        const res = await projectService.getProjectById(id)
        this.selectedProject = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchBoq(projectId) {
      const res = await projectService.getBoq(projectId)
      this.boqItems = res.data || []
      return this.boqItems
    },

    async fetchMilestones(projectId) {
      const res = await projectService.getMilestones(projectId)
      this.milestones = res.data || []
      return this.milestones
    },

    async fetchTasks(params = {}) {
      this.loading = true
      try {
        const res = await projectService.getTasks(params)
        this.tasks = res.data || []
        this.tasksMeta = res.meta || { page: 1, limit: 50, total: this.tasks.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchWorkReports(projectId) {
      const res = await projectService.getWorkReports(projectId)
      this.workReports = res.data || []
      return this.workReports
    },

    async fetchBast(projectId) {
      const res = await projectService.getBast(projectId)
      this.bastList = res.data || []
      return this.bastList
    },
  },
})
