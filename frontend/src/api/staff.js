import api from './index'

export const staffApi = {
  getList(params = {}) {
    return api.get('/staff', { params })
  },

  getById(id) {
    return api.get(`/staff/${id}`)
  },

  create(data) {
    return api.post('/staff', data)
  },

  update(id, data) {
    return api.put(`/staff/${id}`, data)
  },

  delete(id) {
    return api.delete(`/staff/${id}`)
  },

  updateLocation(id, lng, lat) {
    return api.put(`/staff/${id}/location`, { lng, lat })
  },

  getWorkload(id, startDate, endDate) {
    return api.get(`/staff/${id}/workload`, {
      params: { start_date: startDate, end_date: endDate }
    })
  },

  getDepartmentStatistics() {
    return api.get('/staff/statistics/department')
  }
}
