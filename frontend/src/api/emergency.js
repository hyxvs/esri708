import api from './index'

export const emergencyApi = {
  getList(params = {}) {
    return api.get('/emergency', { params })
  },

  getById(id) {
    return api.get(`/emergency/${id}`)
  },

  create(data) {
    return api.post('/emergency', data)
  },

  update(id, data) {
    return api.put(`/emergency/${id}`, data)
  },

  delete(id) {
    return api.delete(`/emergency/${id}`)
  },

  updateStatus(id, status, assignTo) {
    return api.put(`/emergency/${id}/status`, { status, assign_to: assignTo })
  },

  assign(id, staffId) {
    return api.post(`/emergency/${id}/assign`, { staff_id: staffId })
  },

  getSummary() {
    return api.get('/emergency/statistics/summary')
  }
}
