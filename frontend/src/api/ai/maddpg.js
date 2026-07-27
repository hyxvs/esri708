import api from '../core'

export const maddpgApi = {
  getStatus() {
    return api({
      url: '/maddpg/status',
      method: 'get'
    })
  },

  train(episodes = 100) {
    return api({
      url: '/maddpg/train',
      method: 'post',
      data: { episodes },
      timeout: 600000
    })
  },

  getTrainingStatus() {
    return api({
      url: '/maddpg/training-status',
      method: 'get',
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    })
  },

  getDispatchPlan() {
    return api({
      url: '/maddpg/plan',
      method: 'get'
    })
  },

  getTrainingResults() {
    return api({
      url: '/maddpg/training-results',
      method: 'get'
    })
  },

  getEmergencies() {
    return api({
      url: '/maddpg/emergencies',
      method: 'get'
    })
  },

  recommend(emergencyId) {
    return api({
      url: '/maddpg/recommend',
      method: 'post',
      data: { emergency_id: emergencyId }
    })
  }
}