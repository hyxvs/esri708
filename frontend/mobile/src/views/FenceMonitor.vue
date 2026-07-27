<template>
  <div class="fence-page">
    <header class="page-header">
      <div class="header-content">
        <h1 class="page-title">电子围栏</h1>
        <span class="page-subtitle">老人活动范围监控</span>
      </div>
    </header>

    <main class="page-content">
      <div class="stats-section">
        <div class="stat-card">
          <span class="stat-icon">🔒</span>
          <div class="stat-info">
            <span class="stat-value">{{ fenceStats.total }}</span>
            <span class="stat-label">围栏总数</span>
          </div>
        </div>
        <div class="stat-card stat-card--warning">
          <span class="stat-icon">⚠️</span>
          <div class="stat-info">
            <span class="stat-value">{{ fenceStats.alarm }}</span>
            <span class="stat-label">越界告警</span>
          </div>
        </div>
        <div class="stat-card stat-card--success">
          <span class="stat-icon">✅</span>
          <div class="stat-info">
            <span class="stat-value">{{ fenceStats.normal }}</span>
            <span class="stat-label">正常监控</span>
          </div>
        </div>
      </div>

      <div class="filter-section">
        <div class="filter-tabs">
          <button
            v-for="tab in filterTabs"
            :key="tab.value"
            class="filter-tab"
            :class="{ 'filter-tab--active': activeFilter === tab.value }"
            @click="activeFilter = tab.value"
          >
            <span class="tab-icon">{{ tab.icon }}</span>
            <span class="tab-label">{{ tab.label }}</span>
          </button>
        </div>
      </div>

      <div v-if="fences.length" class="fence-list">
        <div
          v-for="fence in filteredFences"
          :key="fence.id"
          class="fence-card"
          :class="{ 'fence-card--alarm': fence.status === 'alarm' }"
          @click="showDetail(fence)"
        >
          <div class="fence-header">
            <div class="fence-icon" :class="getFenceClass(fence.status)">
              <span>{{ getFenceIcon(fence.status) }}</span>
            </div>
            <div class="fence-info">
              <h3 class="fence-name">{{ fence.elderly_name || '未绑定老人' }}</h3>
              <span class="fence-status" :class="getFenceClass(fence.status)">
                {{ getStatusLabel(fence.status) }}
              </span>
            </div>
            <div class="fence-status-icon">
              <span v-if="fence.status === 'alarm'" class="alarm-icon">⚠️</span>
            </div>
          </div>
          <div class="fence-body">
            <div class="fence-detail">
              <span class="detail-icon">📍</span>
              <span class="detail-text">半径 {{ fence.radius || 500 }} 米</span>
            </div>
            <div class="fence-detail">
              <span class="detail-icon">📅</span>
              <span class="detail-text">{{ fence.created_at ? formatDate(fence.created_at) : '未知时间' }}</span>
            </div>
            <div class="fence-detail">
              <span class="detail-icon">👴</span>
              <span class="detail-text">老人ID: {{ fence.elderly_id || '-' }}</span>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="empty-state">
        <div class="empty-icon">🔒</div>
        <p class="empty-text">暂无电子围栏</p>
        <p class="empty-hint">请在后台为老人设置活动范围</p>
      </div>
    </main>

    <div v-if="showDetailModal" class="detail-modal">
      <div class="modal-content">
        <button class="close-btn" @click="showDetailModal = false">✕</button>
        <div class="detail-header">
          <div class="detail-icon" :class="getFenceClass(selectedFence?.status)">
            <span>{{ getFenceIcon(selectedFence?.status) }}</span>
          </div>
          <div class="detail-title-group">
            <h2 class="detail-title">{{ selectedFence?.elderly_name || '围栏详情' }}</h2>
            <span class="detail-status" :class="getFenceClass(selectedFence?.status)">
              {{ getStatusLabel(selectedFence?.status) }}
            </span>
          </div>
        </div>
        <div class="detail-body">
          <div class="detail-row">
            <span class="detail-label">老人姓名</span>
            <span class="detail-value">{{ selectedFence?.elderly_name || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">围栏半径</span>
            <span class="detail-value">{{ selectedFence?.radius || '-' }} 米</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">中心点经度</span>
            <span class="detail-value">{{ selectedFence?.center_lng || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">中心点纬度</span>
            <span class="detail-value">{{ selectedFence?.center_lat || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">创建时间</span>
            <span class="detail-value">{{ selectedFence?.created_at ? formatDate(selectedFence.created_at) : '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">状态</span>
            <span class="detail-value">
              <span class="status-tag" :class="getFenceClass(selectedFence?.status)">
                {{ getStatusLabel(selectedFence?.status) }}
              </span>
            </span>
          </div>
        </div>
        <div class="detail-footer">
          <button class="detail-btn" @click="viewOnMap(selectedFence)">
            <span>🗺️</span>
            <span>查看范围</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { fenceApi } from '@/api'

const router = useRouter()

const fences = ref([])
const activeFilter = ref('all')
const showDetailModal = ref(false)
const selectedFence = ref(null)

const filterTabs = [
  { value: 'all', label: '全部', icon: '🔒' },
  { value: 'normal', label: '正常', icon: '✅' },
  { value: 'alarm', label: '越界', icon: '⚠️' }
]

const fenceStats = computed(() => {
  const total = fences.value.length
  const alarm = fences.value.filter(f => f.status === 'alarm').length
  const normal = total - alarm
  return { total, alarm, normal }
})

const filteredFences = computed(() => {
  if (activeFilter.value === 'all') return fences.value
  return fences.value.filter(f => f.status === activeFilter.value)
})

function getFenceClass(status) {
  if (!status) return 'fence-normal'
  if (status === 'alarm') return 'fence-alarm'
  return 'fence-normal'
}

function getFenceIcon(status) {
  if (!status) return '✅'
  if (status === 'alarm') return '⚠️'
  return '✅'
}

function getStatusLabel(status) {
  if (!status) return '正常'
  if (status === 'alarm') return '越界告警'
  return '正常监控'
}

function formatDate(dateStr) {
  try {
    const date = new Date(dateStr)
    return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
  } catch {
    return dateStr
  }
}

function showDetail(fence) {
  selectedFence.value = fence
  showDetailModal.value = true
}

function viewOnMap(fence) {
  if (fence?.center_lng && fence?.center_lat) {
    router.push({
      path: '/map',
      query: {
        lng: fence.center_lng,
        lat: fence.center_lat,
        name: fence.elderly_name,
        radius: fence.radius
      }
    })
    showDetailModal.value = false
  }
}

async function loadFences() {
  try {
    const response = await fenceApi.getList({ limit: 50 })
    if (response?.features) {
      fences.value = response.features.map(f => f.properties || f)
    } else {
      fences.value = response?.data || []
    }
  } catch (error) {
    console.error('Load fences failed:', error)
  }
}

onMounted(() => {
  loadFences()
})
</script>

<style scoped>
.fence-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background:
    radial-gradient(circle at 14% 10%, rgba(140, 198, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(214, 237, 255, 0.5), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.page-header {
  background:
    radial-gradient(circle at 20% 0%, rgba(90, 168, 255, 0.4), transparent 40%),
    radial-gradient(circle at 80% 0%, rgba(55, 125, 245, 0.3), transparent 40%),
    linear-gradient(135deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  padding: 60px 24px 32px;
}

.header-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-title {
  font-size: 28px;
  font-weight: 700;
  color: #fff;
  margin: 0;
}

.page-subtitle {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.85);
}

.page-content {
  padding: 16px;
}

.stats-section {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.stat-card {
  flex: 1;
  background: rgba(255, 255, 255, 0.9);
  border-radius: var(--gis-radius-sm);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: var(--gis-shadow-sm);
}

.stat-card--warning {
  background: rgba(239, 91, 104, 0.12);
}

.stat-card--success {
  background: rgba(45, 184, 143, 0.14);
}

.stat-icon {
  font-size: 24px;
}

.stat-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
  font-family: var(--font-number);
}

.stat-label {
  font-size: 11px;
  color: var(--gis-text-muted);
}

.filter-section {
  margin-bottom: 16px;
}

.filter-tabs {
  display: flex;
  gap: 8px;
}

.filter-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 12px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid var(--gis-border);
  border-radius: var(--gis-radius-sm);
  font-size: 13px;
  color: var(--gis-text-muted);
  transition: all 0.2s;
}

.filter-tab--active {
  background: var(--gis-accent-soft);
  border-color: var(--gis-accent-strong);
  color: var(--gis-accent-strong);
}

.tab-icon {
  font-size: 16px;
}

.fence-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.fence-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 20px;
  box-shadow: var(--gis-shadow-sm);
  transition: all 0.2s;
}

.fence-card--alarm {
  background: rgba(239, 91, 104, 0.1);
  border-color: rgba(239, 91, 104, 0.3);
}

.fence-card:active {
  transform: scale(0.99);
}

.fence-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.fence-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
}

.fence-normal {
  background: linear-gradient(135deg, rgba(45, 184, 143, 0.18), rgba(45, 184, 143, 0.08));
}

.fence-alarm {
  background: linear-gradient(135deg, rgba(239, 91, 104, 0.14), rgba(239, 91, 104, 0.08));
}

.fence-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fence-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin: 0;
}

.fence-status {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 500;
}

.fence-normal .fence-status {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.fence-alarm .fence-status {
  background: rgba(239, 91, 104, 0.14);
  color: var(--gis-risk-high);
}

.fence-status-icon {
  width: 24px;
  height: 24px;
}

.alarm-icon {
  font-size: 20px;
  animation: blink 1s infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.fence-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.fence-detail {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-icon {
  font-size: 14px;
}

.detail-text {
  font-size: 14px;
  color: var(--gis-text-secondary);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
}

.empty-icon {
  font-size: 64px;
  margin-bottom: 16px;
}

.empty-text {
  font-size: 18px;
  font-weight: 600;
  color: var(--gis-text-primary);
  margin: 0 0 8px;
}

.empty-hint {
  font-size: 14px;
  color: var(--gis-text-muted);
  margin: 0;
}

.detail-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: flex-end;
  z-index: 2000;
}

.modal-content {
  width: 100%;
  background: rgba(255, 255, 255, 0.98);
  border-radius: var(--gis-radius-lg) var(--gis-radius-lg) 0 0;
  padding: 24px;
  padding-bottom: calc(110px + env(safe-area-inset-bottom));
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(244, 249, 255, 0.9);
  border: none;
  font-size: 16px;
  color: var(--gis-text-muted);
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.detail-icon {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32px;
}

.detail-title-group {
  flex: 1;
}

.detail-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin: 0 0 8px;
}

.detail-status {
  font-size: 13px;
  padding: 4px 12px;
  border-radius: 20px;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 24px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0;
  border-bottom: 1px solid rgba(198, 218, 246, 0.72);
}

.detail-label {
  font-size: 14px;
  color: var(--gis-text-muted);
}

.detail-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.status-tag {
  padding: 4px 12px;
  border-radius: 20px;
  font-size: 12px;
}

.detail-footer {
  display: flex;
}

.detail-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  border-radius: var(--gis-radius-sm);
  border: none;
  font-size: 16px;
  font-weight: 600;
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  color: #fff;
  box-shadow: var(--gis-shadow-md);
}

.detail-btn:active {
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
}
</style>