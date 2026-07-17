import api from './index'

export const mapApi = {
  getBoundaries() {
    return api.get('/map/boundaries')
  },

  getCommunities() {
    return api.get('/map/communities')
  },

  getRoads() {
    return api.get('/map/roads')
  },

  getHospitals() {
    return api.get('/map/hospitals')
  },

  getParks() {
    return api.get('/map/parks')
  },

  getAllLayers() {
    return api.get('/map/all-layers')
  },

  getBuffer(lng, lat, radius, layer) {
    return api.get('/map/buffer', {
      params: { lng, lat, radius, layer }
    })
  },

  getIsochrone(params) {
    return api.get('/map/isochrone', {
      params: params
    })
  },

  getIsochroneCoverage(params) {
    return api.get('/map/isochrone-coverage', {
      params: params
    })
  },

  search(query, limit = 10) {
    return api.get('/map/search', {
      params: { q: query, limit }
    })
  },

  getHotspot(startDate, endDate, radius = 1000) {
    return api.get('/map/hotspot', {
      params: { startDate, endDate, radius }
    })
  },

  getHeatmapGrid() {
    return api.get('/map/heatmap-grid')
  }
}
