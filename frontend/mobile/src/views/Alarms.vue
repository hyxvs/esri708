<template>
  <div class="alarms-page">
    <header class="page-header">
      <h2>告警记录</h2>
      <div class="filter-row">
        <el-select v-model="filterStatus" placeholder="全部状态" size="small" class="filter-select">
          <el-option label="全部" value="" />
          <el-option label="待处理" value="pending" />
          <el-option label="处理中" value="processing" />
          <el-option label="已完成" value="completed" />
        </el-select>
        <el-select v-model="filterLevel" placeholder="全部等级" size="small" class="filter-select">
          <el-option label="全部" value="" />
          <el-option label="高" value="high" />
          <el-option label="中" value="medium" />
          <el-option label="低" value="low" />
        </el-select>
      </div>
    </header>

    <div class="alarm-stats">
      <div class="alarm-stat-item alarm-stat-danger">
        <span class="alarm-stat-value">{{ highCount }}</span>
        <span class="alarm-stat-label">高风险</span>
      </div>
      <div class="alarm-stat-item alarm-stat-warning">
        <span class="alarm-stat-value">{{ mediumCount }}</span>
        <span class="alarm-stat-label">中风险</span>
      </div>
      <div class="alarm-stat-item alarm-stat-success">
        <span class="alarm-stat-value">{{ lowCount }}</span>
        <span class="alarm-stat-label">低风险</span>
      </div>
    </div>

    <div class="alarm-list">
      <div
        v-for="item in filteredAlarms"
        :key="item.id"
        class="alarm-card"
        @click="goToDetail(item.id)"
      >
        <div class="alarm-card-header">
          <div class="alarm-type-row">
            <span class="alarm-type">{{ item.type }}</span>
            <span class="alarm-level-tag" :class="getLevelClass(item.level)">{{ item.level }}</span>
          </div>
          <span class="alarm-time">{{ formatTime(item.trigger_time) }}</span>
        </div>
        <div class="alarm-card-body">
          <div class="alarm-info-row">
            <span class="alarm-elderly">{{ item.elderly_name || '未知老人' }}</span>
            <span class="alarm-status-tag" :class="getStatusClass(item.status)">{{ item.status }}</span>
          </div>
          <p class="alarm-desc">{{ item.description || '暂无描述' }}</p>
          <div class="alarm-location">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            <span>{{ item.address || '未知位置' }}</span>
          </div>
        </div>
        <div class="alarm-card-footer">
          <span class="alarm-id">ID: {{ item.id }}</span>
        </div>
      </div>
    </div>

    <div v-if="filteredAlarms.length === 0" class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
      </svg>
      <p>暂无告警记录</p>
    </div>

    <div class="bottom-space"></div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { alarmApi } from '@/api'

const router = useRouter()

const alarms = ref([])
const filterStatus = ref('')
const filterLevel = ref('')

const filteredAlarms = computed(() => {
  return alarms.value.filter(item => {
    if (filterStatus.value && item.status !== filterStatus.value) return false
    if (filterLevel.value) {
      const level = String(item.level || '').toLowerCase()
      return level.includes(filterLevel.value.toLowerCase())
    }
    return true
  })
})

const highCount = computed(() => alarms.value.filter(a => String(a.level).includes('高')).length)
const mediumCount = computed(() => alarms.value.filter(a => String(a.level).includes('中')).length)
const lowCount = computed(() => alarms.value.filter(a => String(a.level).includes('低')).length)

function formatTime(value) {
  if (!value) return '-'
  return dayjs(value).format('MM-DD HH:mm')
}

function getLevelClass(level) {
  if (!level) return 'level-info'
  if (String(level).includes('高') || String(level).includes('red')) return 'level-danger'
  if (String(level).includes('中') || String(level).includes('orange')) return 'level-warning'
  return 'level-success'
}

