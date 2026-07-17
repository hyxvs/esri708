import api from './index'

const ANALYSIS_TIMEOUT_MS = 10 * 60 * 1000

export const coverageApi = {
  getCoverageSummary() {
    return api.get('/coverage/coverage-summary')
  },

  getFacilityPoints(params = {}) {
    return api.get('/coverage/facility-points', { params })
  },

  getBlindAreas(params = {}) {
    return api.get('/coverage/blind-areas', { params })
  },

  getServiceAreas(params = {}) {
    return api.get('/coverage/service-areas', { params })
  },

  getEqualityAnalysis() {
    return api.get('/coverage/equality-analysis')
  },

  getResourcePriority(params = {}) {
    return api.get('/coverage/resource-priority', { params })
  },

  getStatistics() {
    return api.get('/coverage/statistics')
  },

  analyzeCoverage(data = {}) {
    return api.post('/coverage/analyze-coverage', data, {
      timeout: ANALYSIS_TIMEOUT_MS
    })
  },

  analyzeBlindAreas(data = {}) {
    return api.post('/coverage/analyze-blind-areas', data, {
      timeout: ANALYSIS_TIMEOUT_MS
    })
  },

  analyzeEquality(data = {}) {
    return api.post('/coverage/analyze-equality', data, {
      timeout: ANALYSIS_TIMEOUT_MS
    })
  },

  getTaskStatus(taskId) {
    return api.get(`/coverage/task/${taskId}`)
  }
}
