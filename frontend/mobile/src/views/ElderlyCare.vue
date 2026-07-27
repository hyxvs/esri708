<template>
  <div class="elderly-care-page">
    <PageHeader title="老人关怀" :transparent="true">
      <template #actions>
        <button class="refresh-btn" @click="loadElderly" :disabled="loading">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            <path d="M3 3v5h5"/>
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
            <path d="M16 21h5v-5"/>
          </svg>
        </button>
      </template>
    </PageHeader>

    <div class="search-bar">
      <el-input
        v-model="searchName"
        placeholder="搜索老人姓名"
        prefix-icon="Search"
        clearable
        size="large"
        @input="onSearch"
      />
    </div>

    <div class="risk-filter">
      <button
        v-for="item in riskFilters"
        :key="item.value"
        class="filter-chip"
        :class="{ 'filter-chip--active': activeRisk === item.value }"
        @click="setRiskFilter(item.value)"
      >
        {{ item.label }}
      </button>
    </div>

    <div v-if="loading" class="loading-state">
      <div class="loading-spinner"></div>
      <p>加载中...</p>
    </div>

    <div v-else-if="filteredElderly.length" class="elderly-list">
      <div
        v-for="item in filteredElderly"
        :key="item.id"
        class="elderly-card"
        @click="showDetail(item)"
      >
        <div class="elderly-avatar" :class="getRiskClass(item.alarm_level)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </div>
        <div class="elderly-info">
          <div class="elderly-name-row">
            <span class="elderly-name">{{ item.name }}</span>
            <span class="risk-tag" :class="getRiskClass(item.alarm_level)">{{ getRiskLabel(item.alarm_level) }}</span>
          </div>
          <div class="elderly-meta">
            <span v-if="item.phone">{{ item.phone }}</span>
          </div>
          <div class="elderly-address">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            <span>{{ item.address || '未知地址' }}</span>
          </div>
        </div>
        <svg class="card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
          <path d="M9 18l6-6-6-6"/>
        </svg>
      </div>
    </div>

    <div v-else class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
        <circle cx="12" cy="7" r="4"/>
      </svg>
      <p>暂无老人信息</p>
    </div>

    <el-drawer
      v-model="detailVisible"
      direction="btt"
      size="70%"
      :title="currentElderly?.name || '老人详情'"
    >
      <div v-if="currentElderly" class="detail-content">
        <div class="detail-avatar" :class="getRiskClass(currentElderly.alarm_level)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="32" height="32">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </div>

        <div class="detail-info-grid">
          <div class="detail-info-item">
            <span class="detail-label">姓名</span>
            <span class="detail-value">{{ currentElderly.name || '-' }}</span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">联系电话</span>
            <span class="detail-value">{{ currentElderly.phone || '-' }}</span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">风险等级</span>
            <span class="detail-value">
              <span class="risk-tag" :class="getRiskClass(currentElderly.alarm_level)">{{ getRiskLabel(currentElderly.alarm_level) }}</span>
            </span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">状态</span>
            <span class="detail-value">{{ currentElderly.status || '-' }}</span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">设备ID</span>
            <span class="detail-value">{{ currentElderly.device_id || '-' }}</span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">经度</span>
            <span class="detail-value">{{ currentElderly.lng || '-' }}</span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">纬度</span>
            <span class="detail-value">{{ currentElderly.lat || '-' }}</span>
          </div>
          <div class="detail-info-item">
            <span class="detail-label">分配人员</span>
            <span class="detail-value">{{ currentElderly.assign_to || '-' }}</span>
          </div>
          <div class="detail-info-item detail-info-item--full">
            <span class="detail-label">地址</span>
            <span class="detail-value">{{ currentElderly.address || '-' }}</span>
          </div>
          <div class="detail-info-item detail-info-item--full">
            <span class="detail-label">描述</span>
            <span class="detail-value">{{ currentElderly.description || '-' }}</span>
          </div>
        </div>

        <div v-if="familyContacts.length" class="family-section">
          <div class="section-title">家属联系人</div>
          <div class="family-list">
            <div
              v-for="contact in familyContacts"
              :key="contact.id"
              class="family-item"
              @click="callContact(contact)"
            >
              <div class="family-avatar">
                <span>{{ contact.name?.charAt(0) || '家' }}</span>
              </div>
              <div class="family-info">
                <span class="family-name">{{ contact.name }}</span>
                <span class="family-relation">{{ contact.relation || '家属' }}</span>
              </div>
              <div class="family-call">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                </svg>
              </div>
            </div>
          </div>
        </div>

        <div v-if="currentElderly.lng && currentElderly.lat" class="detail-actions">
          <el-button type="primary" size="large" @click="viewOnMap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" style="margin-right:6px">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            在地图上查看
          </el-button>
        </div>
      </div>
    </el-drawer>

    <div class="bottom-space"></div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { elderlyApi, familyApi } from '@/api'
import PageHeader from '@/components/PageHeader.vue'

const router = useRouter()

const elderlyList = ref([])
const loading = ref(false)
const searchName = ref('')
const activeRisk = ref('')
const detailVisible = ref(false)
const currentElderly = ref(null)
const familyContacts = ref([])

const riskFilters = [
  { label: '全部', value: '' },
  { label: '高风险', value: '红' },
  { label: '中风险', value: '橙' },
  { label: '低风险', value: '黄' }
]

