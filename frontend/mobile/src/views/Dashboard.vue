<template>
  <div class="dashboard-page">
    <PageHeader title="家属关怀" :subtitle="currentTime">
      <template #actions>
        <button class="refresh-btn" @click="manualRefresh" :disabled="refreshing">
          <svg v-if="!refreshing" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            <path d="M3 3v5h5"/>
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
            <path d="M16 21h5v-5"/>
          </svg>
          <svg v-else class="spinning" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
          </svg>
        </button>
      </template>
    </PageHeader>

    <div class="quick-actions">
      <router-link to="/emergency" class="quick-action quick-action--primary">
        <div class="quick-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
        </div>
        <span>紧急呼救</span>
      </router-link>
      <router-link to="/elderly" class="quick-action">
        <div class="quick-icon" style="--c:var(--gis-accent-strong)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </div>
        <span>老人关怀</span>
      </router-link>
      <router-link to="/map" class="quick-action">
        <div class="quick-icon" style="--c:var(--gis-accent)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
            <circle cx="12" cy="10" r="3"/>
          </svg>
        </div>
        <span>地图图层</span>
      </router-link>
    </div>

    <div class="stats-row">
      <div class="stat-card" style="--accent: var(--gis-accent-strong)" @click="goToElderly">
        <div class="stat-icon">👵</div>
        <div class="stat-info">
          <span class="stat-label">服务老人</span>
          <strong class="stat-value">{{ formatCount(overview.total_elderly) }}</strong>
        </div>
        <svg class="stat-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </div>
      <div class="stat-card" style="--accent: var(--gis-accent)" @click="goToFacilities">
        <div class="stat-icon">🏠</div>
        <div class="stat-info">
          <span class="stat-label">养老机构</span>
          <strong class="stat-value">{{ formatCount(overview.total_facilities) }}</strong>
        </div>
        <svg class="stat-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </div>
    </div>

    <div class="stats-row">
      <div class="stat-card" style="--accent: var(--gis-risk-high)" @click="goToAlarms">
        <div class="stat-icon">🚨</div>
        <div class="stat-info">
          <span class="stat-label">今日告警</span>
          <strong class="stat-value">{{ formatCount(realtimeStatus.today_alarms) }}</strong>
        </div>
        <svg class="stat-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </div>
      <div class="stat-card" style="--accent: var(--gis-risk-low)" @click="goToEmergency">
        <div class="stat-icon">🏥</div>
        <div class="stat-info">
          <span class="stat-label">待处置</span>
          <strong class="stat-value">{{ formatCount(overview.pending_emergencies) }}</strong>
        </div>
        <svg class="stat-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </div>
    </div>

    <div class="recent-alarms-section">
      <div class="section-header">
        <span class="section-title">最新告警</span>
        <router-link to="/alarms" class="section-link">查看全部</router-link>
      </div>
      <div v-if="recentAlarms.length" class="alarm-list">
        <div
          v-for="item in recentAlarms"
          :key="item.id"
          class="alarm-item"
          @click="goToAlarmDetail(item.id)"
        >
          <div class="alarm-icon" :class="getAlarmLevelClass(item.level)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
          </div>
          <div class="alarm-info">
            <span class="alarm-type">{{ item.type }}</span>
            <span class="alarm-time">{{ formatTime(item.trigger_time) }}</span>
          </div>
          <span class="alarm-level" :class="getAlarmLevelClass(item.level)">{{ item.level }}</span>
        </div>
      </div>
      <div v-else class="empty-alarms">
        <p>暂无告警</p>
      </div>
    </div>

    <div class="bottom-space"></div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { dashboardApi, alarmApi } from '@/api'
import PageHeader from '@/components/PageHeader.vue'

const router = useRouter()

const overview = ref({})
const realtimeStatus = ref({})
const recentAlarms = ref([])
const refreshing = ref(false)
const currentTime = ref('')

let timer = null

