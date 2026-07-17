import api from './index'

export const adminApi = {
  getTableSchema: (table) => {
    return api.get(`/admin/${table}/schema`)
  },

  getTableData: (table, params = {}) => {
    return api.get(`/admin/${table}`, { params })
  },

  getSingleData: (table, id) => {
    return api.get(`/admin/${table}/${id}`)
  },

  addData: (table, data) => {
    return api.post(`/admin/${table}`, data)
  },

  updateData: (table, id, data) => {
    return api.put(`/admin/${table}/${id}`, data)
  },

  deleteData: (table, id) => {
    return api.delete(`/admin/${table}/${id}`)
  }
}
