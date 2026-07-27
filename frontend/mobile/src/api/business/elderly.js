import api from '../core'

export const elderlyApi = {
  getList(params = {}) {
    return api.get('/elderly', { params })
  },
  getDetail(id) {
    return api.get(`/elderly/${id}`)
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
