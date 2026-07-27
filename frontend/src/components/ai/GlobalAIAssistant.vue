<template>
  <div class="global-ai-assistant">
    <button v-if="!visible" class="assistant-trigger" type="button" @click="visible = true">
      AI 助手
    </button>

    <el-drawer
      v-model="visible"
      title="全局 AI 小助手"
      direction="rtl"
      size="460px"
      append-to-body
      class="assistant-drawer"
    >
      <div class="assistant-panel">
        <div class="assistant-meta">
          <span>模型：{{ modelName }}</span>
          <div class="assistant-meta-actions">
            <el-tag size="small" type="primary">{{ thinkingModeLabel }}</el-tag>
            <el-tag size="small" :type="ragStatusTagType">{{ ragStatusLabel }}</el-tag>
            <el-button text size="small" :loading="rebuilding" @click="rebuildKnowledge">
              重建知识库
            </el-button>
            <el-button text size="small" @click="clearMessages">清空会话</el-button>
          </div>
        </div>

        <div ref="messagesRef" class="assistant-messages">
          <div
            v-for="(item, index) in messages"
            :key="`${item.role}-${index}-${item.createdAt || ''}`"
            class="assistant-message"
            :class="item.role === 'user' ? 'assistant-message--user' : 'assistant-message--ai'"
          >
            <div class="assistant-message-role">{{ item.role === 'user' ? '我' : '助手' }}</div>

            <details
              v-if="item.role === 'assistant' && shouldShowLiveThinking(item)"
              class="assistant-live-thinking"
              :open="item.streaming || !!item.thinkingContent"
            >
              <summary>
                <span class="assistant-live-thinking-icon"></span>
                <span>{{ item.streaming ? '思考中' : '已思考' }}（用时 {{ getThinkingDuration(item) }} 秒）</span>
              </summary>
              <div
                v-if="item.thinkingContent"
                class="assistant-live-thinking-content"
              >
                {{ item.thinkingContent }}
              </div>
              <ol
                v-if="Array.isArray(item.thinkingTrace) && item.thinkingTrace.length"
                class="assistant-thinking-trace"
              >
                <li
                  v-for="(trace, traceIndex) in item.thinkingTrace"
                  :key="`${index}-trace-${trace.phase || traceIndex}`"
                  class="assistant-thinking-trace-item"
                  :class="trace.state === 'done' ? 'assistant-thinking-trace-item--done' : ''"
                >
                  <span class="assistant-thinking-trace-label">{{ trace.label }}</span>
                </li>
              </ol>
              <div
                v-if="!item.thinkingContent && !(Array.isArray(item.thinkingTrace) && item.thinkingTrace.length)"
                class="assistant-live-thinking-placeholder"
              >
                {{ item.statusText || '正在进行 RAG 检索与 DeepSeek 思考...' }}
              </div>
            </details>

            <div v-if="item.content" class="assistant-message-content">{{ item.content }}</div>

            <details
              v-if="item.role === 'assistant' && !shouldShowLiveThinking(item) && item.reasoningSummary"
              class="assistant-reasoning"
            >
              <summary>思考过程（摘要）</summary>
              <div class="assistant-reasoning-note">{{ item.reasoningSummary.note }}</div>
              <div class="assistant-reasoning-intent">意图：{{ item.reasoningSummary.intent || '-' }}</div>
              <ol class="assistant-reasoning-steps">
                <li
                  v-for="(step, stepIndex) in item.reasoningSummary.steps || []"
                  :key="`${index}-step-${stepIndex}`"
                >
                  {{ step }}
                </li>
              </ol>
            </details>

            <div
              v-if="item.role === 'assistant' && Array.isArray(item.sources) && item.sources.length"
              class="assistant-sources"
            >
              <div class="assistant-sources-title">RAG 来源</div>
              <div
                v-for="(source, sourceIndex) in item.sources"
                :key="`${index}-source-${sourceIndex}`"
                class="assistant-source-item"
              >
                <div class="assistant-source-head">
                  <span class="assistant-source-rank">#{{ source.rank || sourceIndex + 1 }}</span>
                  <span class="assistant-source-title">{{ source.title || '未命名来源' }}</span>
                </div>
                <div class="assistant-source-meta">
                  {{ source.sourceTable || '-' }} / {{ source.sourceId || '-' }}
                  <span v-if="source.score != null"> · score={{ source.score }}</span>
                </div>
                <div class="assistant-source-snippet">{{ source.snippet }}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="assistant-quick-actions">
          <el-button
            v-for="item in quickPrompts"
            :key="item"
            size="small"
            @click="sendMessage(item)"
          >
            {{ item }}
          </el-button>
        </div>

        <div class="assistant-input-wrap">
          <el-input
            v-model="inputText"
            type="textarea"
            :rows="3"
            resize="none"
            placeholder="输入问题，Enter 发送，Shift+Enter 换行"
            @keydown="onInputKeydown"
          />
          <div class="assistant-input-actions">
            <el-button :disabled="sending" @click="inputText = ''">清空</el-button>
            <el-button type="primary" :loading="sending" :disabled="!canSend" @click="sendMessage()">
              发送
            </el-button>
          </div>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { assistantApi } from '@/api'

