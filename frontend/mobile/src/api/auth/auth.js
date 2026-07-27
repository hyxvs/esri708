import api from '../core'

export const authApi = {
  async login(username, password) {
    const response = await api.post('/auth/login', { username, password })
    return response
  },
  async logout() {
    await api.post('/auth/logout')
  },
  async getProfile() {
    const response = await api.get('/auth/profile')
    return response
  }
}
