<template>
  <div class="dashboard-page">
    <PageHeader />
    <main class="dashboard-main">
      <AnalysisMapShell
        title="应急响应"
        :show-header="false"
        :show-module-nav="false"
        :default-tools-open="false"
        :default-side-collapsed="true"
        right-panel-width="460px"
        min-map-height="520px"
        export-file-prefix="emergency-response"
  >
    <template #toolbar>
      <el-select v-model="baseMap" size="small" style="width: 140px;">
        <el-option label="标准地图" value="standard" />
        <el-option label="卫星影像" value="satellite" />
        <el-option label="暗黑地图" value="dark" />
      </el-select>
      <el-select v-model="transportMode" size="small" style="width: 110px;">
        <el-option label="步行" value="walking" />
      </el-select>
      <ToolbarActionButton size="small" icon="coverage" type="primary" :loading="isochroneLoading" @click="calculateIsochrone">
        计算等时圈
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="hospital" :loading="hospitalCoverageLoading" @click="analyzeCoverage('hospital')">
        医院15分钟覆盖
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="park" :loading="parkCoverageLoading" @click="analyzeCoverage('park')">
        公园15分钟覆盖
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="route" type="warning" :loading="emergencyRouteLoading" @click="calculateEmergencyRoute">
        紧急就医路线
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="clear" @click="clearPathData">清除路线</ToolbarActionButton>
      <ToolbarActionButton size="small" icon="refresh" :loading="emergenciesLoading" @click="loadEmergencies">更新事件</ToolbarActionButton>
    </template>

    <template #map>
      <div class="map-wrap">
        <MapBaseLayer
          ref="mapBaseLayerRef"
          :base-map="baseMap"
          class="map-view"
          @mapReady="onMapReady"
        />
        <MapHoverInfoCard
          :info="hoverInfoCard"
          :position="hoverCardPosition"
          :closable="isCardPinned"
          @close="closeHoverCard"
          @position-update="handleCardPositionUpdate"
        />
        <div class="map-tip">
          当前选点：         <span v-if="selectedPoint">{{ selectedPoint.lng.toFixed(5) }}, {{ selectedPoint.lat.toFixed(5) }}</span>
          <span v-else>请点击地图选择位置</span>
        </div>
      </div>
    </template>

    <template #side>
      <div class="side-wrap">
        <el-tabs v-model="activeTab">
          <el-tab-pane label="路线分析" name="path">
            <div class="section-card">
              <div class="section-title">等时圈与覆盖</div>
              <el-descriptions :column="1" size="small" border>
                <el-descriptions-item label="等时圈层数">{{ isochroneRingCount }}</el-descriptions-item>
                <el-descriptions-item label="医院覆盖">{{ hospitalCoverageFeature ? '已生成' : '未生成' }}</el-descriptions-item>
                <el-descriptions-item label="公园覆盖">{{ parkCoverageFeature ? '已生成' : '未生成' }}</el-descriptions-item>
              </el-descriptions>
            </div>

            <div class="section-card">
              <div class="section-title">紧急就医路线</div>
              <el-descriptions :column="1" size="small" border>
                <el-descriptions-item label="最近医院">
                  {{ emergencyRouteData?.nearestHospital?.name || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="医院地址">
                  {{ emergencyRouteData?.nearestHospital?.address || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="直线距离">
                  {{ emergencyRouteData?.nearestHospital?.distance ? formatDistance(emergencyRouteData.nearestHospital.distance) : '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="实际路径">
                  {{ emergencyRouteData?.pathLength ? formatDistance(emergencyRouteData.pathLength) : '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="预计到达">
                  {{ emergencyRouteData?.emergencyResponseTime ? formatDuration(emergencyRouteData.emergencyResponseTime) : '-' }}
                </el-descriptions-item>
              </el-descriptions>
              
              <div v-if="emergencyRouteData?.route?.features?.[0]?.properties?.detail?.length" class="route-details" style="margin-top: 12px;">
                <div class="section-title" style="font-size: 14px; margin-bottom: 8px;">详细路线</div>
                <el-timeline>
                  <el-timeline-item
                    v-for="(item, index) in emergencyRouteData.route.features[0].properties.detail"
                    :key="index"
                    :placement="'top'"
                  >
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <span :class="['action-badge', item.action]" style="padding: 2px 8px; border-radius: 4px; font-size: 12px;">
                        {{ item.action }}
                      </span>
                      <span style="font-size: 13px;">{{ item.description }}</span>
                      <span v-if="item.distance" style="font-size: 12px; color: #999; margin-left: auto;">
                        {{ item.distance }}米
                      </span>
                    </div>
                  </el-timeline-item>
                </el-timeline>
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="智能调度" name="dispatch">
            <div class="section-card">
              <el-form label-position="top">
                <el-form-item label="选择紧急事件">
                  <el-select v-model="selectedEmergencyId" placeholder="请选择紧急事件" style="width: 100%;">
                    <el-option
                      v-for="item in emergencies"
                      :key="item.id"
                      :label="`${item.name || item.type || '未命名'} (${item.alarm_level || '-'})`"
                      :value="Number(item.id)"
                    />
                  </el-select>
                </el-form-item>
              </el-form>
              <div class="btn-row">
                <el-button type="primary" :loading="dispatchLoading" @click="performSmartDispatch">执行智能调度</el-button>
                <el-button :loading="dispatchPlanLoading" @click="loadGlobalDispatch">全局调度</el-button>
                <el-button @click="clearDispatchData">清除调度</el-button>
              </div>
            </div>

            <div class="section-card" v-if="smartDispatchData">
              <div class="section-title">智能调度决策</div>
              <el-table :data="smartDispatchData.recommended_staff || []" size="small" max-height="280">
                <el-table-column prop="name" label="人员" min-width="120" />
                <el-table-column prop="distance" label="距离(km)" min-width="90" />
                <el-table-column prop="score" label="评分" min-width="90" />
              </el-table>
            </div>

            <div class="section-card" v-if="globalDispatchPlan">
              <div class="section-title">全局调度摘要</div>
              <el-descriptions :column="1" size="small" border>
                <el-descriptions-item label="紧急事件总数">{{ globalDispatchPlan.total_emergencies }}</el-descriptions-item>
                <el-descriptions-item label="已分配数量">{{ globalDispatchPlan.assigned_count }}</el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>

          <el-tab-pane label="模型训练" name="training">
            <div class="section-card">
              <div class="btn-row">
                <el-button type="success" :loading="trainingLoading" @click="trainMADDPG">
                  训练 MADDPG(优化训练)
                </el-button>
                <el-button :loading="trainingStatusLoading" @click="refreshTrainingStatus">
                  更新训练状态                </el-button>
                <el-button @click="loadTrainingResults(false)">加载训练图层</el-button>
                <el-switch v-model="trainingLayerVisible" active-text="显示训练图层" />
              </div>
              <el-descriptions :column="1" size="small" border>
                <el-descriptions-item label="状态">{{ trainingStatus && trainingStatus.status ? trainingStatus.status : '-' }}</el-descriptions-item>
                <el-descriptions-item label="进度">{{ trainingStatus && trainingStatus.progress != null ? trainingStatus.progress : '-' }}%</el-descriptions-item>
                <el-descriptions-item label="轮数">{{ trainingStatus && trainingStatus.episodes ? trainingStatus.episodes : '-' }}</el-descriptions-item>
                <el-descriptions-item label="错误">{{ trainingStatus && trainingStatus.error ? trainingStatus.error : '-' }}</el-descriptions-item>
                <el-descriptions-item label="训练派单数">{{ trainingAssignmentCount }}</el-descriptions-item>
                <el-descriptions-item label="平均奖励">{{ trainingAvgReward }}</el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <template #left>
      <StatsChartPanel
        title="应急响应图表"
        :items="leftChartItems"
        chart-type="pie"
      />
    </template>
  </AnalysisMapShell>
    </main>
    <el-dialog
      v-model="pointDetailVisible"
      title="点位详情"
      width="420px"
      destroy-on-close
    >
      <el-descriptions v-if="pointDetailItems.length" :column="1" border size="small">
        <el-descriptions-item
          v-for="item in pointDetailItems"
          :key="item.label"
          :label="item.label"
        >
          {{ item.value }}
        </el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="pointDetailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import * as olProj from 'ol/proj'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import LineString from 'ol/geom/LineString'
import Stroke from 'ol/style/Stroke'
import Fill from 'ol/style/Fill'
import Style from 'ol/style/Style'
import { Circle as CircleStyle, Icon } from 'ol/style'
import GeoJSON from 'ol/format/GeoJSON'
import { createEmpty, extend, isEmpty } from 'ol/extent'
import AnalysisMapShell from '@/components/layout/AnalysisMapShell.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import MapBaseLayer from '@/components/map/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/map/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/ui/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ui/ToolbarActionButton.vue'
import api, { mapApi, dispatchApi, maddpgApi, supermapApi, convertSuperMapToGeoJSON } from '@/api'

const geojsonFormat = new GeoJSON()

const emergencyIconCache = new Map()

function buildEmergencyIconSvg(type, feature) {
  const props = feature.getProperties() || {}
  const detailData = props.detailData || {}
  let iconType = type
  let color = '#3b82f6'

  const symbolPaths = {
    hospital: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
    park: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
    selected: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15h2v-6h-2v6zm0-8h2V7h-2v2z',
    emergency: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15h2v-6h-2v6zm0-8h2V7h-2v2z',
    staff: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'
  }

  const iconDefs = {
    hospital: { color: '#d32f2f', path: symbolPaths.hospital },
    'hospital-nearest': { color: '#3b82f6', path: symbolPaths.hospital },
    park: { color: '#22c55e', path: symbolPaths.park },
    selected: { color: '#3b82f6', path: symbolPaths.selected },
    emergency: { color: '#d32f2f', path: symbolPaths.emergency },
    staff: { color: '#1e88e5', path: symbolPaths.staff },
    'maddpg-staff': { color: '#2563eb', path: symbolPaths.staff },
    'maddpg-emergency': { color: '#dc2626', path: symbolPaths.emergency }
  }

  if (type === 'hospital' || type === 'hospital-nearest') {
    const level = String(detailData.level || '')
    if (level.includes('三级') || level.includes('3')) {
      iconType = 'hospital'
      color = '#d32f2f'
    } else if (level.includes('二级') || level.includes('2')) {
      iconType = 'hospital'
      color = '#f57c00'
    } else if (level.includes('一级') || level.includes('1')) {
      iconType = 'hospital'
      color = '#388e3c'
    }
  } else if (type === 'emergency') {
    const alarmLevel = String(detailData.alarm_level || '')
    if (alarmLevel.includes('high') || alarmLevel.includes('高')) {
      color = '#d32f2f'
    } else if (alarmLevel.includes('medium') || alarmLevel.includes('中')) {
      color = '#f57c00'
    } else if (alarmLevel.includes('low') || alarmLevel.includes('低')) {
      color = '#388e3c'
    }
  }

  const def = iconDefs[type] || iconDefs.selected
  const iconColor = def.color || color

  const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28"><path d="${def.path}" fill="${iconColor}" stroke="${iconColor}"/></svg>`

  return { src: 'data:image/svg+xml,' + encodeURIComponent(svg), color: iconColor, iconType }
}

function getEmergencyIconStyle(type, feature) {
  const { src, color, iconType } = buildEmergencyIconSvg(type, feature)
  const cacheKey = `${type}:${iconType}:${color}`
  if (!emergencyIconCache.has(cacheKey)) {
    emergencyIconCache.set(cacheKey, new Style({
      image: new Icon({ src, width: 28, height: 28, anchor: [0.5, 0.5] })
    }))
  }
  return emergencyIconCache.get(cacheKey)
}

function formatDistance(meters) {
  const m = Math.round(meters)
  if (m >= 1000) {
    return (m / 1000).toFixed(2) + ' 公里'
  }
  return m + ' 米'
}

function formatDuration(minutes) {
  const mins = Math.floor(minutes)
  const seconds = Math.round((minutes - mins) * 60)
  if (mins > 0 && seconds > 0) {
    return `${mins}分${seconds}秒`
  } else if (mins > 0) {
    return `${mins}分钟`
  } else {
    return `${seconds}秒`
  }
}

const baseMap = ref('standard')
const transportMode = ref('walking')
const activeTab = ref('path')

const mapBaseLayerRef = ref(null)
const olMapRef = ref(null)

const selectedPoint = ref(null)
const isochroneData = ref(null)
const hospitalCoverageFeature = ref(null)
const parkCoverageFeature = ref(null)
const emergencyRouteData = ref(null)
const pointDetailVisible = ref(false)
const pointDetailItems = ref([])
const hoverInfoCard = ref(null)
const hoverCardPosition = ref({ x: 18, y: 96 })
const isCardPinned = ref(false)

function closeHoverCard() {
  hoverInfoCard.value = null
  isCardPinned.value = false
}

function handleCardPositionUpdate(position) {
  hoverCardPosition.value = position
}

const emergencies = ref([])
const selectedEmergencyId = ref(null)
const smartDispatchData = ref(null)
const globalDispatchPlan = ref(null)
const trainingStatus = ref(null)
const trainingResults = ref(null)
const trainingLayerVisible = ref(true)
const mapLayerData = ref({
  hospitals: [],
  parks: []
})

const isochroneLoading = ref(false)
const hospitalCoverageLoading = ref(false)
const parkCoverageLoading = ref(false)
const emergencyRouteLoading = ref(false)
const emergenciesLoading = ref(false)
const dispatchLoading = ref(false)
const dispatchPlanLoading = ref(false)
const trainingLoading = ref(false)
const trainingStatusLoading = ref(false)
const mapLoading = ref(false)

let trainingPollTimer = null
let mapClickHandler = null
let mapHoverHandler = null
let mapLeaveHandler = null

const isochroneRingCount = computed(() => Array.isArray(isochroneData.value?.features) ? isochroneData.value.features.length : 0)
const trainingAssignmentCount = computed(() => Array.isArray(trainingResults.value?.assignments) ? trainingResults.value.assignments.length : 0)
const trainingAvgReward = computed(() => {
  const reward = Number(trainingResults.value?.avg_reward_last_100)
  return Number.isFinite(reward) ? reward.toFixed(3) : '-'
})

const leftChartItems = computed(() => ([
  { label: '选点状态', value: selectedPoint.value ? 1 : 0, display: selectedPoint.value ? '已选点' : '未选点' },
  { label: '等时圈层数', value: isochroneRingCount.value },
  { label: '调度推荐数', value: smartDispatchData.value?.recommended_staff?.length || 0 },
  { label: '预计到达时间', value: Number(emergencyRouteData.value?.emergencyResponseTime) || 0, display: emergencyRouteData.value?.emergencyResponseTime || '-' },
  { label: '训练派单数', value: trainingLayerVisible.value ? trainingAssignmentCount.value : 0, display: trainingLayerVisible.value ? trainingAssignmentCount.value : '-' }
]))

function formatDetailValue(value) {
  if (value == null || value === '') return '-'
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch (_error) {
      return String(value)
    }
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      return String(value)
    }
    if (Math.abs(value) >= 1000) {
      return value.toFixed(3)
    }
    if (Math.abs(value) >= 1) {
      return value.toFixed(4)
    }
    return value.toFixed(6)
  }
  return String(value)
}

function buildPointDetailItems(detailData) {
  if (!detailData || typeof detailData !== 'object') return []
  const labelMap = {
    detailType: '类型',
    name: '名称',
    title: '标题',
    lng: '经度',
    lat: '纬度',
    Coordinates: '坐标',
    assignmentIndex: '派单序号',
    staff_id: '工作人员ID',
    emergency_id: '紧急事件ID',
    score: '匹配分数',
    distance: '距离',
    duration: '预计时间',
    staff_lng: '工作人员经度',
    staff_lat: '工作人员纬度',
    emergency_lng: '事件经度',
    emergency_lat: '事件纬度'
  }

  const getLabel = key => labelMap[key] || key

  const items = [
    { label: getLabel('detailType'), value: formatDetailValue(detailData.detailType || '点') },
    { label: getLabel('name'), value: formatDetailValue(detailData.name || detailData.title) }
  ]

  const lng = detailData.lng
  const lat = detailData.lat
  if (lng != null && lat != null) {
    items.push({
      label: getLabel('Coordinates'),
      value: Number(lng).toFixed(6) + ', ' + Number(lat).toFixed(6)
    })
  }

  if (detailData.distance != null) {
    items.push({
      label: getLabel('distance'),
      value: formatDistance(detailData.distance)
    })
  }

  if (detailData.duration != null) {
    items.push({
      label: getLabel('duration'),
      value: formatDuration(detailData.duration)
    })
  }

  if (detailData.detail && Array.isArray(detailData.detail) && detailData.detail.length > 0) {
    items.push({
      label: '详细路线',
      value: '共 ' + detailData.detail.length + ' 步',
      isDetail: true,
      detailList: detailData.detail.map((item, idx) => ({
        step: idx + 1,
        action: item.action,
        road: item.road,
        distance: item.distance,
        description: item.description
      }))
    })
  }

  const skipKeys = new Set(['detailType', 'name', 'title', 'lng', 'lat', 'distance', 'duration', 'detail'])
  Object.entries(detailData).forEach(([key, value]) => {
    if (skipKeys.has(key)) return
    items.push({ label: getLabel(key), value: formatDetailValue(value) })
  })
  return items
}

function setPointDetail(detailData) {
  pointDetailItems.value = buildPointDetailItems(detailData)
  pointDetailVisible.value = pointDetailItems.value.length > 0
}

function setHoverCardPosition(pixel) {
  const viewport = olMapRef.value?.getViewport?.()
  const width = viewport?.clientWidth || 0
  const height = viewport?.clientHeight || 0
  hoverCardPosition.value = {
    x: Math.max(12, Math.min((pixel?.[0] || 0) + 18, Math.max(12, width - 360 - 12))),
    y: Math.max(12, Math.min((pixel?.[1] || 0) + 18, Math.max(12, height - 280 - 12)))
  }
}

function buildHoverInfoFromItems(items) {
  if (!Array.isArray(items) || !items.length) return null
  const title = items.find(item => item.label === '名称')?.value || '图层详情'
  const badge = items.find(item => item.label === '类型')?.value || ''
  const ignoredLabels = new Set(['类型', '名称'])
  const preferredMetricLabels = new Set(['坐标', '距离', '预计时间', '匹配分数', '时长', '派单序号'])
  const metrics = items.filter(item => preferredMetricLabels.has(item.label)).slice(0, 4)
  
  const detailRoute = items.find(item => item.isDetail)
  const details = items
    .filter(item => !ignoredLabels.has(item.label) && !metrics.some(metric => metric.label === item.label) && !item.isDetail)
    .slice(0, 6)

  return {
    eyebrow: '应急响应悬停信息',
    title: String(title),
    badge: String(badge),
    metrics: metrics.map(item => ({ label: item.label, value: item.value })),
    details: details.map(item => ({ label: item.label, value: item.value })),
    detailRoute: detailRoute ? detailRoute.detailList : null
  }
}

function normalizeTrainingResults(rawResults) {
  if (!rawResults || typeof rawResults !== 'object') return null
  const rawAssignments = Array.isArray(rawResults.assignments) ? rawResults.assignments : []
  const assignments = rawAssignments
    .map(item => {
      const staffLng = Number(item.staff_lng)
      const staffLat = Number(item.staff_lat)
      const emergencyLng = Number(item.emergency_lng)
      const emergencyLat = Number(item.emergency_lat)
      if (![staffLng, staffLat, emergencyLng, emergencyLat].every(Number.isFinite)) return null
      return {
        ...item,
        staff_lng: staffLng,
        staff_lat: staffLat,
        emergency_lng: emergencyLng,
        emergency_lat: emergencyLat,
        distance: Number(item.distance),
        score: Number(item.score)
      }
    })
    .filter(Boolean)

  return {
    ...rawResults,
    assignments
  }
}

function extractTrainingResultsPayload(response) {
  if (!response || typeof response !== 'object') return null
  if (response.status === 'success' && response.results) return response.results
  if (response.results) return response.results
  if (response.data?.results) return response.data.results
  if (response.data?.data?.results) return response.data.data.results
  return null
}

function syncTrainingLayerRendering() {
  if (!olMapRef.value) return
  renderMapOverlays()
  olMapRef.value.renderSync?.()
}

async function loadTrainingResults(silent = true) {
  try {
    const response = await maddpgApi.getTrainingResults()
    const payload = extractTrainingResultsPayload(response)
    if (payload) {
      trainingResults.value = normalizeTrainingResults(payload)
      trainingLayerVisible.value = true
      syncTrainingLayerRendering()
      if (!silent && trainingAssignmentCount.value > 0) {
        ElMessage.success(`训练图层已加载，派单结果 ${trainingAssignmentCount.value} 条`)
      }
      return trainingResults.value
    }
    trainingResults.value = null
    syncTrainingLayerRendering()
    if (!silent) {
      ElMessage.warning('暂无可显示的训练结果图层')
    }
    return null
  } catch (error) {
    console.error('load training results failed:', error)
    if (!silent) {
      ElMessage.error('加载训练结果失败')
    }
    return null
  }
}

async function fetchSuperMapEmergencyData() {
  const result = {
    hospitals: [],
    parks: []
  }
  const datasetMap = {
    hospitals: 'hospitals',
    parks: 'parks'
  }

  try {
    for (const [key, datasetName] of Object.entries(datasetMap)) {
      try {
        const response = await supermapApi.queryFeatures('data-elderly_care', datasetName)
        const geojson = convertSuperMapToGeoJSON(response)
        result[key] = geojson.features.map(feature => ({
          ...feature.properties,
          geometry: feature.geometry
        }))
      } catch (datasetError) {
        console.warn(`SuperMap dataset ${datasetName} not found, skipping:`, datasetError)
      }
    }
  } catch (error) {
    console.warn('SuperMap data service unavailable, using local data only:', error)
  }
  return result
}

async function fetchMapLayerData() {
  mapLoading.value = true
  try {
    const [localResponse, supermapResponse] = await Promise.all([
      Promise.all([
        mapApi.getHospitals(),
        mapApi.getParks()
      ]),
      fetchSuperMapEmergencyData()
    ])

    const [hospitalsRes, parksRes] = localResponse

    const normalizeRows = (rows) => {
      if (!Array.isArray(rows)) return []
      return rows.map(row => ({
        ...row,
        lng: row.lng || row.longitude || row.x || (row.geometry?.coordinates?.[0]),
        lat: row.lat || row.latitude || row.y || (row.geometry?.coordinates?.[1])
      }))
    }

    const hospitalsData = hospitalsRes?.data || hospitalsRes || []
    const parksData = parksRes?.data || parksRes || []

    mapLayerData.value = {
      hospitals: [...normalizeRows(hospitalsData), ...normalizeRows(supermapResponse.hospitals)],
      parks: [...normalizeRows(parksData), ...normalizeRows(supermapResponse.parks)]
    }
    renderMapOverlays()
  } catch (error) {
    if (error?.code === 'ERR_CANCELED' || error?.message === 'canceled') return
    console.error('fetch map layers failed:', error)
    ElMessage.error('加载地图图层失败')
  } finally {
    mapLoading.value = false
  }
}

function onMapReady(map) {
  if (olMapRef.value && mapClickHandler) {
    olMapRef.value.un('singleclick', mapClickHandler)
  }
  if (olMapRef.value && mapHoverHandler) {
    olMapRef.value.un('pointermove', mapHoverHandler)
  }
  olMapRef.value = map
  const viewport = map.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
  }

  mapHoverHandler = event => {
    if (event.dragging) return

    let hitFeature = null
    let hitDetailData = null

    map.forEachFeatureAtPixel(event.pixel, feature => {
      const data = feature.get('detailData')
      if (data) {
        hitFeature = feature
        hitDetailData = data
        return true
      }
      return false
    }, { hitTolerance: 10 })

    if (!hitFeature || !hitDetailData) {
      if (!isCardPinned.value) {
        mapBaseLayerRef.value?.clearHighlight?.()
        hoverInfoCard.value = null
      }
      if (viewport) {
        viewport.style.cursor = ''
      }
      return
    }

    if (viewport) {
      viewport.style.cursor = 'pointer'
    }

    if (!isCardPinned.value) {
      mapBaseLayerRef.value?.highlightFeature?.(hitFeature, {
        color: '#f97316',
        fillColor: 'rgba(249, 115, 22, 0.16)'
      })

      setHoverCardPosition(event.pixel)
      const detailItems = buildPointDetailItems(hitDetailData)
      hoverInfoCard.value = buildHoverInfoFromItems(detailItems)
    }
  }

  mapClickHandler = event => {
    let hitFeature = null
    let detailData = null
    map.forEachFeatureAtPixel(event.pixel, feature => {
      const data = feature.get('detailData')
      if (data) {
        hitFeature = feature
        detailData = data
        return true
      }
      return false
    }, { hitTolerance: 10 })

    if (detailData) {
      mapBaseLayerRef.value?.highlightFeature?.(hitFeature, {
        color: '#f97316',
        fillColor: 'rgba(249, 115, 22, 0.16)'
      })

      isCardPinned.value = true
      setHoverCardPosition(event.pixel)
      const detailItems = buildPointDetailItems(detailData)
      hoverInfoCard.value = buildHoverInfoFromItems(detailItems)
      return
    }

    closeHoverCard()
    const coordinate = olProj.toLonLat(event.coordinate)
    selectedPoint.value = { lng: coordinate[0], lat: coordinate[1] }
    mapBaseLayerRef.value?.highlightLonLat?.(coordinate[0], coordinate[1], {
      color: '#f59e0b',
      fillColor: 'rgba(245, 158, 11, 0.18)'
    })
    renderMapOverlays()
  }
  map.on('pointermove', mapHoverHandler)
  map.on('singleclick', mapClickHandler)
  mapLeaveHandler = () => {
    if (viewport) viewport.style.cursor = ''
    if (!isCardPinned.value) {
      hoverInfoCard.value = null
      mapBaseLayerRef.value?.clearHighlight?.()
    }
  }
  if (viewport) {
    viewport.addEventListener('pointerleave', mapLeaveHandler)
  }
  renderMapOverlays()
}

function normalizeRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return []
  const points = [...ring]
  const first = points[0]
  const last = points[points.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) {
    points.push(first)
  }
  return points
}

function createPolygonFeatures(geometry) {
  if (!geometry || !geometry.type) return []

  const toFeatureCollection = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry, properties: {} }]
  }

  try {
    return geojsonFormat.readFeatures(toFeatureCollection, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    })
  } catch (error) {
    if (geometry.type === 'Polygon') {
      const rings = geometry.coordinates
        .map(normalizeRing)
        .filter(r => r.length >= 4)
        .map(r => r.map(coord => olProj.fromLonLat(coord)))
      if (!rings.length) return []
      return [new Feature({ geometry: new LineString(rings[0]) })]
    } else if (geometry.type === 'MultiPolygon') {
      const allRings = []
      geometry.coordinates.forEach(polygon => {
        const rings = polygon
          .map(normalizeRing)
          .filter(r => r.length >= 4)
          .map(r => r.map(coord => olProj.fromLonLat(coord)))
        allRings.push(...rings)
      })
      if (!allRings.length) return []
      return allRings.map(r => new Feature({ geometry: new LineString(r) }))
    }
    return []
  }
}

