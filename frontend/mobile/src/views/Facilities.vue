<template>
  <div class="facilities-page">
    <header class="page-header">
      <div class="header-content">
        <h1 class="page-title">附近设施</h1>
        <span class="page-subtitle">查找周边养老服务资源</span>
      </div>
    </header>

    <div class="search-section">
      <div class="search-box">
        <span class="search-icon">🔍</span>
        <input
          v-model="searchKeyword"
          type="text"
          class="search-input"
          placeholder="搜索设施名称..."
          @input="handleSearch"
        />
        <button v-if="searchKeyword" class="clear-btn" @click="clearSearch">✕</button>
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

    <main class="page-content">
      <div v-if="facilities.length" class="facility-list">
        <div
          v-for="facility in facilities"
          :key="facility.id"
          class="facility-card"
          @click="showDetail(facility)"
        >
          <div class="facility-header">
            <div class="facility-icon" :class="getFacilityClass(facility.type)">
              <span>{{ getFacilityIcon(facility.type) }}</span>
            </div>
            <div class="facility-info">
              <h3 class="facility-name">{{ facility.name }}</h3>
              <span class="facility-type">{{ facility.type || '养老机构' }}</span>
            </div>
            <div class="facility-distance">
              <span class="distance-icon">📍</span>
              <span class="distance-value">{{ getDistance(facility) }}</span>
            </div>
          </div>
          <div class="facility-body">
            <div class="facility-detail">
              <span class="detail-icon">🏠</span>
              <span class="detail-text">{{ facility.address || '暂无地址' }}</span>
            </div>
            <div class="facility-detail">
              <span class="detail-icon">📞</span>
              <span class="detail-text">{{ facility.phone || '暂无电话' }}</span>
            </div>
            <div class="facility-detail">
              <span class="detail-icon">🛏️</span>
              <span class="detail-text">{{ facility.beds ? `${facility.beds} 床位` : '暂无床位信息' }}</span>
            </div>
          </div>
          <div class="facility-footer">
            <button class="action-btn call-btn" @click.stop="callFacility(facility)">
              <span>📱</span>
              <span>拨打电话</span>
            </button>
            <button class="action-btn nav-btn" @click.stop="navigateTo(facility)">
              <span>🗺️</span>
              <span>导航前往</span>
            </button>
          </div>
        </div>
      </div>

      <div v-else class="empty-state">
        <div class="empty-icon">🏥</div>
        <p class="empty-text">暂无设施信息</p>
        <p class="empty-hint">请检查网络连接或调整筛选条件</p>
      </div>
    </main>

    <div v-if="showDetailModal" class="detail-modal">
      <div class="modal-content">
        <button class="close-btn" @click="showDetailModal = false">✕</button>
        <div class="detail-header">
          <div class="detail-icon" :class="getFacilityClass(selectedFacility?.type)">
            <span>{{ getFacilityIcon(selectedFacility?.type) }}</span>
          </div>
          <div class="detail-title-group">
            <h2 class="detail-title">{{ selectedFacility?.name }}</h2>
            <span class="detail-type">{{ selectedFacility?.type || '养老机构' }}</span>
          </div>
        </div>
        <div class="detail-body">
          <div class="detail-row">
            <span class="detail-label">地址</span>
            <span class="detail-value">{{ selectedFacility?.address || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">电话</span>
            <span class="detail-value">{{ selectedFacility?.phone || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">床位</span>
            <span class="detail-value">{{ selectedFacility?.beds || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">经度</span>
            <span class="detail-value">{{ selectedFacility?.lng || '-' }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">纬度</span>
            <span class="detail-value">{{ selectedFacility?.lat || '-' }}</span>
          </div>
        </div>
        <div class="detail-footer">
          <button class="detail-btn call-btn" @click="callFacility(selectedFacility)">
            <span>📱</span>
            <span>拨打电话</span>
          </button>
          <button class="detail-btn map-btn" @click="viewOnMap(selectedFacility)">
            <span>🗺️</span>
            <span>地图查看</span>
          </button>
          <button class="detail-btn nav-btn" @click="navigateTo(selectedFacility)">
            <span>📍</span>
            <span>导航前往</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { facilityApi } from '@/api'

const router = useRouter()
const searchKeyword = ref('')
const activeFilter = ref('all')
const facilities = ref([])
const showDetailModal = ref(false)
const selectedFacility = ref(null)
const currentLocation = ref({ lng: 116.4074, lat: 39.9042 })

const filterTabs = [
  { value: 'all', label: '全部', icon: '🏥' },
  { value: '养老机构', label: '养老机构', icon: '🏠' },
  { value: '医院', label: '医院', icon: '🏥' },
  { value: '社区服务中心', label: '社区中心', icon: '🏢' }
]

const filteredFacilities = computed(() => {
  let result = facilities.value
  if (activeFilter.value !== 'all') {
    result = result.filter(f => f.type === activeFilter.value)
  }
  if (searchKeyword.value) {
    const keyword = searchKeyword.value.toLowerCase()
    result = result.filter(f => f.name?.toLowerCase().includes(keyword))
  }
  return result
})

function getFacilityClass(type) {
  if (!type) return 'facility-other'
  if (type.includes('养老')) return 'facility-nursing'
  if (type.includes('医院')) return 'facility-hospital'
  if (type.includes('社区')) return 'facility-community'
  return 'facility-other'
}

function getFacilityIcon(type) {
  if (!type) return '🏢'
  if (type.includes('养老')) return '🏠'
  if (type.includes('医院')) return '🏥'
  if (type.includes('社区')) return '🏢'
  return '🏢'
}

function getDistance(facility) {
  if (!facility.lng || !facility.lat) return '未知距离'
  const dx = (facility.lng - currentLocation.value.lng) * 111320
  const dy = (facility.lat - currentLocation.value.lat) * 111320
  const distance = Math.sqrt(dx * dx + dy * dy)
  if (distance < 1000) return `${Math.round(distance)}m`
  return `${(distance / 1000).toFixed(1)}km`
}

function handleSearch() {
}

function clearSearch() {
  searchKeyword.value = ''
}

function showDetail(facility) {
  selectedFacility.value = facility
  showDetailModal.value = true
}

function callFacility(facility) {
  if (facility?.phone) {
    window.location.href = `tel:${facility.phone}`
  } else {
    ElMessage.warning('暂无联系电话')
  }
}

function navigateTo(facility) {
  if (facility?.lng && facility?.lat) {
    const url = `https://uri.amap.com/marker?position=${facility.lng},${facility.lat}&name=${encodeURIComponent(facility.name)}&src=mypage&coordinate=gaode&callnative=1`
    window.location.href = url
  } else {
    ElMessage.warning('暂无位置信息')
  }
}

function viewOnMap(facility) {
  if (facility?.lng && facility?.lat) {
    router.push({ path: '/map', query: { lng: facility.lng, lat: facility.lat, name: facility.name } })
  } else {
    ElMessage.warning('暂无位置信息')
  }
}

async function loadFacilities() {
  try {
    const response = await facilityApi.getList({ limit: 50 })
    if (response?.features) {
      facilities.value = response.features.map(f => f.properties || f)
    } else {
      facilities.value = response?.data || []
    }
  } catch (error) {
    console.error('Load facilities failed:', error)
    ElMessage.error('加载设施信息失败')
  }
}

async function getLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        currentLocation.value = {
          lng: position.coords.longitude,
          lat: position.coords.latitude
        }
      },
      (error) => {
        console.error('Geolocation error:', error)
      }
    )
  }
}

watch(activeFilter, () => {})

onMounted(() => {
  getLocation()
  loadFacilities()
})
</script>

<style scoped>
.facilities-page {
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

.search-section {
  padding: 0 16px;
  margin-top: -20px;
}

.search-box {
  display: flex;
  align-items: center;
  background: #fff;
  border-radius: var(--gis-radius-sm);
  padding: 12px 16px;
  box-shadow: var(--gis-shadow-sm);
}

.search-icon {
  font-size: 18px;
  margin-right: 12px;
}

.search-input {
  flex: 1;
  border: none;
  font-size: 15px;
  color: var(--gis-text-primary);
}

.search-input:focus {
  outline: none;
}

.clear-btn {
  border: none;
  background: rgba(244, 249, 255, 0.9);
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: var(--gis-text-muted);
}

.filter-section {
  padding: 16px;
}

.filter-tabs {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.filter-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid var(--gis-border);
  border-radius: 20px;
  font-size: 13px;
  color: var(--gis-text-muted);
  white-space: nowrap;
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

.page-content {
  padding: 0 16px;
}

.facility-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.facility-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 20px;
  box-shadow: var(--gis-shadow-sm);
  transition: all 0.2s;
}

.facility-card:active {
  transform: scale(0.99);
}

.facility-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.facility-icon {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
}

.facility-nursing {
  background: linear-gradient(135deg, rgba(255, 181, 74, 0.18), rgba(255, 181, 74, 0.08));
  color: var(--gis-risk-medium);
}

.facility-hospital {
  background: linear-gradient(135deg, rgba(239, 91, 104, 0.14), rgba(239, 91, 104, 0.08));
  color: var(--gis-risk-high);
}

.facility-community {
  background: linear-gradient(135deg, rgba(45, 184, 143, 0.18), rgba(45, 184, 143, 0.08));
  color: var(--gis-risk-low);
}

.facility-other {
  background: linear-gradient(135deg, rgba(90, 168, 255, 0.18), rgba(90, 168, 255, 0.08));
  color: var(--gis-accent-strong);
}

.facility-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.facility-name {
  font-size: 17px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin: 0;
}

.facility-type {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.facility-distance {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.distance-icon {
  font-size: 14px;
}

.distance-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--gis-accent-strong);
}

.facility-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 16px;
  border-bottom: 1px solid rgba(198, 218, 246, 0.72);
}

.facility-detail {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-icon {
  font-size: 16px;
}

.detail-text {
  font-size: 14px;
  color: var(--gis-text-secondary);
}

.facility-footer {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}

.action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  border-radius: var(--gis-radius-sm);
  border: none;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s;
}

.call-btn {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.call-btn:active {
  background: rgba(45, 184, 143, 0.28);
}

.nav-btn {
  background: var(--gis-accent-soft);
  color: var(--gis-accent-strong);
}

.nav-btn:active {
  background: rgba(90, 168, 255, 0.28);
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
  max-height: 80vh;
  overflow-y: auto;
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

.detail-type {
  font-size: 14px;
  color: var(--gis-text-muted);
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

.detail-footer {
  display: flex;
  gap: 12px;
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
}

.detail-btn.call-btn {
  background: rgba(45, 184, 143, 0.18);
  color: var(--gis-risk-low);
}

.detail-btn.map-btn {
  background: var(--gis-accent-soft);
  color: var(--gis-accent-strong);
}

.detail-btn.nav-btn {
  background: rgba(255, 181, 74, 0.18);
  color: var(--gis-risk-medium);
}
</style>