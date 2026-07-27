<template>
  <div class="emergency-page">
    <PageHeader title="紧急呼救" subtitle="快速上报紧急事件" />
    <main class="page-content">
      <div class="location-section">
        <div class="section-card">
          <div class="section-header">
            <span class="section-icon">📍</span>
            <span class="section-title">当前位置</span>
          </div>
          <div class="location-info">
            <div class="location-coords">
              <span class="coord-label">经度</span>
              <span class="coord-value">{{ currentLocation.lng || '获取中...' }}</span>
            </div>
            <div class="location-coords">
              <span class="coord-label">纬度</span>
              <span class="coord-value">{{ currentLocation.lat || '获取中...' }}</span>
            </div>
          </div>
          <button class="refresh-btn" @click="refreshLocation">
            <span class="btn-icon">🔄</span>
            <span>刷新位置</span>
          </button>
        </div>
      </div>

      <div class="elderly-section">
        <div class="section-card">
          <div class="section-header">
            <span class="section-icon">👴</span>
            <span class="section-title">选择老人</span>
          </div>
          <div class="elderly-list">
            <div
              v-for="elderly in elderlyList"
              :key="elderly.id"
              class="elderly-item"
              :class="{ 'elderly-item--selected': selectedElderly?.id === elderly.id }"
              @click="selectElderly(elderly)"
            >
              <div class="elderly-avatar">
                <span>{{ elderly.name?.charAt(0) || '老' }}</span>
              </div>
              <div class="elderly-info">
                <span class="elderly-name">{{ elderly.name }}</span>
                <span class="elderly-risk" :class="getRiskClass(elderly.risk_level)">
                  {{ elderly.risk_level || '未知' }}
                </span>
              </div>
              <div class="elderly-actions">
                <div class="elderly-select">
                  <span v-if="selectedElderly?.id === elderly.id" class="check-icon">✓</span>
                </div>
                <svg class="elderly-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" @click.stop="viewElderlyDetail(elderly)">
                  <path d="M9 18l6-6-6-6"/>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="type-section">
        <div class="section-card">
          <div class="section-header">
            <span class="section-icon">⚠️</span>
            <span class="section-title">事件类型</span>
          </div>
          <div class="type-grid">
            <button
              v-for="type in eventTypes"
              :key="type.value"
              class="type-btn"
              :class="{ 'type-btn--selected': selectedType === type.value, [`type-btn--${type.value}`]: true }"
              @click="selectedType = type.value"
            >
              <span class="type-icon">{{ type.icon }}</span>
              <span class="type-label">{{ type.label }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="desc-section">
        <div class="section-card">
          <div class="section-header">
            <span class="section-icon">📝</span>
            <span class="section-title">事件描述</span>
          </div>
          <textarea
            v-model="eventDesc"
            class="desc-input"
            placeholder="请简要描述事件情况..."
            maxlength="200"
          ></textarea>
          <span class="desc-count">{{ eventDesc.length }}/200</span>
        </div>
      </div>

      <div class="emergency-btn-section">
        <button
          class="emergency-btn"
          :class="{ 'emergency-btn--active': isCalling }"
          :disabled="!canSubmit"
          @click="submitEmergency"
        >
          <span v-if="!isCalling" class="btn-icon">🚨</span>
          <span class="btn-text">{{ isCalling ? '呼救中...' : '一键呼救' }}</span>
        </button>
        <p class="emergency-tip">点击后将立即通知紧急联系人</p>
      </div>

      <div class="contacts-section" v-if="contactList.length">
        <div class="section-card">
          <div class="section-header">
            <span class="section-icon">📞</span>
            <span class="section-title">紧急联系人</span>
          </div>
          <div class="contact-list">
            <div
              v-for="contact in contactList"
              :key="contact.id"
              class="contact-item"
              @click="callContact(contact)"
            >
              <div class="contact-avatar">
                <span>{{ contact.name?.charAt(0) || '家' }}</span>
              </div>
              <div class="contact-info">
                <span class="contact-name">{{ contact.name }}</span>
                <span class="contact-relation">{{ contact.relation || '家属' }}</span>
              </div>
              <div class="contact-call">
                <span class="call-icon">📱</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <div v-if="showSuccess" class="success-modal">
      <div class="modal-content">
        <div class="success-icon">✓</div>
        <h3 class="modal-title">呼救成功</h3>
        <p class="modal-desc">紧急事件已上报，工作人员将尽快到达</p>
        <button class="modal-btn" @click="closeSuccess">确定</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { elderlyApi, familyApi, emergencyApi } from '@/api'
import PageHeader from '@/components/PageHeader.vue'

const router = useRouter()
const currentLocation = ref({ lng: '', lat: '' })
const elderlyList = ref([])
const selectedElderly = ref(null)
const selectedType = ref('')
const eventDesc = ref('')
const contactList = ref([])
const isCalling = ref(false)
const showSuccess = ref(false)

const eventTypes = [
  { value: 'fall', label: '跌倒', icon: '💀' },
  { value: 'heart', label: '心脏病', icon: '❤️' },
  { value: 'stroke', label: '中风', icon: '🧠' },
  { value: 'fire', label: '火灾', icon: '🔥' },
  { value: 'accident', label: '意外', icon: '⚠️' },
  { value: 'other', label: '其他', icon: '📞' }
]

const canSubmit = computed(() => {
  return selectedElderly.value && selectedType.value && currentLocation.value.lng && currentLocation.value.lat
})

function getRiskClass(risk) {
  if (!risk) return 'risk-unknown'
  if (risk.includes('高')) return 'risk-high'
  if (risk.includes('中')) return 'risk-medium'
  if (risk.includes('低')) return 'risk-low'
  return 'risk-unknown'
}

function refreshLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        currentLocation.value = {
          lng: position.coords.longitude.toFixed(6),
          lat: position.coords.latitude.toFixed(6)
        }
        ElMessage.success('位置已更新')
      },
      (error) => {
        ElMessage.error('获取位置失败')
        console.error('Geolocation error:', error)
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
    )
  } else {
    ElMessage.warning('浏览器不支持定位')
  }
}

