import api from './index'

export const dashboardApi = {
  getOverview() {
    return api.get('/dashboard/overview')
  },

  getMapLayers(params = {}, config = {}) {
    return api.get('/dashboard/map-layers', { params, ...config })
  },

  getPointDetail(params = {}) {
    return api.get('/dashboard/point-detail', { params })
  },

  getSelectionSummary(data = {}) {
    return api.post('/dashboard/selection-summary', data)
  },

  getRiskRegions(data = {}) {
    return api.post('/dashboard/risk-regions', data)
  },

  getAlarmTrend(days = 7) {
    return api.get('/dashboard/alarm-trend', { params: { days } })
  },

  getElderlyDistribution() {
    return api.get('/dashboard/elderly-distribution')
  },

  getFacilityCoverage() {
    return api.get('/dashboard/facility-coverage')
  },

  getStaffPerformance(startDate, endDate) {
    return api.get('/dashboard/staff-performance', {
      params: { start_date: startDate, end_date: endDate }
    })
  },

  getRealtimeStatus() {
    return api.get('/dashboard/realtime-status')
  },

  getHeatmapData() {
    return api.get('/dashboard/heatmap-data')
  },

  getAgeDistribution() {
    return api.get('/dashboard/age-distribution')
  }
}
