import api from './index'

export const predictionApi = {
  bootstrap(force = false) {
    return api.post('/prediction/bootstrap', { force })
  },

  getLstmAmStatus() {
    return api.get('/prediction/lstm-am/status')
  },

  trainLstmAm(data = {}) {
    return api.post('/prediction/lstm-am/train', data)
  },

  inferLstmAm(params = {}) {
    return api.get('/prediction/lstm-am/infer', { params })
  },

  getOverview(params = {}) {
    return api.get('/prediction/overview', { params })
  },

  getAlarmVolume(params = {}) {
    return api.get('/prediction/alarm-volume', { params })
  },

  getDispatchOvertime(params = {}) {
    return api.get('/prediction/dispatch-overtime', { params })
  },

  getElderlyRisk24h(params = {}) {
    return api.get('/prediction/elderly-risk24h', { params })
  },

  getSpatiotemporalHotspots(params = {}) {
    return api.get('/prediction/spatiotemporal-hotspots', { params })
  }
}
