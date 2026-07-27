import coreApi from '../core'

export const staffApi = {
  getList(params) {
    return coreApi.get('/staff', { params })
  },
  
  getById(id) {
    return coreApi.get(`/staff/${id}`)
  },
  
  updateLocation(id, data) {
    return coreApi.put(`/staff/${id}/location`, data)
  },
  
  getWorkload(id, params) {
    return coreApi.get(`/staff/${id}/workload`, { params })
  },
  
  getStatistics() {
    return coreApi.get('/staff/statistics/department')
  }
}

export default staffApi