function selectElderly(elderly) {
  selectedElderly.value = elderly
  loadContacts(elderly.id)
}

function viewElderlyDetail(elderly) {
  router.push(`/elderly-detail/${elderly.id}`)
}

async function loadElderly() {
  try {
    const response = await elderlyApi.getList({ limit: 20 })
    if (response?.features) {
      elderlyList.value = response.features.map(f => ({
        ...f.properties,
        lng: f.geometry?.coordinates?.[0],
        lat: f.geometry?.coordinates?.[1]
      })) || []
    } else {
      elderlyList.value = response?.data || []
    }
    if (elderlyList.value.length > 0) {
      selectedElderly.value = elderlyList.value[0]
      loadContacts(elderlyList.value[0].id)
    }
  } catch (error) {
    console.error('Load elderly failed:', error)
  }
}

async function loadContacts(elderlyId) {
  try {
    const response = await familyApi.getByElderly(elderlyId)
    if (response?.features) {
      contactList.value = response.features.map(f => f.properties || f)
    } else {
      contactList.value = response?.data || []
    }
  } catch (error) {
    console.error('Load contacts failed:', error)
  }
}

function callContact(contact) {
  if (contact.phone) {
    window.location.href = `tel:${contact.phone}`
  }
}

async function submitEmergency() {
  if (!canSubmit.value) {
    ElMessage.warning('请填写完整信息')
    return
  }

  isCalling.value = true

  try {
    const data = {
      elderly_id: selectedElderly.value.id,
      type: selectedType.value,
      description: eventDesc.value || '紧急事件',
      lng: currentLocation.value.lng,
      lat: currentLocation.value.lat,
      alarm_level: 'high'
    }

    await emergencyApi.create(data)
    showSuccess.value = true
  } catch (error) {
    ElMessage.error('呼救失败，请重试')
    console.error('Submit emergency failed:', error)
  } finally {
    isCalling.value = false
  }
}

function closeSuccess() {
  showSuccess.value = false
  selectedType.value = ''
  eventDesc.value = ''
}

onMounted(() => {
  refreshLocation()
  loadElderly()
})
</script>