function createVectorLayer({ features, style, zIndex, name }) {
  const source = new VectorSource({ features })
  const layer = new VectorLayer({ source, style, zIndex })
  layer.set('module', 'emergency-response')
  layer.set('name', name)
  return layer
}

function removeDynamicLayers() {
  const map = olMapRef.value
  if (!map) return
  const removableLayers = map.getLayers().getArray()
    .filter(layer => layer.get('module') === 'emergency-response')
  removableLayers.forEach(layer => {
    map.removeLayer(layer)
  })
}

function fitToFeatures(features) {
  const map = olMapRef.value
  if (!map || !features.length) return
  const extent = createEmpty()
  features.forEach(feature => {
    const geometry = feature.getGeometry()
    if (geometry) extend(extent, geometry.getExtent())
  })
  if (!isEmpty(extent)) {
    map.getView().fit(extent, { padding: [40, 40, 40, 40], maxZoom: 15, duration: 350 })
  }
}

function renderMapOverlays() {
  const map = olMapRef.value
  if (!map) return

  removeDynamicLayers()
  const fitFeatures = []

  if (Array.isArray(mapLayerData.value.hospitals)) {
    const hospitalFeatures = []
    mapLayerData.value.hospitals.forEach(item => {
      if (!item?.lng || !item?.lat) return
      const pointFeature = new Feature({
        geometry: new Point(olProj.fromLonLat([Number(item.lng), Number(item.lat)]))
      })
      pointFeature.set('detailData', {
        detailType: 'Hospital',
        name: item.name || '医院',
        lng: item.lng,
        lat: item.lat,
        address: item.address,
        level: item.level
      })
      pointFeature.setStyle(getEmergencyIconStyle('hospital', pointFeature))
      hospitalFeatures.push(pointFeature)
      fitFeatures.push(pointFeature)
    })
    if (hospitalFeatures.length) {
      map.addLayer(createVectorLayer({
        features: hospitalFeatures,
        zIndex: 30,
        name: 'hospitals'
      }))
    }
  }

  if (Array.isArray(mapLayerData.value.parks)) {
    const parkFeatures = []
    mapLayerData.value.parks.forEach(item => {
      if (!item?.lng || !item?.lat) return
      const pointFeature = new Feature({
        geometry: new Point(olProj.fromLonLat([Number(item.lng), Number(item.lat)]))
      })
      pointFeature.set('detailData', {
        detailType: 'Park',
        name: item.name || '公园',
        lng: item.lng,
        lat: item.lat,
        area: item.area
      })
      pointFeature.setStyle(getEmergencyIconStyle('park', pointFeature))
      parkFeatures.push(pointFeature)
      fitFeatures.push(pointFeature)
    })
    if (parkFeatures.length) {
      map.addLayer(createVectorLayer({
        features: parkFeatures,
        zIndex: 28,
        name: 'parks'
      }))
    }
  }

  if (selectedPoint.value) {
    const pointFeature = new Feature({
      geometry: new Point(olProj.fromLonLat([selectedPoint.value.lng, selectedPoint.value.lat]))
    })
    pointFeature.set('detailData', {
      detailType: 'Start Point',
      name: 'Manual Selected Location',
      lng: selectedPoint.value.lng,
      lat: selectedPoint.value.lat
    })
    const pointLayer = createVectorLayer({
      features: [pointFeature],
      zIndex: 90,
      name: 'selected-point',
      style: getEmergencyIconStyle('selected', pointFeature)
    })
    map.addLayer(pointLayer)
    fitFeatures.push(pointFeature)
  }

  const coverageItems = [
    {
      feature: hospitalCoverageFeature.value,
      color: 'rgba(30, 64, 175, 0.20)',
      stroke: '#3b82f6',
      name: 'hospital-coverage'
    },
    {
      feature: parkCoverageFeature.value,
      color: 'rgba(30, 64, 175, 0.18)',
      stroke: '#3b82f6',
      name: 'park-coverage'
    }
  ].filter(item => item.feature)

  coverageItems.forEach(item => {
    const polygonFeatures = createPolygonFeatures(item.feature.geometry)
    polygonFeatures.forEach(feature => {
      feature.set('detailData', {
        detailType: item.name,
        name: item.feature?.properties?.name || item.name,
        elderly_count: item.feature?.properties?.elderly_count,
        coverage_area: item.feature?.properties?.coverage_area
      })
      feature.setStyle(new Style({
        fill: new Fill({ color: item.color }),
        stroke: new Stroke({ color: item.stroke, width: 2 })
      }))
      fitFeatures.push(feature)
    })
    if (polygonFeatures.length) {
      map.addLayer(createVectorLayer({
        features: polygonFeatures,
        zIndex: 50,
        name: item.name
      }))
    }
  })

  if (Array.isArray(isochroneData.value?.features)) {
    const sorted = [...isochroneData.value.features].sort((a, b) => (b.properties?.minutes || 0) - (a.properties?.minutes || 0))
    sorted.forEach((item, idx) => {
      const polygonFeatures = createPolygonFeatures(item.geometry)
      const fillColor = item?.properties?.color || 'rgba(30, 64, 175, 0.18)'
      polygonFeatures.forEach(feature => {
        feature.set('detailData', {
          detailType: 'Isochrone',
          name: `${item?.properties?.minutes || '-'} minute ring`,
          minutes: item?.properties?.minutes,
          color: fillColor
        })
        feature.setStyle(new Style({
          fill: new Fill({ color: fillColor }),
          stroke: new Stroke({ color: '#3b82f6', width: 1 })
        }))
        fitFeatures.push(feature)
      })
      if (polygonFeatures.length) {
        map.addLayer(createVectorLayer({
          features: polygonFeatures,
          zIndex: 40 + idx,
          name: 'isochrone-' + idx
        }))
      }
    })
  }

  if (Array.isArray(emergencyRouteData.value?.route?.features)) {
    const lineFeatures = []
    emergencyRouteData.value.route.features.forEach(item => {
      if (item?.geometry?.type !== 'LineString' || !Array.isArray(item.geometry.coordinates)) return
      const feature = new Feature({
        geometry: new LineString(item.geometry.coordinates.map(coord => olProj.fromLonLat(coord)))
      })
      feature.set('detailData', {
        detailType: 'Emergency Route',
        name: item?.properties?.name || 'Emergency Route',
        distance: item?.properties?.distance,
        duration: item?.properties?.duration
      })
      feature.setStyle(new Style({
        stroke: new Stroke({ color: '#3b82f6', width: 4, lineDash: [6, 4] })
      }))
      lineFeatures.push(feature)
      fitFeatures.push(feature)
    })
    if (lineFeatures.length) {
      map.addLayer(createVectorLayer({
        features: lineFeatures,
        zIndex: 70,
        name: 'emergency-route'
      }))
    }
  }

  if (emergencyRouteData.value?.nearestHospital?.coordinates) {
    const [hospitalLng, hospitalLat] = emergencyRouteData.value.nearestHospital.coordinates
    const hospitalFeature = new Feature({
      geometry: new Point(olProj.fromLonLat(emergencyRouteData.value.nearestHospital.coordinates))
    })
    hospitalFeature.set('detailData', {
      detailType: 'Hospital',
      name: emergencyRouteData.value.nearestHospital.name || 'Hospital',
      distance: emergencyRouteData.value.nearestHospital.distance,
      lng: hospitalLng,
      lat: hospitalLat
    })
    hospitalFeature.setStyle(getEmergencyIconStyle('hospital-nearest', hospitalFeature))
    map.addLayer(createVectorLayer({
      features: [hospitalFeature],
      zIndex: 80,
      name: 'nearest-hospital'
    }))
    fitFeatures.push(hospitalFeature)
  }

  if (smartDispatchData.value?.emergency?.coordinates) {
    const dispatchFeatures = []
    const [emergencyLng, emergencyLat] = smartDispatchData.value.emergency.coordinates
    const emergencyFeature = new Feature({
      geometry: new Point(olProj.fromLonLat(smartDispatchData.value.emergency.coordinates))
    })
    emergencyFeature.set('detailData', {
      detailType: 'Emergency',
      name: smartDispatchData.value.emergency.name || 'Emergency',
      alarm_level: smartDispatchData.value.emergency.alarm_level,
      lng: emergencyLng,
      lat: emergencyLat
    })
    emergencyFeature.setStyle(getEmergencyIconStyle('emergency', emergencyFeature))
    dispatchFeatures.push(emergencyFeature)
    fitFeatures.push(emergencyFeature)

    ;(smartDispatchData.value.recommended_staff || []).forEach(staff => {
      if (!Array.isArray(staff.coordinates)) return
      const staffPoint = new Point(olProj.fromLonLat(staff.coordinates))
      const staffFeature = new Feature({ geometry: staffPoint })
      const [staffLng, staffLat] = staff.coordinates
      staffFeature.set('detailData', {
        detailType: 'Staff',
        name: staff.name || 'Staff',
        score: staff.score,
        distance: staff.distance,
        lng: staffLng,
        lat: staffLat
      })
      staffFeature.setStyle(getEmergencyIconStyle('staff', staffFeature))
      dispatchFeatures.push(staffFeature)
      fitFeatures.push(staffFeature)

      const routeFeature = new Feature({
        geometry: new LineString([
          olProj.fromLonLat(staff.coordinates),
          olProj.fromLonLat(smartDispatchData.value.emergency.coordinates)
        ])
      })
      routeFeature.setStyle(new Style({
        stroke: new Stroke({ color: '#22c55e', width: 2.5 })
      }))
      dispatchFeatures.push(routeFeature)
    })

    if (dispatchFeatures.length) {
      map.addLayer(createVectorLayer({
        features: dispatchFeatures,
        zIndex: 95,
        name: 'smart-dispatch'
      }))
    }
  }

  if (Array.isArray(globalDispatchPlan.value?.assignments) && !smartDispatchData.value) {
    const planFeatures = []
    globalDispatchPlan.value.assignments.forEach(item => {
      if (!item?.staff_lng || !item?.staff_lat || !item?.emergency_lng || !item?.emergency_lat) return
      const routeFeature = new Feature({
        geometry: new LineString([
          olProj.fromLonLat([item.staff_lng, item.staff_lat]),
          olProj.fromLonLat([item.emergency_lng, item.emergency_lat])
        ])
      })
      routeFeature.setStyle(new Style({
        stroke: new Stroke({ color: '#e5e7eb', width: 2, lineDash: [4, 4] })
      }))
      planFeatures.push(routeFeature)
      fitFeatures.push(routeFeature)
    })
    if (planFeatures.length) {
      map.addLayer(createVectorLayer({
        features: planFeatures,
        zIndex: 92,
        name: 'global-plan'
      }))
    }
  }

  if (trainingLayerVisible.value && Array.isArray(trainingResults.value?.assignments) && trainingResults.value.assignments.length) {
    const trainingFeatures = []
    const staffPointMap = new Map()
    const emergencyPointMap = new Map()

    trainingResults.value.assignments.forEach((item, index) => {
      if (![item.staff_lng, item.staff_lat, item.emergency_lng, item.emergency_lat].every(Number.isFinite)) return
      const staffCoord = [item.staff_lng, item.staff_lat]
      const emergencyCoord = [item.emergency_lng, item.emergency_lat]

      const routeFeature = new Feature({
        geometry: new LineString([
          olProj.fromLonLat(staffCoord),
          olProj.fromLonLat(emergencyCoord)
        ])
      })
      routeFeature.set('detailData', {
        detailType: 'MADDPG训练派单',
        assignmentIndex: index + 1,
        staff_id: item.staff_id,
        emergency_id: item.emergency_id,
        score: item.score,
        distance: item.distance
      })
      routeFeature.setStyle([
        new Style({
          stroke: new Stroke({ color: 'rgba(139, 92, 246, 0.24)', width: 6 })
        }),
        new Style({
          stroke: new Stroke({ color: '#7c3aed', width: 3.2, lineDash: [10, 6] })
        })
      ])
      trainingFeatures.push(routeFeature)
      fitFeatures.push(routeFeature)

      const staffKey = `${item.staff_id}:${item.staff_lng.toFixed(6)},${item.staff_lat.toFixed(6)}`
      if (!staffPointMap.has(staffKey)) {
        const staffFeature = new Feature({
          geometry: new Point(olProj.fromLonLat(staffCoord))
        })
        staffFeature.set('detailData', {
          detailType: 'MADDPG工作人员',
          staff_id: item.staff_id,
          name: item.staff_name || `工作人员-${item.staff_id}`,
          lng: item.staff_lng,
          lat: item.staff_lat
        })
        staffFeature.setStyle(getEmergencyIconStyle('maddpg-staff', staffFeature))
        const staffCoreFeature = new Feature({
          geometry: new Point(olProj.fromLonLat(staffCoord))
        })
        staffCoreFeature.set('detailData', staffFeature.get('detailData'))
        staffCoreFeature.setStyle(getEmergencyIconStyle('maddpg-staff', staffCoreFeature))
        staffPointMap.set(staffKey, [staffFeature, staffCoreFeature])
      }

      const emergencyKey = `${item.emergency_id}:${item.emergency_lng.toFixed(6)},${item.emergency_lat.toFixed(6)}`
      if (!emergencyPointMap.has(emergencyKey)) {
        const emergencyFeature = new Feature({
          geometry: new Point(olProj.fromLonLat(emergencyCoord))
        })
        emergencyFeature.set('detailData', {
          detailType: 'MADDPG紧急事件',
          emergency_id: item.emergency_id,
          name: item.emergency_name || `紧急事件-${item.emergency_id}`,
          lng: item.emergency_lng,
          lat: item.emergency_lat
        })
        emergencyFeature.setStyle(getEmergencyIconStyle('maddpg-emergency', emergencyFeature))
        const emergencyCoreFeature = new Feature({
          geometry: new Point(olProj.fromLonLat(emergencyCoord))
        })
        emergencyCoreFeature.set('detailData', emergencyFeature.get('detailData'))
        emergencyCoreFeature.setStyle(getEmergencyIconStyle('maddpg-emergency', emergencyCoreFeature))
        emergencyPointMap.set(emergencyKey, [emergencyFeature, emergencyCoreFeature])
      }
    })

    staffPointMap.forEach(featureGroup => {
      featureGroup.forEach(feature => {
        trainingFeatures.push(feature)
        fitFeatures.push(feature)
      })
    })
    emergencyPointMap.forEach(featureGroup => {
      featureGroup.forEach(feature => {
        trainingFeatures.push(feature)
        fitFeatures.push(feature)
      })
    })

    if (trainingFeatures.length) {
      const trainingLayer = createVectorLayer({
        features: trainingFeatures,
        zIndex: 86,
        name: 'maddpg-training-layer'
      })
      map.addLayer(trainingLayer)
      trainingLayer.changed?.()
    }
  }

  fitToFeatures(fitFeatures)
  map.renderSync?.()
}

