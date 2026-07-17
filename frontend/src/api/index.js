import axios from 'axios'
import { useAuthStore } from '@/stores/auth'
import { ElMessage } from 'element-plus'

const api = axios.create({
  baseURL: '/api',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json'
  }
})

api.interceptors.request.use(
  (config) => {
    const authStore = useAuthStore()
    if (authStore.token) {
      config.headers.Authorization = `Bearer ${authStore.token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

function isCoverageLongTask(url) {
  const requestUrl = String(url || '')
  return (
    requestUrl.includes('/coverage/analyze-coverage') ||
    requestUrl.includes('/coverage/analyze-blind-areas') ||
    requestUrl.includes('/coverage/analyze-equality')
  )
}

function isTimeoutError(error) {
  return (
    error?.code === 'ECONNABORTED' ||
    String(error?.message || '').toLowerCase().includes('timeout')
  )
}

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const url = error?.config?.url
    const timeout = isTimeoutError(error)
    const longTask = isCoverageLongTask(url)

    if (error.response) {
      const { status, data } = error.response
      if (status === 401) {
        const authStore = useAuthStore()
        authStore.logout()
        window.location.href = '/login'
      } else if (status === 403) {
        ElMessage.error('没有权限执行此操作')
      } else if (status === 404) {
        ElMessage.error('请求的资源不存在')
      } else if (status >= 500) {
        ElMessage.error('服务器错误，请稍后重试')
      } else {
        ElMessage.error(data?.error || data?.message || '请求失败')
      }
    } else if (!(longTask && timeout)) {
      ElMessage.error(timeout ? '请求超时，请稍后重试' : '网络错误，请检查网络连接')
    }

    return Promise.reject(error)
  }
)

export default api
