import api from '@/utils/api'

export const authService = {
  login(payload) {
    return api.post('/auth/login', payload).then(res => res.data)
  },
  refresh(refreshToken) {
    return api.post('/auth/refresh', { refreshToken }).then(res => res.data)
  },
  logout(refreshToken) {
    return api.post('/auth/logout', { refreshToken }).then(res => res.data)
  },
  getMe() {
    return api.get('/auth/me').then(res => res.data)
  },
  updateMe(payload) {
    return api.put('/auth/me', payload).then(res => res.data)
  },
  changePassword(payload) {
    return api.patch('/auth/change-password', payload).then(res => res.data)
  },
}

export default authService
