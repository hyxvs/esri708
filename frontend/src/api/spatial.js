import api from './index'

export const spatialApi = {
  getRegions() {
    return api.get('/spatial/regions')
  },

  getFactors(weights) {
    return api.get('/spatial/factors', { params: { weights: JSON.stringify(weights) } })
  },

  getRiskAssessment(weights) {
    return api.get('/spatial/risk-assessment', { params: { weights: JSON.stringify(weights) } })
  },

  getShortageAnalysis() {
    return api.get('/spatial/shortage-analysis')
  },

  getSpatialData() {
    return api.get('/spatial/spatial-data')
  }
}