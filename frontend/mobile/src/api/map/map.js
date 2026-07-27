import api from '../core'

export const mapApi = {
  getBoundaries() {
    return api.get('/map/boundaries')
  },
  getCommunities() {
    return api.get('/map/communities')
  },
  getHospitals() {
    return api.get('/map/hospitals')
  },
  getAllLayers() {
    return api.get('/map/all-layers')
  },
  getBuffer(lng, lat, radius, layer) {
    return api.get('/map/buffer', {
      params: { lng, lat, radius, layer }
    })
  },
  search(query, limit = 10) {
    return api.get('/map/search', {
      params: { q: query, limit }
    })
  }
}