async function calculateIsochrone() {
  if (!selectedPoint.value) {
    ElMessage.warning('请先在地图上选择起点')
    return
  }
  isochroneLoading.value = true
  try {
    const response = await mapApi.getIsochrone({
      lng: selectedPoint.value.lng,
      lat: selectedPoint.value.lat,
      mode: transportMode.value
    })
    isochroneData.value = response
    ElMessage.success('等时圈计算完成')
  } catch (error) {
    console.error('calculate isochrone failed:', error)
    ElMessage.error('等时圈计算失败')
  } finally {
    isochroneLoading.value = false
  }
}

function pickCoverageFeature(response, analysisType) {
  const features = Array.isArray(response?.features) ? response.features : []
  return features.find(item => item?.properties?.analysisType === analysisType) || null
}

async function analyzeCoverage(target) {
  if (target === 'hospital') {
    hospitalCoverageLoading.value = true
    parkCoverageFeature.value = null
  } else {
    parkCoverageLoading.value = true
    hospitalCoverageFeature.value = null
  }
  try {
    const response = await mapApi.getIsochroneCoverage({
      target,
      hospitalMinutes: 15,
      parkMinutes: 15
    })
    if (target === 'hospital') {
      hospitalCoverageFeature.value = pickCoverageFeature(response, 'hospital_coverage')
      ElMessage.success(hospitalCoverageFeature.value ? '医院覆盖分析完成' : '未生成医院覆盖面')
    } else {
      parkCoverageFeature.value = pickCoverageFeature(response, 'park_coverage')
      ElMessage.success(parkCoverageFeature.value ? '公园覆盖分析完成' : '未生成公园覆盖面')
    }
  } catch (error) {
    console.error('analyze coverage failed:', error)
    ElMessage.error('覆盖分析失败')
  } finally {
    hospitalCoverageLoading.value = false
    parkCoverageLoading.value = false
  }
}

