import api from './index'

export const elderlyApi = {
  getList(params = {}) {
    return api.get('/elderly', { params })
  },

  getById(id) {
    return api.get(`/elderly/${id}`)
  },

  create(data) {
    return api.post('/elderly', data)
  },

  update(id, data) {
    return api.put(`/elderly/${id}`, data)
  },

  delete(id) {
    return api.delete(`/elderly/${id}`)
  },

  getWithin(lng, lat, radius) {
    return api.get('/elderly/spatial/within', {
      params: { lng, lat, radius }
    })
  },

  getRiskStatistics() {
    return api.get('/elderly/statistics/risk')
  }
}