<style scoped>
.emergency-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background:
    radial-gradient(circle at 14% 10%, rgba(239, 91, 104, 0.1), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(255, 220, 220, 0.3), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.emergency-page :deep(.page-header) {
  background:
    radial-gradient(circle at 20% 0%, rgba(255, 141, 150, 0.4), transparent 40%),
    radial-gradient(circle at 80% 0%, rgba(239, 91, 104, 0.3), transparent 40%),
    linear-gradient(135deg, #ff8d96 0%, var(--gis-risk-high) 100%);
}

.page-content {
  padding: 16px;
  padding-bottom: 110px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 20px;
  box-shadow: var(--gis-shadow-sm);
}

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.section-icon {
  font-size: 20px;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.location-info {
  display: flex;
  gap: 20px;
  margin-bottom: 16px;
}

.location-coords {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.coord-label {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.coord-value {
  font-size: 16px;
  font-weight: 600;
  color: var(--gis-text-primary);
  font-family: monospace;
}

.refresh-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 12px;
  background: rgba(244, 249, 255, 0.9);
  border: none;
  border-radius: var(--gis-radius-sm);
  font-size: 14px;
  color: var(--gis-text-secondary);
  font-weight: 500;
  transition: all 0.2s;
}

.refresh-btn:active {
  background: rgba(226, 239, 255, 0.9);
  transform: scale(0.98);
}

.elderly-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.elderly-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(248, 251, 255, 0.9);
  border-radius: var(--gis-radius-sm);
  border: 2px solid transparent;
  transition: all 0.2s;
}

.elderly-item--selected {
  background: var(--gis-accent-soft);
  border-color: var(--gis-accent-strong);
}

.elderly-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--gis-accent-strong) 0%, var(--gis-accent-strong) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 18px;
  font-weight: 600;
}

.elderly-info {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12px;
}

.elderly-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.elderly-risk {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 500;
}

.risk-high {
  background: rgba(239, 91, 104, 0.14);
  color: var(--gis-risk-high);
}

.risk-medium {
  background: rgba(255, 181, 74, 0.18);
  color: var(--gis-risk-medium);
}

.risk-low {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.risk-unknown {
  background: rgba(244, 249, 255, 0.9);
  color: var(--gis-text-muted);
}

.elderly-select {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid var(--gis-border);
  display: flex;
  align-items: center;
  justify-content: center;
}

.elderly-item--selected .elderly-select {
  background: var(--gis-accent-strong);
  border-color: var(--gis-accent-strong);
}

.check-icon {
  color: #fff;
  font-size: 14px;
  font-weight: bold;
}

.type-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.type-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px 8px;
  background: rgba(248, 251, 255, 0.9);
  border: 2px solid transparent;
  border-radius: var(--gis-radius-sm);
  transition: all 0.2s;
}

.type-btn--selected {
  background: rgba(239, 91, 104, 0.1);
  border-color: var(--gis-risk-high);
}

.type-icon {
  font-size: 28px;
}

.type-label {
  font-size: 12px;
  color: var(--gis-text-secondary);
  font-weight: 500;
}

.type-btn--selected .type-label {
  color: var(--gis-risk-high);
}

.desc-input {
  width: 100%;
  min-height: 100px;
  padding: 12px;
  border: 1px solid var(--gis-border);
  border-radius: var(--gis-radius-sm);
  font-size: 14px;
  color: var(--gis-text-primary);
  background: rgba(248, 251, 255, 0.9);
  resize: none;
  box-sizing: border-box;
}

.desc-input:focus {
  outline: none;
  border-color: var(--gis-accent-strong);
}

.desc-count {
  display: block;
  text-align: right;
  font-size: 12px;
  color: var(--gis-text-muted);
  margin-top: 8px;
}

.emergency-btn-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 20px 0;
}

.emergency-btn {
  width: 100%;
  max-width: 280px;
  height: 72px;
  border-radius: 36px;
  background: linear-gradient(135deg, var(--gis-risk-high) 0%, var(--gis-risk-high) 100%);
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #fff;
  font-size: 20px;
  font-weight: 700;
  box-shadow: 0 8px 24px rgba(239, 91, 104, 0.4);
  transition: all 0.3s;
}

.emergency-btn:active:not(:disabled) {
  transform: scale(0.96);
  box-shadow: 0 4px 12px rgba(239, 91, 104, 0.3);
}

.emergency-btn:disabled {
  background: rgba(209, 217, 224, 0.8);
  box-shadow: none;
}

.emergency-btn--active {
  animation: pulse 1s infinite;
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1);
    box-shadow: 0 8px 24px rgba(239, 91, 104, 0.4);
  }
  50% {
    transform: scale(1.02);
    box-shadow: 0 12px 32px rgba(239, 91, 104, 0.6);
  }
}

.btn-icon {
  font-size: 28px;
}

.btn-text {
  font-size: 20px;
}

.emergency-tip {
  font-size: 12px;
  color: var(--gis-text-muted);
  margin: 0;
}

.contact-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.contact-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(248, 251, 255, 0.9);
  border-radius: var(--gis-radius-sm);
  transition: all 0.2s;
}

.contact-item:active {
  background: rgba(226, 239, 255, 0.8);
}

.contact-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--gis-risk-low) 0%, var(--gis-risk-low) 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 18px;
  font-weight: 600;
}

.contact-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.contact-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.contact-relation {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.contact-call {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(45, 184, 143, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
}

.call-icon {
  font-size: 20px;
}

.success-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.modal-content {
  width: 80%;
  max-width: 320px;
  background: rgba(255, 255, 255, 0.98);
  border-radius: var(--gis-radius-lg);
  padding: 40px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.success-icon {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
  font-size: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin: 0;
}

.modal-desc {
  font-size: 14px;
  color: var(--gis-text-muted);
  text-align: center;
  margin: 0;
}

.modal-btn {
  width: 100%;
  padding: 14px;
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  border: none;
  border-radius: var(--gis-radius-sm);
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  box-shadow: 0 10px 18px rgba(61, 125, 245, 0.2);
  transition: all 0.2s;
}

.modal-btn:active {
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
}
</style>