async function calculateEmergencyRoute() {
  if (!selectedPoint.value) {
    ElMessage.warning('请先在地图上选择老人位置')
    return
  }
  emergencyRouteLoading.value = true
  try {
    const response = await api.get('/map/emergency-route', {
      params: { lng: selectedPoint.value.lng, lat: selectedPoint.value.lat }
    })
    emergencyRouteData.value = response
    ElMessage.success('紧急就医路线计算完成')
  } catch (error) {
    console.error('calculate emergency route failed:', error)
    ElMessage.error('紧急就医路线计算失败')
  } finally {
    emergencyRouteLoading.value = false
  }
}

function clearPathData() {
  isochroneData.value = null
  hospitalCoverageFeature.value = null
  parkCoverageFeature.value = null
  emergencyRouteData.value = null
  selectedPoint.value = null
}

async function loadEmergencies() {
  emergenciesLoading.value = true
  try {
    const response = await maddpgApi.getEmergencies()
    emergencies.value = (response?.emergencies || [])
      .filter(item => item.id !== undefined && item.id !== null)
      .map(item => ({ ...item, id: Number(item.id) }))
  } catch (error) {
    console.error('load emergencies failed:', error)
    ElMessage.error('加载紧急事件失败')
  } finally {
    emergenciesLoading.value = false
  }
}

