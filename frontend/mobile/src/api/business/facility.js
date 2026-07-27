import coreApi from '../core'

export const facilityApi = {
  getList(params) {
    return coreApi.get('/facility', { params })
  },
  
  getById(id) {
    return coreApi.get(`/facility/${id}`)
  },
  
  getNearby(params) {
    return coreApi.get('/facility/spatial/within', { params })
  },
  
  getStatistics() {
    return coreApi.get('/facility/statistics/type')
  }
}

export default facilityApi