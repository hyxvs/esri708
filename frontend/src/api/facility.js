import api from './index'

export const facilityApi = {
  getList(params = {}) {
    return api.get('/facility', { params })
  },

  getById(id) {
    return api.get(`/facility/${id}`)
  },

  create(data) {
    return api.post('/facility', data)
  },

  update(id, data) {
    return api.put(`/facility/${id}`, data)
  },

  delete(id) {
    return api.delete(`/facility/${id}`)
  },

  getWithin(lng, lat, radius) {
    return api.get('/facility/spatial/within', {
      params: { lng, lat, radius }
    })
  },

  getTypeStatistics() {
    return api.get('/facility/statistics/type')
  }
}