async function performSmartDispatch() {
  if (!selectedEmergencyId.value) {
    ElMessage.warning('请选择紧急事件')
    return
  }
  dispatchLoading.value = true
  try {
    let response
    try {
      const maddpgResponse = await maddpgApi.recommend(selectedEmergencyId.value)
      response = {
        emergency: {
          id: selectedEmergencyId.value,
          name: `事件${maddpgResponse.emergency_id}`,
          type: '紧急事件',
          alarm_level: maddpgResponse.alarm_level,
          coordinates: [maddpgResponse.emergency_lng, maddpgResponse.emergency_lat]
        },
        recommended_staff: (maddpgResponse.recommendations || []).map(item => ({
          id: item.staff_id,
          name: item.staff_name,
          coordinates: [item.staff_lng, item.staff_lat],
          distance: item.distance,
          score: item.score
        }))
      }
    } catch (maddpgError) {
      console.warn('maddpg recommend failed, fallback dispatch api:', maddpgError)
      response = await dispatchApi.smartDispatch(selectedEmergencyId.value)
    }
    smartDispatchData.value = response
    globalDispatchPlan.value = null
    ElMessage.success('智能调度完成')
  } catch (error) {
    console.error('perform smart dispatch failed:', error)
    ElMessage.error('智能调度失败')
  } finally {
    dispatchLoading.value = false
  }
}