const route = useRoute()

const modelName = 'deepseek-r1:8b'
const thinkingModeLabel = '可见思考版'
const visible = ref(false)
const sending = ref(false)
const rebuilding = ref(false)
const inputText = ref('')
const messagesRef = ref(null)
const thinkingNow = ref(Date.now())
const ragStatus = ref({
  status: 'idle',
  totalDocuments: 0,
  totalChunks: 0,
  embeddingMode: '-',
  lastBuildAt: '-'
})

const quickPrompts = [
  '各区域的老人和养老设施分布情况？',
  '最近30天告警事件的统计情况如何？',
  '哪些区域的养老服务覆盖存在盲区？',
  '知识库中有哪些养老政策和服务流程？'
]

const messages = ref([
  {
    role: 'assistant',
    content: '你好，我已接入 LangChain + RAG + Agent。你的提问会优先基于数据库构建的向量知识库进行回答。',
    createdAt: new Date().toISOString(),
    reasoningSummary: null,
    sources: []
  }
])

const canSend = computed(() => {
  return !!inputText.value.trim() && !sending.value
})

let thinkingTimer = null

const ragStatusLabel = computed(() => {
  const status = String(ragStatus.value?.status || 'idle')
  if (status === 'ready') {
    return `知识库就绪（${ragStatus.value.totalDocuments || 0} 文档/${ragStatus.value.totalChunks || 0} 切片）`
  }
  if (status === 'building') return '知识库构建中'
  if (status === 'error') return '知识库异常'
  return '知识库未初始化'
})

const ragStatusTagType = computed(() => {
  const status = String(ragStatus.value?.status || 'idle')
  if (status === 'ready') return 'success'
  if (status === 'building') return 'warning'
  if (status === 'error') return 'danger'
  return 'info'
})

function clearMessages() {
  messages.value = [
    {
      role: 'assistant',
      content: '会话已清空。你可以继续提问，我会优先基于 RAG 知识库回答。',
      createdAt: new Date().toISOString(),
      reasoningSummary: null,
      sources: []
    }
  ]
}

function toHistoryPayload() {
  return messages.value
    .filter((item) => ['user', 'assistant'].includes(item.role) && item.content)
    .slice(-12)
    .map((item) => ({
      role: item.role,
      content: item.content
    }))
}

async function scrollToBottom() {
  await nextTick()
  const container = messagesRef.value
  if (!container) return
  container.scrollTop = container.scrollHeight
}

function startThinkingClock() {
  stopThinkingClock()
  thinkingNow.value = Date.now()
  thinkingTimer = window.setInterval(() => {
    thinkingNow.value = Date.now()
  }, 1000)
}

function stopThinkingClock() {
  if (thinkingTimer) {
    clearInterval(thinkingTimer)
    thinkingTimer = null
  }
}

