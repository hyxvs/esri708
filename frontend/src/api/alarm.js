import api from './index'

export const alarmApi = {
  getList(params = {}) {
    return api.get('/alarm', { params })
  },

  getById(id) {
    return api.get(`/alarm/${id}`)
  },

  create(data) {
    return api.post('/alarm', data)
  },

  getRecent(params = { limit: 5 }) {
    return api.get('/alarm/recent', { params })
  },

  getSummary() {
    return api.get('/alarm/statistics/summary')
  },

  getByType() {
    return api.get('/alarm/statistics/type')
  },

  getHourly() {
    return api.get('/alarm/statistics/hourly')
  }
}
