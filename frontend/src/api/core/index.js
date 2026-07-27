import axios from 'axios'
import { useAuthStore } from '@/stores/auth'
import { ElMessage } from 'element-plus'

const api = axios.create({
  baseURL: '/api',
  timeout: 120000,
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

// Retry idempotent GET requests once when rate-limited (429), honoring Retry-After.
function retryOn429(error) {
  const config = error?.config
  const status = error?.response?.status
  if (!config || status !== 429) return null
  if (config.__retried429) return null
  const method = String(config.method || 'get').toLowerCase()
  if (method !== 'get') return null
  config.__retried429 = true
  const retryAfter = error.response.headers?.['retry-after']
  let delay = 1500
  if (retryAfter) {
    const secs = Number(retryAfter)
    if (!Number.isNaN(secs)) delay = Math.min(Math.max(secs, 0) * 1000, 5000)
  }
  return new Promise(resolve => setTimeout(resolve, delay)).then(() => api.request(config))
}

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }

    // Auto-retry a single time for idempotent GETs that hit the rate limit
    const retried = retryOn429(error)
    if (retried) return retried

    const url = error?.config?.url
    const timeout = isTimeoutError(error)
    const longTask = isCoverageLongTask(url)

    if (error.response) {
      const { status, data } = error.response
      if (status === 429) {
        ElMessage.warning('请求过于频繁，请稍候再试')
      } else if (status === 401) {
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