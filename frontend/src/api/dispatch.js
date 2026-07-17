import api from './index'

export const dispatchApi = {
  getList(params = {}) {
    return api.get('/dispatch', { params })
  },

  getById(id) {
    return api.get(`/dispatch/${id}`)
  },

  updateStatus(id, status, notes) {
    return api.put(`/dispatch/${id}/status`, { status, notes })
  },

  optimize(emergencyId, maxDistance) {
    return api.post('/dispatch/optimize', {
      emergency_id: emergencyId,
      max_distance: maxDistance
    })
  },

  getSummary() {
    return api.get('/dispatch/statistics/summary')
  },

  // 智能派单
  smartDispatch(emergencyId) {
    return api.post('/dispatch/smart-dispatch', {
      emergency_id: emergencyId
    })
  },

  // 派单效果分析
  getAnalytics() {
    return api.get('/dispatch/analytics')
  }
}
