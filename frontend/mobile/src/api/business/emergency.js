import coreApi from '../core'

export const emergencyApi = {
  getList(params) {
    return coreApi.get('/emergency', { params })
  },
  
  getById(id) {
    return coreApi.get(`/emergency/${id}`)
  },
  
  create(data) {
    return coreApi.post('/emergency', data)
  },
  
  updateStatus(id, data) {
    return coreApi.put(`/emergency/${id}/status`, data)
  },
  
  assign(id, data) {
    return coreApi.post(`/emergency/${id}/assign`, data)
  },
  
  getStatistics() {
    return coreApi.get('/emergency/statistics/summary')
  }
}

export default emergencyApi