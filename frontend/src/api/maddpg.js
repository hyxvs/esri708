import request from './index';

export const maddpgApi = {
  getStatus() {
    return request({
      url: '/maddpg/status',
      method: 'get'
    });
  },

  train(episodes = 100) {
    return request({
      url: '/maddpg/train',
      method: 'post',
      data: { episodes },
      timeout: 600000
    });
  },

  getTrainingStatus() {
    return request({
      url: '/maddpg/training-status',
      method: 'get',
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });
  },

  getDispatchPlan() {
    return request({
      url: '/maddpg/plan',
      method: 'get'
    });
  },

  getTrainingResults() {
    return request({
      url: '/maddpg/training-results',
      method: 'get'
    });
  },

  getEmergencies() {
    return request({
      url: '/maddpg/emergencies',
      method: 'get'
    });
  },

  recommend(emergencyId) {
    return request({
      url: '/maddpg/recommend',
      method: 'post',
      data: { emergency_id: emergencyId }
    });
  }
};