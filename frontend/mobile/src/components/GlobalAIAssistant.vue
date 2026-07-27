<template>
  <!-- 全局浮动 AI 助手按钮 -->
  <transition name="fab-pop">
    <button
      v-if="!open"
      class="ai-fab"
      :class="{ 'ai-fab--dot': hasUnread }"
      aria-label="打开 AI 助手"
      @click="openPanel"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
        <path d="M12 2a10 10 0 1 0 10 10" stroke-linecap="round"/>
        <path d="M12 6v6l4 2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <span class="ai-fab__label">AI</span>
    </button>
  </transition>

  <!-- 全屏 AI 对话面板 -->
  <transition name="panel-slide">
    <div v-if="open" class="ai-panel">
      <header class="ai-panel__header">
        <div class="ai-panel__title">
          <span class="ai-panel__avatar">AI</span>
          <div class="ai-panel__title-text">
            <strong>AI 助手</strong>
            <span class="ai-panel__status">
              <el-tag :type="ragStatusTagType" size="small" effect="plain">{{ ragStatusLabel }}</el-tag>
            </span>
          </div>
        </div>
        <button class="ai-panel__close" aria-label="关闭" @click="closePanel">×</button>
      </header>

      <div ref="messagesRef" class="ai-panel__messages">
        <div
          v-for="(item, index) in messages"
          :key="`${item.role}-${index}`"
          class="msg"
          :class="item.role === 'user' ? 'msg--user' : 'msg--ai'"
        >
          <div class="msg__avatar">{{ item.role === 'user' ? '我' : 'AI' }}</div>
          <div class="msg__bubble">
            <div v-if="item.statusText && !item.content" class="msg__status">{{ item.statusText }}</div>
            <div v-if="item.content" class="msg__text">{{ item.content }}</div>
            <details v-if="item.role === 'assistant' && item.thinkingContent" class="msg__thinking" open>
              <summary>思考过程（{{ getThinkingDuration(item) }}秒）</summary>
              <div class="msg__thinking-text">{{ item.thinkingContent }}</div>
            </details>
            <div v-if="item.role === 'assistant' && Array.isArray(item.sources) && item.sources.length" class="msg__sources">
              <div class="msg__sources-title">参考来源</div>
              <div
                v-for="(source, sIndex) in item.sources.slice(0, 3)"
                :key="sIndex"
                class="msg__source-item"
              >
                <span class="msg__source-title">{{ source.title || '未命名' }}</span>
                <span class="msg__source-meta">{{ source.sourceTable || '-' }} · {{ source.sourceId || '-' }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="ai-panel__quick">
        <button
          v-for="prompt in quickPrompts"
          :key="prompt"
          class="quick-chip"
          :disabled="sending"
          @click="sendMessage(prompt)"
        >
          {{ prompt }}
        </button>
      </div>

      <div class="ai-panel__input">
        <el-input
          v-model="inputText"
          type="textarea"
          :rows="2"
          resize="none"
          placeholder="输入问题，点击发送"
        />
        <div class="ai-panel__input-actions">
          <el-button size="small" @click="clearMessages">清空</el-button>
          <el-button
            type="primary"
            size="small"
            :loading="sending"
            :disabled="!canSend"
            @click="sendMessage()"
          >
            发送
          </el-button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup>
import { ref, computed, nextTick, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { assistantApi } from '@/api'

const open = ref(false)
const messagesRef = ref(null)
const inputText = ref('')
const sending = ref(false)
const ragStatus = ref({ status: 'idle', totalDocuments: 0 })

const hasUnread = computed(() => false)

const quickPrompts = [
  '各区域老人分布情况？',
  '最近告警统计？',
  '养老政策有哪些？',
  '服务覆盖盲区？'
]

const canSend = computed(() => !!inputText.value.trim() && !sending.value)

const ragStatusLabel = computed(() => {
  const status = String(ragStatus.value?.status || 'idle')
  if (status === 'ready') return `知识库就绪（${ragStatus.value.totalDocuments || 0}）`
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

const messages = ref([
  {
    role: 'assistant',
    content: '你好！我是养老治理AI助手，可查询老人信息、告警记录、设施分布、养老政策等。',
    thinkingContent: '',
    sources: [],
    statusText: '',
    thinkingStartedAt: null,
    thinkingFinishedAt: null
  }
])

function getThinkingDuration(item) {
  if (!item?.thinkingStartedAt) return 0
  const end = item.thinkingFinishedAt || Date.now()
  return Math.max(1, Math.ceil((end - item.thinkingStartedAt) / 1000))
}

async function scrollToBottom() {
  await nextTick()
  const container = messagesRef.value
  if (!container) return
  container.scrollTop = container.scrollHeight
}

function openPanel() {
  open.value = true
  refreshStatus()
  scrollToBottom()
}

function closePanel() {
  open.value = false
}

function clearMessages() {
  messages.value = [
    {
      role: 'assistant',
      content: '会话已清空，请继续提问。',
      thinkingContent: '',
      sources: [],
      statusText: '',
      thinkingStartedAt: null,
      thinkingFinishedAt: null
    }
  ]
}

async function refreshStatus() {
  try {
    const response = await assistantApi.getRagStatus()
    if (response?.success && response.data) {
      ragStatus.value = response.data
    }
  } catch (e) {
    console.error('refresh rag status failed', e)
  }
}

function toHistoryPayload() {
  return messages.value
    .filter(item => ['user', 'assistant'].includes(item.role) && item.content)
    .slice(-12)
    .map(item => ({ role: item.role, content: item.content }))
}

async function sendMessage(prefillText) {
  const outgoing = String(prefillText ?? inputText.value).trim()
  if (!outgoing || sending.value) return

  messages.value.push({
    role: 'user',
    content: outgoing,
    thinkingContent: '',
    sources: [],
    statusText: '',
    thinkingStartedAt: null,
    thinkingFinishedAt: null
  })
  inputText.value = ''
  sending.value = true

  const assistantMessage = {
    role: 'assistant',
    content: '',
    thinkingContent: '',
    sources: [],
    statusText: '正在准备 RAG 检索...',
    thinkingStartedAt: Date.now(),
    thinkingFinishedAt: null
  }
  messages.value.push(assistantMessage)
  await scrollToBottom()

  try {
    await assistantApi.chatStream({
      model: 'deepseek-r1:8b',
      message: outgoing,
      history: toHistoryPayload(),
      context: { client: 'mobile' }
    }, {
      onEvent: async (event) => {
        switch (event.type) {
          case 'status':
            assistantMessage.statusText = event.label || assistantMessage.statusText
            break
          case 'thinking_start':
            assistantMessage.statusText = 'DeepSeek 正在思考...'
            break
          case 'thinking_delta':
            assistantMessage.thinkingContent = `${assistantMessage.thinkingContent || ''}${event.delta || ''}`
            assistantMessage.statusText = ''
            break
          case 'thinking_end':
            assistantMessage.thinkingFinishedAt = Date.now()
            break
          case 'answer':
            assistantMessage.content = String(event.content || '').trim() || '模型未返回有效回答。'
            assistantMessage.statusText = ''
            break
          case 'sources':
            assistantMessage.sources = Array.isArray(event.sources) ? event.sources : []
            break
          case 'done':
            assistantMessage.statusText = ''
            if (assistantMessage.thinkingContent && !assistantMessage.thinkingFinishedAt) {
              assistantMessage.thinkingFinishedAt = Date.now()
            }
            break
          case 'refusal':
            assistantMessage.content = String(event.content || '无法回答').trim()
            assistantMessage.statusText = ''
            assistantMessage.thinkingFinishedAt = Date.now()
            break
        }
        await scrollToBottom()
      }
    })
    await refreshStatus()
  } catch (error) {
    console.error('ai chat failed:', error)
    assistantMessage.content = 'AI 请求失败，请确认后端服务和本地 Ollama 已启动。'
    assistantMessage.statusText = ''
    assistantMessage.thinkingFinishedAt = Date.now()
    ElMessage.error('AI 请求失败')
  } finally {
    sending.value = false
    assistantMessage.statusText = ''
    if (assistantMessage.thinkingContent && !assistantMessage.thinkingFinishedAt) {
      assistantMessage.thinkingFinishedAt = Date.now()
    }
    await scrollToBottom()
  }
}

onMounted(() => {
  refreshStatus()
})
</script>

<style scoped>
.ai-fab {
  position: fixed;
  right: 16px;
  bottom: calc(130px + env(safe-area-inset-bottom));
  z-index: 999;
  width: 54px;
  height: 54px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  border: none;
  border-radius: 50%;
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  color: #fff;
  box-shadow: 0 10px 24px rgba(55, 125, 245, 0.4);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.ai-fab:active {
  transform: scale(0.92);
}

.ai-fab__label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.5px;
}

.ai-fab--dot::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--gis-risk-high);
  border: 2px solid #fff;
}

.fab-pop-enter-active,
.fab-pop-leave-active {
  transition: transform 0.25s ease, opacity 0.25s ease;
}

.fab-pop-enter-from,
.fab-pop-leave-to {
  opacity: 0;
  transform: scale(0.6);
}

.ai-panel {
  position: fixed;
  inset: 0;
  z-index: 1001;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #f8fbff 0%, #f1f7ff 100%);
}

.ai-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  padding-top: calc(14px + env(safe-area-inset-top));
  background: rgba(255, 255, 255, 0.98);
  border-bottom: 1px solid rgba(196, 216, 245, 0.7);
  box-shadow: 0 4px 12px rgba(103, 146, 209, 0.06);
}

.ai-panel__title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ai-panel__avatar {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(180deg, var(--gis-accent), var(--gis-accent-strong));
}

.ai-panel__title-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ai-panel__title-text strong {
  font-size: 16px;
  color: var(--gis-text-primary);
}

.ai-panel__close {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 12px;
  background: rgba(244, 249, 255, 0.9);
  color: var(--gis-text-secondary);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.ai-panel__messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
}

.msg {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
}

.msg:last-child {
  margin-bottom: 0;
}

.msg--user {
  flex-direction: row-reverse;
}

.msg__avatar {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
  color: #fff;
}

.msg--ai .msg__avatar {
  background: linear-gradient(180deg, var(--gis-accent), var(--gis-accent-strong));
}

.msg--user .msg__avatar {
  background: linear-gradient(180deg, var(--gis-risk-low), var(--gis-risk-low));
}

.msg__bubble {
  max-width: 76%;
}

.msg--ai .msg__bubble {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(196, 216, 245, 0.7);
  border-radius: 16px;
  border-top-left-radius: 4px;
}

.msg--user .msg__bubble {
  background: linear-gradient(180deg, rgba(143, 206, 255, 0.2), rgba(90, 168, 255, 0.14));
  border: 1px solid rgba(159, 197, 244, 0.78);
  border-radius: 16px;
  border-top-right-radius: 4px;
}

.msg__text {
  padding: 10px 14px;
  font-size: 14px;
  color: var(--gis-text-primary);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.msg__status {
  padding: 10px 14px;
  font-size: 13px;
  color: var(--gis-text-muted);
}

.msg__thinking {
  margin: 0 14px 14px;
  padding: 10px;
  background: rgba(248, 252, 255, 0.96);
  border-radius: 12px;
  border-left: 2px solid rgba(90, 168, 255, 0.72);
}

.msg__thinking summary {
  font-size: 11px;
  font-weight: 600;
  color: var(--gis-text-muted);
  cursor: pointer;
  margin-bottom: 6px;
}

.msg__thinking-text {
  font-size: 12px;
  color: var(--gis-text-secondary);
  line-height: 1.6;
  white-space: pre-wrap;
  max-height: 160px;
  overflow-y: auto;
}

.msg__sources {
  margin: 0 14px 14px;
}

.msg__sources-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--gis-text-muted);
  margin-bottom: 8px;
}