const filteredElderly = computed(() => {
  return elderlyList.value.filter(item => {
    if (activeRisk.value && item.alarm_level !== activeRisk.value) return false
    if (searchName.value && !String(item.name || '').includes(searchName.value)) return false
    return true
  })
})

let searchTimer = null
function onSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTimer = null
  }, 300)
}

function setRiskFilter(value) {
  activeRisk.value = value
}

function getRiskClass(level) {
  if (!level) return 'risk-info'
  const s = String(level)
  if (s.includes('红') || s.includes('高')) return 'risk-danger'
  if (s.includes('橙') || s.includes('中')) return 'risk-warning'
  if (s.includes('黄') || s.includes('低')) return 'risk-success'
  return 'risk-info'
}

function getRiskLabel(level) {
  if (!level) return '未知'
  const s = String(level)
  if (s.includes('红') || s.includes('高')) return '高风险'
  if (s.includes('橙') || s.includes('中')) return '中风险'
  if (s.includes('黄') || s.includes('低')) return '低风险'
  return level
}

async function showDetail(item) {
  currentElderly.value = item
  familyContacts.value = []
  detailVisible.value = true
  try {
    const response = await familyApi.getByElderly(item.id)
    familyContacts.value = response?.data || []
  } catch (error) {
    console.error('Load family contacts failed:', error)
  }
}

function viewOnMap() {
  if (!currentElderly.value) return
  const lng = currentElderly.value.lng
  const lat = currentElderly.value.lat
  router.push({ path: '/map', query: { lng, lat, name: currentElderly.value.name } })
}

function callContact(contact) {
  if (contact?.phone) {
    window.location.href = `tel:${contact.phone}`
  }
}

async function loadElderly() {
  loading.value = true
  try {
    const response = await elderlyApi.getList({ page: 1, limit: 100 })
    elderlyList.value = response?.features?.map(f => ({
      ...f.properties,
      lng: f.geometry?.coordinates?.[0],
      lat: f.geometry?.coordinates?.[1]
    })) || []
  } catch (error) {
    console.error('load elderly failed:', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadElderly()
})
</script>

<style scoped>
.elderly-care-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 16px 110px;
  background:
    radial-gradient(circle at 14% 10%, rgba(140, 198, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(214, 237, 255, 0.5), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.refresh-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--gis-radius-sm);
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-secondary);
  box-shadow: var(--gis-shadow-sm);
  cursor: pointer;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
}

.refresh-btn:active {
  transform: scale(0.95);
  background: rgba(244, 249, 255, 0.9);
}

.search-bar {
  margin-bottom: 12px;
}

.risk-filter {
  display: flex;
  gap: var(--gis-gap-xs);
  margin-bottom: 16px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.filter-chip {
  padding: 6px 16px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-secondary);
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
}

.filter-chip--active {
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  border-color: rgba(92, 161, 246, 0.76);
  box-shadow: -1px 0 0 0 rgba(92, 161, 246, 0.76);
  color: #fff;
}

.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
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
  to { transform: rotate(360deg); }
}

.elderly-list {
  display: flex;
  flex-direction: column;
  gap: var(--gis-gap-sm);
}

.elderly-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  cursor: pointer;
  box-shadow: var(--gis-shadow-sm);
}

.elderly-card:active {
  background: rgba(244, 249, 255, 0.95);
}

.elderly-avatar {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  flex-shrink: 0;
}

.risk-danger {
  background: rgba(239, 91, 104, 0.14);
  color: var(--gis-risk-high);
}

.risk-warning {
  background: rgba(255, 181, 74, 0.18);
  color: var(--gis-risk-medium);
}

.risk-success {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.risk-info {
  background: rgba(90, 168, 255, 0.18);
  color: var(--gis-accent-strong);
}

.elderly-info {
  flex: 1;
  min-width: 0;
}

.elderly-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.elderly-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.risk-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 500;
}

.elderly-meta {
  display: flex;
  gap: 10px;
  font-size: 12px;
  color: var(--gis-text-muted);
  margin-bottom: 4px;
}

.elderly-address {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--gis-text-muted);
}

.card-arrow {
  color: var(--gis-text-muted);
  flex-shrink: 0;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 60px 20px;
  color: var(--gis-text-muted);
}

.empty-state svg {
  margin-bottom: 16px;
}

.detail-content {
  padding: 8px;
}

.detail-avatar {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  margin: 0 auto 24px;
}

.detail-info-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--gis-gap-md);
  margin-bottom: 24px;
}

.detail-info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-info-item--full {
  grid-column: 1 / -1;
}

.detail-label {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.detail-value {
  font-size: 15px;
  color: var(--gis-text-primary);
  font-weight: 500;
}

.detail-actions {
  display: flex;
  gap: var(--gis-gap-sm);
}

.detail-actions :deep(.el-button) {
  flex: 1;
  height: 44px;
  border-radius: var(--gis-radius-sm);
}

.bottom-space {
  height: 20px;
}

.family-section {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid rgba(198, 218, 246, 0.72);
}

.section-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin-bottom: 16px;
}

.family-list {
  display: flex;
  flex-direction: column;
  gap: var(--gis-gap-sm);
}

.family-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(248, 251, 255, 0.9);
  border-radius: var(--gis-radius-sm);
  transition: all 0.2s;
}

.family-item:active {
  background: rgba(226, 239, 255, 0.8);
}

.family-avatar {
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

.family-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.family-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.family-relation {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.family-call {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(45, 184, 143, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--gis-risk-low);
}
</style>
