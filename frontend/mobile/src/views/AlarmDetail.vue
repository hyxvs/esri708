<template>
  <div class="alarm-detail-page">
    <header class="page-header">
      <button class="back-btn" @click="goBack">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
          <path d="M19 12H5"/>
          <path d="M12 19l-7-7 7-7"/>
        </svg>
      </button>
      <h2>告警详情</h2>
      <div class="header-right"></div>
    </header>

    <div v-if="loading" class="loading-state">
      <div class="loading-spinner"></div>
      <p>加载中...</p>
    </div>

    <div v-else-if="alarm" class="detail-content">
      <div class="detail-card">
        <div class="detail-header">
          <div class="detail-level" :class="getLevelClass(alarm.level)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            <span>{{ alarm.level }}</span>
          </div>
          <span class="detail-status" :class="getStatusClass(alarm.status)">{{ alarm.status }}</span>
        </div>

        <div class="detail-title">{{ alarm.type }}</div>

        <div class="detail-info">
          <div class="info-row">
            <span class="info-label">老人姓名</span>
            <span class="info-value">{{ alarm.elderly_name || '-' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">联系电话</span>
            <span class="info-value">{{ alarm.phone_number || '-' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">地址</span>
            <span class="info-value">{{ alarm.address || '-' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">触发时间</span>
            <span class="info-value">{{ formatTime(alarm.trigger_time) }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">处理时间</span>
            <span class="info-value">{{ formatTime(alarm.process_time) || '-' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">描述</span>
            <span class="info-value info-value--multiline">{{ alarm.description || '-' }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">备注</span>
            <span class="info-value info-value--multiline">{{ alarm.remark || '-' }}</span>
          </div>
        </div>
      </div>

      <div class="action-card">
        <h3>处理操作</h3>
        <div class="action-buttons">
          <el-button
            v-if="alarm.status === 'pending'"
            type="warning"
            size="large"
            @click="updateStatus('processing')"
          >
            开始处理
          </el-button>
          <el-button
            v-if="alarm.status === 'processing'"
            type="success"
            size="large"
            @click="updateStatus('completed')"
          >
            完成处理
          </el-button>
          <el-button
            v-if="alarm.status === 'completed'"
            type="primary"
            size="large"
            disabled
          >
            已完成
          </el-button>
        </div>
      </div>
    </div>

    <div v-else class="error-state">
      <p>加载失败，请重试</p>
      <el-button @click="loadDetail">重试</el-button>
    </div>

    <div class="bottom-space"></div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import dayjs from 'dayjs'
import { alarmApi } from '@/api'

const router = useRouter()
const route = useRoute()

const alarm = ref(null)
const loading = ref(true)

function formatTime(value) {
  if (!value) return '-'
  return dayjs(value).format('YYYY-MM-DD HH:mm:ss')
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

function goBack() {
  router.back()
}

async function loadDetail() {
  loading.value = true
  try {
    const response = await alarmApi.getDetail(route.params.id)
    const feature = response?.features?.[0] || response?.data?.features?.[0] || response
    alarm.value = feature?.properties || feature
  } catch (error) {
    console.error('load alarm detail failed:', error)
    alarm.value = null
  } finally {
    loading.value = false
  }
}

async function updateStatus(status) {
  try {
    await alarmApi.updateStatus(route.params.id, status)
    ElMessage.success('状态更新成功')
    await loadDetail()
  } catch (error) {
    console.error('update alarm status failed:', error)
    ElMessage.error('更新失败')
  }
}

onMounted(() => {
  loadDetail()
})
</script>

<style scoped>
.alarm-detail-page {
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
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.back-btn {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--gis-radius-sm);
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-secondary);
  box-shadow: var(--gis-shadow-sm);
  cursor: pointer;
}

.page-header h2 {
  font-size: 18px;
  font-weight: 700;
  color: var(--gis-text-primary);
}

.header-right {
  width: 40px;
}

.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  color: var(--gis-text-muted);
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid rgba(188, 210, 242, 0.5);
  border-top-color: var(--gis-accent-strong);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-bottom: 16px;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.detail-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 16px;
  box-shadow: var(--gis-shadow-sm);
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.detail-level {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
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

.detail-status {
  font-size: 13px;
  font-weight: 600;
  padding: 6px 12px;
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

.detail-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin-bottom: 20px;
}

.detail-info {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.info-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-label {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.info-value {
  font-size: 14px;
  color: var(--gis-text-primary);
  font-weight: 500;
}

.info-value--multiline {
  white-space: pre-wrap;
  line-height: 1.5;
}

.action-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 16px;
  box-shadow: var(--gis-shadow-sm);
}

.action-card h3 {
  font-size: 15px;
  font-weight: 600;
  color: var(--gis-text-primary);
  margin-bottom: 16px;
}

.action-buttons {
  display: flex;
  gap: 12px;
}

.action-buttons :deep(.el-button) {
  flex: 1;
  height: 44px;
  border-radius: var(--gis-radius-sm);
}

.bottom-space {
  height: 20px;
}
</style>