function getStatusClass(status) {
  if (!status) return 'status-info'
  if (status === 'pending') return 'status-danger'
  if (status === 'processing') return 'status-warning'
  if (status === 'completed') return 'status-success'
  return 'status-info'
}

function goToDetail(id) {
  router.push(`/alarm-detail/${id}`)
}

async function loadAlarms() {
  try {
    const response = await alarmApi.getList({ page: 1, limit: 50 })
    const features = response?.features || response?.data?.features || []
    alarms.value = features.map(f => f.properties || f)
  } catch (error) {
    console.error('load alarms failed:', error)
    alarms.value = []
  }
}

onMounted(() => {
  loadAlarms()
})
</script>

<style scoped>
.alarms-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  padding-bottom: 110px;
  background:
    radial-gradient(circle at 14% 10%, rgba(140, 198, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(214, 237, 255, 0.5), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.page-header {
  margin-bottom: 16px;
}

.page-header h2 {
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin-bottom: 12px;
}

.filter-row {
  display: flex;
  gap: var(--gis-gap-sm);
}

.filter-select {
  flex: 1;
}

.alarm-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--gis-gap-sm);
  margin-bottom: 16px;
}

.alarm-stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px 8px;
  border-radius: var(--gis-radius-md);
}

.alarm-stat-danger {
  background: rgba(239, 91, 104, 0.12);
}

.alarm-stat-warning {
  background: rgba(255, 181, 74, 0.14);
}

.alarm-stat-success {
  background: rgba(45, 184, 143, 0.14);
}

.alarm-stat-value {
  font-size: 26px;
  font-weight: 700;
  font-family: var(--font-number);
}

.alarm-stat-danger .alarm-stat-value {
  color: var(--gis-risk-high);
}

.alarm-stat-warning .alarm-stat-value {
  color: var(--gis-risk-medium);
}

.alarm-stat-success .alarm-stat-value {
  color: var(--gis-risk-low);
}

.alarm-stat-label {
  font-size: 13px;
  color: var(--gis-text-muted);
  margin-top: 4px;
}

.alarm-list {
  display: flex;
  flex-direction: column;
  gap: var(--gis-gap-sm);
}

.alarm-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 16px;
  cursor: pointer;
  box-shadow: var(--gis-shadow-sm);
}

.alarm-card:active {
  background: rgba(244, 249, 255, 0.95);
}

.alarm-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.alarm-type-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.alarm-type {
  font-size: 15px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.alarm-level-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
}

.level-danger {
  background: rgba(239, 91, 104, 0.14);
  color: var(--gis-risk-high);
}

.level-warning {
  background: rgba(255, 181, 74, 0.18);
  color: var(--gis-risk-medium);
}

.level-success {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.level-info {
  background: rgba(90, 168, 255, 0.18);
  color: var(--gis-accent-strong);
}

.alarm-time {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.alarm-card-body {
  margin-bottom: 12px;
}

.alarm-info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.alarm-elderly {
  font-size: 14px;
  color: var(--gis-text-secondary);
}

.alarm-status-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
}

.status-danger {
  background: rgba(239, 91, 104, 0.14);
  color: var(--gis-risk-high);
}

.status-warning {
  background: rgba(255, 181, 74, 0.18);
  color: var(--gis-risk-medium);
}

.status-success {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.status-info {
  background: rgba(90, 168, 255, 0.18);
  color: var(--gis-accent-strong);
}

.alarm-desc {
  font-size: 13px;
  color: var(--gis-text-secondary);
  line-height: 1.5;
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.alarm-location {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--gis-text-muted);
}

.alarm-card-footer {
  padding-top: 12px;
  border-top: 1px solid rgba(198, 218, 246, 0.72);
}

.alarm-id {
  font-size: 11px;
  color: var(--gis-text-muted);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  color: var(--gis-text-muted);
}

.empty-state svg {
  margin-bottom: 16px;
}

.empty-state p {
  font-size: 14px;
}

.bottom-space {
  height: 20px;
}
</style>