const updateTime = () => {
  const now = new Date()
  const pad = value => String(value).padStart(2, '0')
  currentTime.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function formatCount(value) {
  const numeric = Number(value) || 0
  return numeric.toLocaleString('zh-CN')
}

function formatTime(value) {
  if (!value) return '-'
  return dayjs(value).format('MM-DD HH:mm')
}

function getAlarmLevelClass(level) {
  if (!level) return 'alarm-level-info'
  if (String(level).includes('高') || String(level).includes('red')) return 'alarm-level-danger'
  if (String(level).includes('中') || String(level).includes('orange')) return 'alarm-level-warning'
  return 'alarm-level-success'
}

function goToAlarmDetail(id) {
  router.push(`/alarm-detail/${id}`)
}

function goToElderly() {
  router.push('/elderly')
}

function goToFacilities() {
  router.push('/facilities')
}

function goToAlarms() {
  router.push('/alarms')
}

function goToEmergency() {
  router.push('/emergency')
}

async function loadData() {
  try {
    const [overviewRes, statusRes] = await Promise.all([
      dashboardApi.getOverview(),
      dashboardApi.getRealtimeStatus()
    ])
    overview.value = overviewRes || {}
    realtimeStatus.value = statusRes || {}
  } catch (error) {
    console.error('load overview failed:', error)
  }

  try {
    const response = await alarmApi.getRecent({ limit: 5 })
    recentAlarms.value = response?.features?.map(f => f.properties) || response?.data || []
  } catch (error) {
    console.error('load recent alarms failed:', error)
    try {
      const mapLayersRes = await dashboardApi.getMapLayers({
        bbox: '114.5,25.6,115.2,26.2',
        zoom: 12,
        windowHours: 24,
        layers: 'alarms'
      })
      const alarmFeatures = mapLayersRes?.data?.layers?.alarms?.features || mapLayersRes?.layers?.alarms?.features || []
      recentAlarms.value = alarmFeatures
        .map(f => f.properties || f)
        .sort((a, b) => dayjs(b.trigger_time).valueOf() - dayjs(a.trigger_time).valueOf())
        .slice(0, 5)
    } catch (e) {
      recentAlarms.value = []
    }
  }
}

async function manualRefresh() {
  refreshing.value = true
  try {
    await loadData()
  } finally {
    refreshing.value = false
  }
}

onMounted(() => {
  updateTime()
  timer = setInterval(updateTime, 60000)
  loadData()
})

onUnmounted(() => {
  if (timer) {
    clearInterval(timer)
  }
})
</script>

<style scoped>
.dashboard-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background:
    radial-gradient(circle at 14% 10%, rgba(140, 198, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(214, 237, 255, 0.5), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.dashboard-page :deep(.page-header) {
  background:
    radial-gradient(circle at 20% 0%, rgba(90, 168, 255, 0.4), transparent 40%),
    radial-gradient(circle at 80% 0%, rgba(55, 125, 245, 0.3), transparent 40%),
    linear-gradient(135deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
}

.refresh-btn {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--gis-radius-sm);
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  backdrop-filter: blur(10px);
  cursor: pointer;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
}

.refresh-btn:active {
  background: rgba(255, 255, 255, 0.3);
  transform: scale(0.95);
}

.refresh-btn .spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.quick-actions {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--gis-gap-sm);
  margin-bottom: 16px;
}

.quick-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px 4px;
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  text-decoration: none;
  box-shadow: var(--gis-shadow-sm);
}

.quick-action:active {
  background: rgba(244, 249, 255, 0.95);
}

.quick-action--primary {
  background: linear-gradient(135deg, rgba(239, 91, 104, 0.1), rgba(239, 91, 104, 0.05));
  border-color: rgba(239, 91, 104, 0.3);
}

.quick-action--primary .quick-icon {
  width: 48px;
  height: 48px;
  background: linear-gradient(135deg, var(--gis-risk-high) 0%, #d94855 100%);
  color: #fff;
  box-shadow: 0 4px 12px rgba(239, 91, 104, 0.4);
}

.quick-action--primary span {
  color: var(--gis-risk-high);
  font-weight: 600;
}

.quick-icon {
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: color-mix(in srgb, var(--c) 14%, white);
  color: var(--c);
}

.quick-action span {
  font-size: 12px;
  color: var(--gis-text-secondary);
  font-weight: 500;
}

.stats-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--gis-gap-sm);
  margin-bottom: 12px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid rgba(196, 216, 245, 0.7);
  border-radius: var(--gis-radius-sm);
  box-shadow: 0 10px 20px rgba(104, 147, 214, 0.08);
}

.stat-icon {
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  font-size: 22px;
  background: color-mix(in srgb, var(--accent) 14%, white);
  color: var(--accent);
}

.stat-info {
  flex: 1;
}

.stat-value {
  font-size: 26px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--gis-text-primary);
  font-family: var(--font-number);
  letter-spacing: 0;
  display: block;
}

.stat-label {
  font-size: 13px;
  color: var(--gis-text-muted);
  margin-top: 4px;
}

.stat-arrow {
  color: var(--gis-text-muted);
  flex-shrink: 0;
}

.recent-alarms-section {
  margin-top: 8px;
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 16px;
  box-shadow: var(--gis-shadow-sm);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.section-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--gis-text-primary);
}

.section-link {
  font-size: 12px;
  color: var(--gis-accent-strong);
  text-decoration: none;
}

.alarm-list {
  display: flex;
  flex-direction: column;
  gap: var(--gis-gap-sm);
}

.alarm-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(248, 251, 255, 0.9);
  border-radius: var(--gis-radius-sm);
  cursor: pointer;
}

.alarm-item:active {
  background: rgba(226, 239, 255, 0.8);
}

.alarm-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
}

.alarm-level-danger {
  background: rgba(239, 91, 104, 0.14);
  color: var(--gis-risk-high);
}

.alarm-level-warning {
  background: rgba(255, 181, 74, 0.18);
  color: var(--gis-risk-medium);
}

.alarm-level-success {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.alarm-level-info {
  background: rgba(90, 168, 255, 0.18);
  color: var(--gis-accent-strong);
}

.alarm-info {
  flex: 1;
}

.alarm-type {
  font-size: 14px;
  color: var(--gis-text-primary);
  display: block;
}

.alarm-time {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.alarm-level {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
}

.empty-alarms {
  text-align: center;
  padding: 20px;
  color: var(--gis-text-muted);
  font-size: 13px;
}

.bottom-space {
  height: 20px;
}
</style>