function shouldShowLiveThinking(item) {
  return !!(item?.showThinking || item?.thinkingContent || (Array.isArray(item?.thinkingTrace) && item.thinkingTrace.length))
}

function getThinkingDuration(item) {
  if (!item?.thinkingStartedAt) return 0
  const end = item.thinkingFinishedAt || thinkingNow.value
  return Math.max(1, Math.ceil((end - item.thinkingStartedAt) / 1000))
}

function appendThinkingTrace(target, trace) {
  if (!target || !trace || !trace.label) return
  if (!Array.isArray(target.thinkingTrace)) {
    target.thinkingTrace = []
  }
  const phase = String(trace.phase || '').trim()
  const state = String(trace.state || 'running')
  if (!phase) {
    target.thinkingTrace.push({
      label: trace.label,
      state
    })
    return
  }
  const existingIndex = target.thinkingTrace.findIndex((item) => item.phase === phase)
  if (existingIndex >= 0) {
    target.thinkingTrace[existingIndex] = {
      ...target.thinkingTrace[existingIndex],
      ...trace,
      state
    }
  } else {
    target.thinkingTrace.push({
      ...trace,
      state
    })
  }
}

function applyStreamEvent(target, event) {
  if (!target || !event) return

  switch (event.type) {
    case 'status':
      target.statusText = event.label || target.statusText
      appendThinkingTrace(target, {
        label: event.label || '处理中',
        phase: event.phase || 'status',
        state: event.phase === 'accepted' ? 'done' : 'running'
      })
      break
    case 'meta':
      target.createdAt = event.createdAt || target.createdAt
      target.mode = event.mode || target.mode
      break
    case 'thinking_start':
      target.showThinking = true
      target.statusText = 'DeepSeek 正在思考...'
      if (!target.thinkingStartedAt) {
        target.thinkingStartedAt = Date.now()
      }
      break
    case 'thinking_delta':
      target.showThinking = true
      target.thinkingContent = `${target.thinkingContent || ''}${event.delta || ''}`
      target.statusText = ''
      break
    case 'thinking_end':
      target.thinkingFinishedAt = Date.now()
      break
    case 'trace':
      appendThinkingTrace(target, {
        label: event.label || '处理中',
        phase: event.phase || '',
        state: event.state || 'running'
      })
      break
    case 'answer':
      target.content = String(event.content || '').trim() || '模型未返回有效回答。'
      break
    case 'sources':
      target.sources = Array.isArray(event.sources) ? event.sources : []
      break
    case 'reasoning_summary':
      target.reasoningSummary = event.reasoningSummary || null
      break
    case 'refusal':
      target.mode = event.mode || 'rag-only-refusal'
      target.createdAt = event.createdAt || target.createdAt
      target.content = String(event.content || '无法回答').trim()
      target.sources = []
      target.reasoningSummary = null
      target.showThinking = false
      target.thinkingContent = ''
      target.statusText = ''
      target.thinkingFinishedAt = Date.now()
      target.thinkingTrace = []
      break
    case 'done':
      target.streaming = false
      target.statusText = ''
      if (target.thinkingContent && !target.thinkingFinishedAt) {
        target.thinkingFinishedAt = Date.now()
      }
      if (!target.thinkingContent && !(Array.isArray(target.thinkingTrace) && target.thinkingTrace.length)) {
        target.showThinking = false
      }
      break
  }
}

async function refreshRagStatus(showMessage = false) {
  try {
    const response = await assistantApi.getRagStatus()
    if (response?.success && response.data) {
      ragStatus.value = response.data
      if (showMessage) {
        ElMessage.success('知识库状态已刷新')
      }
    }
  } catch (error) {
    console.error('refresh rag status failed:', error)
  }
}