async function loadGlobalDispatch() {
  dispatchPlanLoading.value = true
  try {
    const response = await maddpgApi.getDispatchPlan()
    if (response?.status === 'success') {
      globalDispatchPlan.value = response
      smartDispatchData.value = null
      ElMessage.success(`全局调度完成: ${response.assigned_count}/${response.total_emergencies}`)
    } else {
      ElMessage.error('获取全局调度失败')
    }
  } catch (error) {
    console.error('load global dispatch failed:', error)
    ElMessage.error('获取全局调度失败')
  } finally {
    dispatchPlanLoading.value = false
  }
}

function clearDispatchData() {
  smartDispatchData.value = null
  globalDispatchPlan.value = null
  selectedEmergencyId.value = null
}

async function trainMADDPG() {
  trainingLoading.value = true
  try {
    trainingResults.value = null
    await maddpgApi.train(3)
    ElMessage.success('已启动MADDPG 训练')
    await refreshTrainingStatus()
    startTrainingPoll()
  } catch (error) {
    console.error('train maddpg failed:', error)
    ElMessage.error('启动训练失败')
  } finally {
    trainingLoading.value = false
  }
}

async function refreshTrainingStatus() {
  trainingStatusLoading.value = true
  try {
    const response = await maddpgApi.getTrainingStatus()
    trainingStatus.value = response?.training || null
    if (trainingStatus.value?.status === 'trained' && !trainingResults.value) {
      await loadTrainingResults(true)
    }
  } catch (error) {
    console.error('refresh training status failed:', error)
    ElMessage.error('获取训练状态失败')
  } finally {
    trainingStatusLoading.value = false
  }
}

