import api from '../core'

export const dashboardApi = {
  getOverview() {
    return api.get('/dashboard/overview')
  },
  getRealtimeStatus() {
    return api.get('/dashboard/realtime-status')
  },
  getMapLayers(params = {}, config = {}) {
    return api.get('/dashboard/map-layers', { params, ...config })
  },
  getPointDetail(params = {}) {
    return api.get('/dashboard/point-detail', { params })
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
  }
}
