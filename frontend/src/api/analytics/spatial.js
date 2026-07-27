import api from '../core'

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

  getShortageAnalysis(thresholds) {
    const params = thresholds ? { thresholds: JSON.stringify(thresholds) } : {}
    return api.get('/spatial/shortage-analysis', { params })
  },

  getSpatialData() {
    return api.get('/spatial/spatial-data')
  }
}