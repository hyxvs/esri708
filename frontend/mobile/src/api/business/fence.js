import coreApi from '../core'

export const fenceApi = {
  getList(params) {
    return coreApi.get('/fences', { params })
  },
  
  getByElderly(elderlyId) {
    return coreApi.get('/fences', { params: { elderly_id: elderlyId } })
  },
  
  getById(id) {
    return coreApi.get(`/fences/${id}`)
  }
}

export default fenceApi