import coreApi from '../core'

export const familyApi = {
  getList(params) {
    return coreApi.get('/family-members', { params })
  },
  
  getByElderly(elderlyId) {
    return coreApi.get('/family-members', { params: { elderly_id: elderlyId } })
  },
  
  getById(id) {
    return coreApi.get(`/family-members/${id}`)
  }
}

export default familyApi