async function rebuildKnowledge() {
  if (rebuilding.value) return
  rebuilding.value = true
  try {
    const response = await assistantApi.rebuildRag()
    if (response?.success && response.data) {
      ragStatus.value = response.data
      ElMessage.success('RAG 知识库重建完成')
    } else {
      ElMessage.warning('RAG 知识库重建未返回有效状态')
    }
  } catch (error) {
    console.error('rebuild rag failed:', error)
    ElMessage.error('重建知识库失败')
  } finally {
    rebuilding.value = false
  }
}

async function sendMessage(prefillText) {
  const outgoing = String(prefillText ?? inputText.value).trim()
  if (!outgoing || sending.value) return

  messages.value.push({
    role: 'user',
    content: outgoing,
    createdAt: new Date().toISOString(),
    reasoningSummary: null,
    sources: []
  })
  inputText.value = ''
  sending.value = true
  startThinkingClock()

  const assistantMessage = {
    role: 'assistant',
    content: '',
    createdAt: new Date().toISOString(),
    reasoningSummary: null,
    sources: [],
    showThinking: true,
    thinkingContent: '',
    thinkingTrace: [],
    thinkingStartedAt: Date.now(),
    thinkingFinishedAt: null,
    streaming: true,
    mode: 'streaming',
    statusText: '正在准备 RAG 检索...'
  }
  messages.value.push(assistantMessage)
  await scrollToBottom()

  try {
    await assistantApi.chatStream({
      model: modelName,
      message: outgoing,
      history: toHistoryPayload(),
      context: {
        routePath: route.path,
        routeName: String(route.name || '')
      }
    }, {
      onEvent: async (event) => {
        applyStreamEvent(assistantMessage, event)
        await scrollToBottom()
      }
    })
    await refreshRagStatus(false)
  } catch (error) {
    console.error('assistant chat failed:', error)
    assistantMessage.content = 'AI 请求失败，请确认后端服务和本地 Ollama 已启动。'
    assistantMessage.reasoningSummary = null
    assistantMessage.sources = []
    assistantMessage.showThinking = false
    assistantMessage.streaming = false
    assistantMessage.statusText = ''
    ElMessage.error('AI 助手请求失败')
  } finally {
    sending.value = false
    assistantMessage.streaming = false
    if (assistantMessage.thinkingContent && !assistantMessage.thinkingFinishedAt) {
      assistantMessage.thinkingFinishedAt = Date.now()
    }
    stopThinkingClock()
    await scrollToBottom()
  }
}

function onInputKeydown(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    sendMessage()
  }
}

watch(visible, async (open) => {
  if (open) {
    await Promise.all([
      refreshRagStatus(false),
      scrollToBottom()
    ])
  }
})

onUnmounted(() => {
  stopThinkingClock()
})
</script>

<style scoped>
.assistant-trigger {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 3000;
  border: 1px solid rgba(92, 161, 246, 0.3);
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(129, 200, 255, 0.98), rgba(59, 130, 246, 0.96));
  color: #fff;
  padding: 10px 16px;
  cursor: pointer;
  font-size: 13px;
  box-shadow: 0 12px 24px rgba(59, 130, 246, 0.24);
}

:deep(.assistant-drawer .el-drawer) {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(243, 248, 255, 0.98));
}

:deep(.assistant-drawer .el-drawer__header) {
  margin-bottom: 0;
  padding: 18px 18px 14px;
  border-bottom: 1px solid rgba(198, 218, 246, 0.82);
}

:deep(.assistant-drawer .el-drawer__title) {
  color: var(--gis-text-primary);
  font-weight: 700;
}

:deep(.assistant-drawer .el-drawer__body) {
  padding: 16px;
}

.assistant-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 10px;
}

.assistant-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--gis-text-secondary);
  font-size: 12px;
}

.assistant-meta-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.assistant-messages {
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid rgba(188, 210, 242, 0.82);
  border-radius: 18px;
  padding: 12px;
  background: rgba(255, 255, 255, 0.9);
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8);
}

.assistant-message {
  border-radius: 16px;
  padding: 10px 12px;
  max-width: 100%;
}

.assistant-message--ai {
  align-self: flex-start;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(244, 249, 255, 0.94));
  border: 1px solid rgba(196, 216, 245, 0.86);
}

