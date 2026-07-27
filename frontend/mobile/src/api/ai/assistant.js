import api from '../core'
import { useAuthStore } from '@/stores/auth'

async function chatStream(payload, handlers = {}) {
  const authStore = useAuthStore()
  const response = await fetch('/api/assistant/chat/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {})
    },
    body: JSON.stringify(payload)
  })

  if (!response.ok) {
    let errorMessage = 'AI 流式请求失败'
    try {
      const errorPayload = await response.json()
      errorMessage = errorPayload?.message || errorPayload?.error || errorMessage
    } catch (_error) {
      const errorText = await response.text()
      if (errorText) errorMessage = errorText
    }
    throw new Error(errorMessage)
  }

  if (!response.body) {
    throw new Error('AI 流式响应为空')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split('\n\n')
    buffer = blocks.pop() || ''

    for (const block of blocks) {
      const lines = block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('data:'))

      if (!lines.length) continue

      const raw = lines
        .map((line) => line.replace(/^data:\s*/, ''))
        .join('')

      try {
        const eventPayload = JSON.parse(raw)
        handlers.onEvent?.(eventPayload)
        if (eventPayload.type === 'error') {
          throw new Error(eventPayload.message || 'AI 流式响应异常')
        }
      } catch (parseError) {
        if (parseError.message && parseError.message.includes('AI 流式响应异常')) {
          throw parseError
        }
      }
    }
  }
}

export const assistantApi = {
  chat: (payload) => api.post('/assistant/chat', payload),
  chatStream,
  getRagStatus: () => api.get('/assistant/rag/status'),
  rebuildRag: () => api.post('/assistant/rag/rebuild')
}