.msg__source-item {
  padding: 8px 10px;
  background: rgba(244, 249, 255, 0.92);
  border-radius: 10px;
  margin-bottom: 6px;
}

.msg__source-item:last-child {
  margin-bottom: 0;
}

.msg__source-title {
  font-size: 13px;
  color: var(--gis-text-primary);
  font-weight: 500;
  display: block;
}

.msg__source-meta {
  font-size: 11px;
  color: var(--gis-text-muted);
}

.ai-panel__quick {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 16px 0;
}

.quick-chip {
  padding: 6px 14px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-secondary);
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}

.quick-chip:active {
  background: rgba(226, 239, 255, 0.9);
}

.quick-chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ai-panel__input {
  padding: 12px 16px;
  padding-bottom: calc(12px + env(safe-area-inset-bottom));
  background: rgba(255, 255, 255, 0.98);
  border-top: 1px solid rgba(196, 216, 245, 0.7);
}

.ai-panel__input :deep(.el-textarea__inner) {
  border-radius: 12px;
  background: rgba(248, 251, 255, 0.9);
  font-size: 14px;
}

.ai-panel__input-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 10px;
}

.panel-slide-enter-active,
.panel-slide-leave-active {
  transition: transform 0.28s ease, opacity 0.28s ease;
}

.panel-slide-enter-from,
.panel-slide-leave-to {
  opacity: 0;
  transform: translateY(100%);
}
</style>