function startTrainingPoll() {
  if (trainingPollTimer) {
    clearInterval(trainingPollTimer)
  }
  trainingPollTimer = setInterval(async () => {
    const previousStatus = trainingStatus.value?.status
    await refreshTrainingStatus()
    if (trainingStatus.value?.status === 'trained' && previousStatus !== 'trained') {
      await loadTrainingResults(true)
      ElMessage.success('MADDPG 训练完成，已加载图层结果')
    }
    if (!trainingStatus.value?.isTraining) {
      clearInterval(trainingPollTimer)
      trainingPollTimer = null
    }
  }, 3000)
}

watch(
  [
    selectedPoint,
    isochroneData,
    hospitalCoverageFeature,
    parkCoverageFeature,
    emergencyRouteData,
    smartDispatchData,
    globalDispatchPlan,
    trainingResults,
    trainingLayerVisible,
    mapLayerData
  ],
  () => {
    renderMapOverlays()
  },
  { deep: true }
)

onMounted(async () => {
  await loadEmergencies()
  await refreshTrainingStatus()
  await fetchMapLayerData()
  if (trainingStatus.value?.status === 'trained') {
    await loadTrainingResults(true)
  }
})

onUnmounted(() => {
  if (olMapRef.value && mapClickHandler) {
    olMapRef.value.un('singleclick', mapClickHandler)
  }
  if (olMapRef.value && mapHoverHandler) {
    olMapRef.value.un('pointermove', mapHoverHandler)
  }
  const viewport = olMapRef.value?.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
  }
  if (trainingPollTimer) {
    clearInterval(trainingPollTimer)
    trainingPollTimer = null
  }
})
</script>

<style scoped>
.map-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}

.map-view {
  width: 100%;
  height: 100%;
}

.map-tip {
  position: absolute;
  left: 12px;
  bottom: 12px;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(17, 24, 39, 0.72);
  color: #f9fafb;
  font-size: 12px;
  z-index: 9;
}

.side-wrap {
  padding: 12px;
}

.section-card {
  margin-bottom: 12px;
  padding: 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fbfcfd;
}

.section-title {
  margin-bottom: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
}

.btn-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.footer-stats {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}

.stat-label {
  font-size: 12px;
  color: #6b7280;
}

.stat-value {
  margin-top: 4px;
  font-size: 18px;
  font-weight: 600;
  color: #111827;
}

.map-tip {
  border: 1px solid rgba(188, 210, 242, 0.82);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-primary);
  box-shadow: 0 12px 22px rgba(101, 154, 223, 0.12);
}

.section-card {
  border-color: rgba(188, 210, 242, 0.82);
  border-radius: 16px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(244, 249, 255, 0.94));
  box-shadow: 0 12px 24px rgba(101, 154, 223, 0.08);
}

.section-title,
.stat-value {
  color: var(--gis-text-primary);
}

.stat-label {
  color: var(--gis-text-muted);
}
</style>

