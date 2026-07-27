import coreApi from '../core'

export const dispatchApi = {
  getList(params) {
    return coreApi.get('/dispatch', { params })
  },
  
  getById(id) {
    return coreApi.get(`/dispatch/${id}`)
  },
  
  getAnalytics() {
    return coreApi.get('/dispatch/analytics')
  },
  
  getStatistics() {
    return coreApi.get('/dispatch/statistics/summary')
  },
  
  updateStatus(id, data) {
    return coreApi.put(`/dispatch/${id}/status`, data)
  }
}

export default dispatchApi