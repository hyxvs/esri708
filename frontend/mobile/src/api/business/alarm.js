import api from '../core'

export const alarmApi = {
  getList(params = {}) {
    return api.get('/alarm', { params })
  },
  getDetail(id) {
    return api.get(`/alarm/${id}`)
  },
  getRecent(params = { limit: 5 }) {
    return api.get('/alarm/recent', { params })
  },
  getSummary() {
    return api.get('/alarm/statistics/summary')
  },
  updateStatus(id, status) {
    return api.put(`/alarm/${id}`, { status })
  }
}