.assistant-message--user {
  align-self: flex-end;
  background: linear-gradient(180deg, rgba(143, 206, 255, 0.2), rgba(90, 168, 255, 0.14));
  border: 1px solid rgba(159, 197, 244, 0.78);
}

.assistant-message-role {
  font-size: 11px;
  color: var(--gis-text-muted);
  margin-bottom: 6px;
}

.assistant-message-content {
  margin-top: 8px;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--gis-text-primary);
  line-height: 1.6;
  font-size: 13px;
}

.assistant-live-thinking {
  margin-top: 6px;
  border-radius: 14px;
  border: 1px solid rgba(198, 218, 246, 0.84);
  background: rgba(248, 252, 255, 0.96);
  overflow: hidden;
}

.assistant-live-thinking summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  cursor: pointer;
  color: var(--gis-text-secondary);
  font-size: 12px;
  font-weight: 600;
  list-style: none;
}

.assistant-live-thinking summary::-webkit-details-marker {
  display: none;
}

.assistant-live-thinking-icon {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(180deg, #7cc2ff, #3b82f6);
  box-shadow: 0 0 0 4px rgba(90, 168, 255, 0.12);
  flex: 0 0 auto;
}

.assistant-live-thinking-content {
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--gis-text-secondary);
  font-size: 12px;
  line-height: 1.7;
  padding: 0 12px 12px;
  border-left: 2px solid rgba(165, 198, 241, 0.62);
  margin: 0 12px 12px;
}

.assistant-live-thinking-placeholder {
  padding: 0 12px 12px;
  color: var(--gis-text-muted);
  font-size: 12px;
}

.assistant-thinking-trace {
  margin: 0 12px 12px;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 6px;
}

.assistant-thinking-trace-item {
  font-size: 12px;
  line-height: 1.5;
  color: var(--gis-text-muted);
  border-left: 2px solid rgba(165, 198, 241, 0.46);
  padding-left: 10px;
}

.assistant-thinking-trace-item--done {
  color: var(--gis-text-primary);
  border-left-color: rgba(90, 168, 255, 0.72);
}

.assistant-reasoning {
  margin-top: 8px;
  padding: 10px;
  border-radius: 12px;
  border: 1px dashed rgba(188, 210, 242, 0.84);
  background: rgba(248, 252, 255, 0.86);
}

.assistant-reasoning summary {
  cursor: pointer;
  color: var(--gis-text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.assistant-reasoning-note {
  margin-top: 6px;
  font-size: 11px;
  color: var(--gis-text-muted);
}

.assistant-reasoning-intent {
  margin-top: 4px;
  font-size: 12px;
  color: var(--gis-text-secondary);
}

.assistant-reasoning-steps {
  margin: 6px 0 0;
  padding-left: 18px;
  color: var(--gis-text-primary);
  font-size: 12px;
}

.assistant-sources {
  margin-top: 8px;
  display: grid;
  gap: 8px;
}

.assistant-sources-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--gis-text-secondary);
}

.assistant-source-item {
  border: 1px solid rgba(196, 216, 245, 0.86);
  border-radius: 12px;
  padding: 8px 10px;
  background: rgba(255, 255, 255, 0.92);
}

.assistant-source-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.assistant-source-rank {
  font-size: 11px;
  color: var(--gis-accent-strong);
}

.assistant-source-title {
  font-size: 12px;
  color: var(--gis-text-primary);
  font-weight: 600;
}

.assistant-source-meta {
  margin-top: 2px;
  font-size: 11px;
  color: var(--gis-text-muted);
}

.assistant-source-snippet {
  margin-top: 4px;
  font-size: 12px;
  color: var(--gis-text-secondary);
  line-height: 1.5;
}

.assistant-quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.assistant-input-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.assistant-input-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 767px) {
  .assistant-trigger {
    right: 12px;
    bottom: 12px;
    padding: 8px 12px;
  }
}
</style>