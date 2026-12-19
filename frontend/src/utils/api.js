import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1'

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

let isRefreshing = false
let failedQueue = []

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error)
      prom.reject(error)
    else
      prom.resolve(token)
  })
  failedQueue = []
}

const clearStoredSession = () => {
  localStorage.removeItem('ncm_access_token')
  localStorage.removeItem('ncm_refresh_token')
  localStorage.removeItem('ncm_user')
  localStorage.removeItem('ncm_permissions')
}

api.interceptors.request.use(
  config => {
    const token = localStorage.getItem('ncm_access_token')
    if (token)
      config.headers.Authorization = `Bearer ${token}`

    return config
  },
  error => Promise.reject(error),
)

api.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config

    if (
      error.response?.status === 401
      && originalRequest
      && !originalRequest._retry
      && !originalRequest.url?.includes('/auth/login')
      && !originalRequest.url?.includes('/auth/refresh')
    ) {
      const refreshToken = localStorage.getItem('ncm_refresh_token')
      if (!refreshToken) {
        clearStoredSession()
        if (window.location.pathname !== '/login')
          window.location.href = '/login'

        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then(token => {
            originalRequest.headers.Authorization = `Bearer ${token}`

            return api(originalRequest)
          })
          .catch(err => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken })
        const data = res.data?.data || {}

        if (!data.accessToken)
          throw new Error('Access token baru tidak diterima')

        localStorage.setItem('ncm_access_token', data.accessToken)
        if (data.refreshToken)
          localStorage.setItem('ncm_refresh_token', data.refreshToken)
        if (data.user)
          localStorage.setItem('ncm_user', JSON.stringify(data.user))
        if (data.permissions)
          localStorage.setItem('ncm_permissions', JSON.stringify(data.permissions))

        processQueue(null, data.accessToken)
        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`

        return api(originalRequest)
      } catch (refreshErr) {
        processQueue(refreshErr, null)
        clearStoredSession()
        if (window.location.pathname !== '/login')
          window.location.href = '/login'

        return Promise.reject(refreshErr)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  },
)

export { api, API_BASE_URL }
export const $api = api
export default api
