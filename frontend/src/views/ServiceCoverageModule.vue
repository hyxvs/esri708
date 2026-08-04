<template>
  <div class="dashboard-page">
    <PageHeader />
    <main class="dashboard-main">
      <AnalysisMapShell
        title="服务覆盖分析"
        :show-header="false"
        :show-module-nav="false"
        :default-tools-open="false"
        :default-side-collapsed="true"
        right-panel-width="520px"
        min-map-height="520px"
        export-file-prefix="service-coverage"
    >
      <template #toolbar>
        <el-select v-model="baseMap" size="small" style="width: 130px;">
          <el-option label="标准地图" value="standard" />
          <el-option label="卫星地图" value="satellite" />
          <el-option label="暗黑地图" value="dark" />
        </el-select>
        <el-select v-model="selectedAnalysisType" size="small" style="width: 150px;">
          <el-option label="服务覆盖分析" value="coverage" />
          <el-option label="盲区分析" value="blind" />
          <el-option label="均等化分析" value="equality" />
        </el-select>
        <div v-if="selectedAnalysisType === 'coverage' || selectedAnalysisType === 'blind'" class="method-param-group">
          <el-select v-model="coverageMode" size="small" style="width: 150px;">
            <el-option label="欧氏距离覆盖" value="euclidean" />
            <el-option label="路网等时圈覆盖" value="network-isochrone" />
          </el-select>
          <div v-if="coverageMode === 'network-isochrone'" class="method-param-item">
            <span class="method-param-label">等时圈(分钟)</span>
            <el-input-number
              v-model="networkParams.minutes"
              size="small"
              :min="5"
              :max="120"
              :step="5"
              :controls="false"
              style="width: 95px;"
            />
          </div>
        </div>
        <div v-if="selectedAnalysisType === 'blind'" class="blind-param-group">
          <div class="blind-param-item">
            <span class="blind-param-label">最小盲区面积(m²)</span>
            <el-input-number
              v-model="blindParams.minBlindAreaSize"
              size="small"
              :min="0"
              :max="5000000"
              :step="10000"
              :controls="false"
              style="width: 130px;"
            />
          </div>
        </div>
        <div v-if="selectedAnalysisType === 'equality'" class="equality-param-group">
          <div class="equality-param-item">
            <span class="equality-param-label">服务半径(m)</span>
            <el-input-number
              v-model="equalityParams.serviceRadius"
              size="small"
              :min="500"
              :max="10000"
              :step="100"
              :controls="false"
              style="width: 95px;"
            />
          </div>
          <div class="equality-param-item">
            <span class="equality-param-label">设施/千人</span>
            <el-input-number
              v-model="equalityParams.facilityPer1000Target"
              size="small"
              :min="0.5"
              :max="20"
              :step="0.5"
              :precision="1"
              :controls="false"
              style="width: 95px;"
            />
          </div>
          <div class="equality-param-item">
            <span class="equality-param-label">员工/人</span>
            <el-input-number
              v-model="equalityParams.staffPer1000Target"
              size="small"
              :min="1"
              :max="100"
              :step="1"
              :controls="false"
              style="width: 95px;"
            />
          </div>
        </div>
        <ToolbarActionButton size="small" icon="analysis" type="primary" :loading="analyzing" @click="runAnalysis">
          运行分析
        </ToolbarActionButton>
        <ToolbarActionButton size="small" icon="data" :loading="loading" @click="loadAllData">加载所有数据</ToolbarActionButton>
        <ToolbarActionButton size="small" icon="hospital" :loading="hospitalCoverageLoading" @click="analyzeCoverage('hospital')">
          医院15分钟覆盖
        </ToolbarActionButton>
        <ToolbarActionButton size="small" icon="park" :loading="parkCoverageLoading" @click="analyzeCoverage('park')">
          公园15分钟覆盖
        </ToolbarActionButton>
        <div class="map-chip-row">
          <button
            type="button"
            class="map-chip"
            :class="{ 'map-chip--active': showServiceAreas }"
            @click="showServiceAreas = !showServiceAreas"
          >
            <span class="map-chip__dot" style="background: #2563eb;"></span>
            <span>服务覆盖分析</span>
          </button>
          <button
            type="button"
            class="map-chip"
            :class="{ 'map-chip--active': showBlindAreas }"
            @click="showBlindAreas = !showBlindAreas"
          >
            <span class="map-chip__dot" style="background: #db2777;"></span>
            <span>盲区分析</span>
          </button>
          <button
            type="button"
            class="map-chip"
            :class="{ 'map-chip--active': showHospitals }"
            @click="showHospitals = !showHospitals"
          >
            <span class="map-chip__icon" v-html="facilityChipIcon"></span>
            <span>设施点</span>
          </button>
        </div>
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
        </div>
      </template>

      <template #side>
        <div class="side-wrap">
          <div class="section-card" style="margin-bottom: 12px;">
            <div class="section-title">15分钟覆盖分析</div>
            <el-descriptions :column="2" size="small" border>
              <el-descriptions-item label="医院覆盖">{{ hospitalCoverageFeature ? '已生成' : '未生成' }}</el-descriptions-item>
              <el-descriptions-item label="公园覆盖">{{ parkCoverageFeature ? '已生成' : '未生成' }}</el-descriptions-item>
            </el-descriptions>
          </div>
          <div v-if="hasAnalysisResult">
            <el-tabs v-model="activeTab"> 
              <el-tab-pane label="盲区分析" name="blind">
                <el-table :data="blindAreasData" size="small" max-height="560" @row-click="handleBlindAreaClick">
                  <el-table-column prop="name" label="盲区名称" min-width="120" />
                  <el-table-column prop="elderly_count" label="老年人数" width="90" />
                  <el-table-column prop="priority_level" label="优先级" width="90">
                    <template #default="{ row }">
                      <el-tag :type="priorityTagType(row.priority_level)" size="small">{{ row.priority_level }}</el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column prop="nearest_facility_distance" label="最近设施距离(m)" width="110" />
                </el-table>
              </el-tab-pane>

              <el-tab-pane label="资源优先级" name="priority">
                <el-table :data="priorityData" size="small" max-height="560" @row-click="handlePriorityRowClick">
                  <el-table-column prop="blind_area_name" label="盲区名称" min-width="120" />
                  <el-table-column prop="priority_score" label="优先级" width="90">
                    <template #default="{ row }">
                      {{ row.priority_score ? Number(row.priority_score).toFixed(2) : '-' }}
                    </template>
                  </el-table-column>
                  <el-table-column prop="elderly_count" label="老年人数" width="90" />
                  <el-table-column prop="recommended_facility_type" label="推荐设施类型" width="110" />
                </el-table>
              </el-tab-pane>

              <el-tab-pane label="均等化分析" name="equality">
                <el-table :data="equalityData" size="small" max-height="560" @row-click="handleEqualityRowClick">
                  <el-table-column prop="boundary_name" label="盲区名称" min-width="120" />
                  <el-table-column prop="total_elderly" label="老年人数" width="90" />
                  <el-table-column prop="service_equality_index" label="均等化指数" width="100">
                    <template #default="{ row }">
                      <el-progress
                        :percentage="Math.round(Number(row.service_equality_index || 0) * 100)"
                        :color="equalityColor(row.service_equality_index)"
                      />
                    </template>
                  </el-table-column>
                  <el-table-column prop="ranking" label="排名" width="80" />
                </el-table>
              </el-tab-pane>

              <el-tab-pane label="覆盖汇总" name="coverage">
                <el-table :data="coverageSummaryData" size="small" max-height="560">
                  <el-table-column prop="facility_type" label="设施类型" min-width="120" />
                  <el-table-column prop="facility_count" label="设施数" width="80" />
                  <el-table-column prop="total_served" label="服务人数" />
                  <el-table-column prop="total_unserved" label="未服务人数" width="100" />
                  <el-table-column prop="avg_coverage_rate" label="覆盖率(%)" width="100" />
                </el-table>
              </el-tab-pane>
            </el-tabs>
          </div>
          <div v-else class="empty-analysis-tip">
            <el-empty description="请点击「运行分析」按钮执行分析" />
          </div>
        </div>
      </template>

      <template #left>
        <StatsChartPanel
          title="服务覆盖分析"
          :items="leftChartItems"
          chart-type="bar-horizontal"
        />
      </template>
    </AnalysisMapShell>
    </main>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import GeoJSON from 'ol/format/GeoJSON'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Style from 'ol/style/Style'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import Text from 'ol/style/Text'
import { Circle as CircleStyle, Icon } from 'ol/style'
import * as olProj from 'ol/proj'
import { createEmpty, extend, isEmpty } from 'ol/extent'
import AnalysisMapShell from '@/components/layout/AnalysisMapShell.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import MapBaseLayer from '@/components/map/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/map/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/ui/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ui/ToolbarActionButton.vue'
import { coverageApi, mapApi, convertSuperMapToGeoJSON } from '@/api'

const geojsonFormat = new GeoJSON()

const baseMap = ref('standard')
const selectedAnalysisType = ref('coverage')
const activeTab = ref('blind')
const loading = ref(false)
const analyzing = ref(false)
const hasAnalysisResult = ref(false)

const showServiceAreas = ref(true)
const showBlindAreas = ref(true)
const showHospitals = ref(true)
const hospitalCoverageFeature = ref(null)
const parkCoverageFeature = ref(null)
const hospitalCoverageLoading = ref(false)
const parkCoverageLoading = ref(false)

function buildLegendIcon(color, iconPath) {
  const filledPath = iconPath.replace(/<path/g, `<path fill="${color}" stroke="${color}"`).replace(/<circle/g, `<circle fill="${color}"`).replace(/<polyline/g, `<polyline stroke="${color}"`).replace(/<line/g, `<line stroke="${color}"`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20"><g transform="translate(4,4) scale(0.67)">${filledPath}</g></svg>`
}

const facilityChipIcon = computed(() => buildLegendIcon('#4be0b5', '<path d="M3 21V5h2v16H3zm4-16v16h2V5H7zm4-2h2v18h-2V3zm4 2v16h2V5h-2zm4-2h2v18h-2V3z"/>'))

const coverageMode = ref('euclidean')
const networkParams = ref({
  minutes: 15
})
const blindParams = ref({
  minBlindAreaSize: 20000
})
const equalityParams = ref({
  serviceRadius: 3000,
  facilityPer1000Target: 5,
  staffPer1000Target: 25
})

const mapBaseLayerRef = ref(null)
const olMapRef = ref(null)

const statistics = ref({})
const blindAreasRaw = ref([])
const serviceAreasRaw = ref([])
const equalityRaw = ref([])
const blindAreasData = ref([])
const priorityData = ref([])
const equalityData = ref([])
const coverageSummaryData = ref([])
const facilityPointsData = ref([])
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

const coverageIconCache = new Map()

function buildCoverageIconSvg(item) {
  const iconType = String(item.iconType || '').toLowerCase()
  const facilityType = String(item.type || item.facility_type || item.facilityType || '').toLowerCase()
  
  const iconDefs = {
    default: { color: '#3b82f6', path: '<path d="M3 21V5h2v16H3zm4-16v16h2V5H7zm4-2h2v18h-2V3zm4 2v16h2V5h-2zm4-2h2v18h-2V3z"/>' },
    nursing: { color: '#22c55e', path: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>' },
    dayCare: { color: '#84cc16', path: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>' },
    rehabilitation: { color: '#10b981', path: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l6.59-6.59L19 8l-8 8z"/>' },
    clinic: { color: '#d946ef', path: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>' },
    pharmacy: { color: '#a855f7', path: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/>' },
    hospital: { color: '#ef4444', path: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>' },
    highlight: { color: '#ff8f00', path: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>' }
  }

  let resolvedIconType = iconType || 'default'
  if (!iconType) {
    if (facilityType.includes('养老') || facilityType.includes('nursing')) {
      resolvedIconType = 'nursing'
    } else if (facilityType.includes('日间') || facilityType.includes('day')) {
      resolvedIconType = 'dayCare'
    } else if (facilityType.includes('康复') || facilityType.includes('rehab')) {
      resolvedIconType = 'rehabilitation'
    } else if (facilityType.includes('诊所') || facilityType.includes('clinic')) {
      resolvedIconType = 'clinic'
    } else if (facilityType.includes('药房') || facilityType.includes('pharmacy')) {
      resolvedIconType = 'pharmacy'
    } else if (facilityType.includes('医院') || facilityType.includes('hospital')) {
      resolvedIconType = 'hospital'
    }
  }

  const def = iconDefs[resolvedIconType] || iconDefs.default
  const filledPath = def.path.replace(/<path/g, `<path fill="${def.color}" stroke="${def.color}"`).replace(/<circle/g, `<circle fill="${def.color}"`).replace(/<polyline/g, `<polyline stroke="${def.color}"`).replace(/<line/g, `<line stroke="${def.color}"`)
  const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28"><g transform="translate(4,4) scale(0.67)">${filledPath}</g></svg>`
  
  return {
    src: 'data:image/svg+xml,' + encodeURIComponent(svg),
    color: def.color,
    iconType
  }
}

function getCoverageIconStyle(item) {
  const { src, color, iconType } = buildCoverageIconSvg(item)
  const cacheKey = `${iconType}:${color}`
  
  if (!coverageIconCache.has(cacheKey)) {
    coverageIconCache.set(cacheKey, new Style({
      image: new Icon({
        src,
        width: 28,
        height: 28,
        anchor: [0.5, 0.5]
      })
    }))
  }
  
  return coverageIconCache.get(cacheKey)
}

const leftChartItems = computed(() => ([
  { label: '盲区数量', value: statistics.value?.blindAreasStatistics?.totalBlindAreas || 0 },
  { label: '盲区老人', value: statistics.value?.blindAreasStatistics?.totalBlindElderly || 0 },
  { label: '均等化指数', value: Number(statistics.value?.equalityStatistics?.avg_equality_index || 0) },
  { label: '医院15分覆盖', value: hospitalCoverageFeature ? 1 : 0, display: hospitalCoverageFeature ? '已生成' : '未生成' },
  { label: '公园15分覆盖', value: parkCoverageFeature ? 1 : 0, display: parkCoverageFeature ? '已生成' : '未生成' }
]))

function setHoverCardPosition(pixel) {
  const viewport = olMapRef.value?.getViewport?.()
  const width = viewport?.clientWidth || 0
  const height = viewport?.clientHeight || 0
  hoverCardPosition.value = {
    x: Math.max(12, Math.min((pixel?.[0] || 0) + 18, Math.max(12, width - 360 - 12))),
    y: Math.max(12, Math.min((pixel?.[1] || 0) + 18, Math.max(12, height - 280 - 12)))
  }
}

function createHoverInfo(title, badge, metrics = [], details = []) {
  return {
    eyebrow: 'Coverage Hover',
    title,
    badge,
    metrics: metrics.filter(item => item.value != null && item.value !== ''),
    details: details.filter(item => item.value != null && item.value !== '')
  }
}

function buildCoverageHoverInfo(feature, layer) {
  const facilityData = feature?.get?.('facilityData')
  if (facilityData) {
    return createHoverInfo(
      facilityData.facility_name || '设施点',
      facilityData.facility_type || '设施',
      [
        { label: '服务半径', value: facilityData.service_radius != null ? `${facilityData.service_radius} 米` : null },
        { label: '已服务人数', value: facilityData.elderly_within_service + ' 人' },
        { label: '覆盖率', value: facilityData.coverage_rate != null ? `${Number(facilityData.coverage_rate).toFixed(2)}%` : null }
      ],
      [
        { label: '未服务人数', value: facilityData.elderly_outside_service + ' 人' },
        { label: '平均距离', value: facilityData.avg_distance_to_elderly != null ? `${Number(facilityData.avg_distance_to_elderly).toFixed(2)} 米` : null },
        { label: '位置', value: formatLngLat(facilityData.lng, facilityData.lat) }
      ]
    )
  }

  const props = feature?.getProperties?.() || {}
  delete props.geometry
  const layerName = layer?.get?.('name') || ''

  if (layerName === 'blind-areas') {
    return createHoverInfo(
      props.name || '盲区',
      props.priority_level || '待处理',
      [
        { label: '老年人数', value: props.elderly_count + ' 人' },
        { label: '面积', value: props.area_size != null ? Number(props.area_size).toFixed(2) + ' m²' : null },
        { label: '最近设施距离', value: props.nearest_facility_distance != null ? `${Number(props.nearest_facility_distance).toFixed(2)} 米` : null }
      ],
      [
        { label: '中心点', value: props.center_lng != null && props.center_lat != null ? formatLngLat(props.center_lng, props.center_lat) : null }
      ]
    )
  }

  if (layerName === 'service-areas') {
    return createHoverInfo(
      props.facility_name || props.name || '服务区域',
      props.facility_type || '覆盖分析',
      [
        { label: '覆盖半径', value: props.coverage_radius != null ? `${props.coverage_radius} 米` : null },
        { label: '服务老年人数', value: props.elderly_count + ' 人' },
        { label: '覆盖面积', value: props.coverage_area != null ? Number(props.coverage_area).toFixed(2) + ' m²' : null }
      ],
      [
        { label: '设施ID', value: props.facility_id }
      ]
    )
  }

  if (layerName === 'equality-areas') {
    return createHoverInfo(
      props.boundary_name || props.name || '均等区域',
      '均等分析',
      [
        { label: '老年人总数', value: props.total_elderly + ' 人' },
        { label: '服务均等指数', value: props.service_equality_index != null ? Number(props.service_equality_index).toFixed(3) : null },
        { label: '排名', value: '第 ' + props.ranking + ' 名' }
      ],
      []
    )
  }

  if (layerName === 'hospital-coverage') {
    return createHoverInfo(
      props.name || '医院15分钟覆盖',
      '医院覆盖',
      [
        { label: '覆盖老人数', value: props.elderly_count != null ? props.elderly_count + ' 人' : null },
        { label: '覆盖面积', value: props.coverage_area != null ? Number(props.coverage_area).toFixed(2) + ' m²' : null }
      ],
      []
    )
  }

  if (layerName === 'park-coverage') {
    return createHoverInfo(
      props.name || '公园15分钟覆盖',
      '公园覆盖',
      [
        { label: '覆盖老人数', value: props.elderly_count != null ? props.elderly_count + ' 人' : null },
        { label: '覆盖面积', value: props.coverage_area != null ? Number(props.coverage_area).toFixed(2) + ' m²' : null }
      ],
      []
    )
  }

  return null
}

let serviceAreaLayer = null
let blindAreaLayer = null
let equalityLayer = null
let hospitalLayer = null
let hospitalCoverageLayer = null
let parkCoverageLayer = null
let highlightLayer = null
let mapClickHandler = null
let mapHoverHandler = null
let mapLeaveHandler = null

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
  ensureLayers()
  bindMapClick(map)
  renderMapLayers()
}

function bindMapClick(map) {
  if (!map) return
  if (mapClickHandler) {
    map.un('singleclick', mapClickHandler)
  }
  if (mapHoverHandler) {
    map.un('pointermove', mapHoverHandler)
  }

  const viewport = map.getViewport?.()

  mapHoverHandler = event => {
    if (event.dragging) return

    let hitFeature = null
    let hitLayer = null

    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (layer === highlightLayer) {
        return false
      }
      hitFeature = feature
      hitLayer = layer
      return true
    })

    if (!hitFeature || !hitLayer) {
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
        color: '#2563eb',
        fillColor: 'rgba(59, 130, 246, 0.14)'
      })

      setHoverCardPosition(event.pixel)
      hoverInfoCard.value = buildCoverageHoverInfo(hitFeature, hitLayer)
    }
  }

  mapClickHandler = (event) => {
    let clickedFeature = null
    let clickedLayer = null
    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (layer === highlightLayer) {
        return false
      }
      clickedFeature = feature
      clickedLayer = layer
      return true
    })

    if (!clickedFeature) {
      mapBaseLayerRef.value?.clearHighlight?.()
      closeHoverCard()
      return event
    }

    const facilityData = clickedFeature.get('facilityData')
    if (facilityData) {
      mapBaseLayerRef.value?.highlightFeature?.(clickedFeature, {
        color: '#2563eb',
        fillColor: 'rgba(59, 130, 246, 0.14)'
      })

      isCardPinned.value = true
      setHoverCardPosition(event.pixel)
      hoverInfoCard.value = {
        eyebrow: '设施图层',
        title: facilityData.facility_name || '设施',
        badge: facilityData.facility_type || '',
        details: [
          { label: '设施类型', value: facilityData.facility_type || '-' },
          { label: '覆盖半径(m)', value: facilityData.service_radius == null ? '-' : facilityData.service_radius },
          { label: '服务人数', value: facilityData.elderly_within_service == null ? '-' : facilityData.elderly_within_service },
          { label: '未服务人数', value: facilityData.elderly_outside_service == null ? '-' : facilityData.elderly_outside_service },
          { label: '覆盖率(%)', value: facilityData.coverage_rate == null ? '-' : Number(facilityData.coverage_rate).toFixed(2) },
          { label: '平均服务距离(m)', value: facilityData.avg_distance_to_elderly == null ? '-' : Number(facilityData.avg_distance_to_elderly).toFixed(2) },
          { label: '经纬度', value: `${facilityData.lng}, ${facilityData.lat}` }
        ].filter(item => item.value !== '-')
      }
      return event
    }

    const layerName = clickedLayer?.get?.('name') || ''
    mapBaseLayerRef.value?.highlightFeature?.(clickedFeature, {
      color: layerName === 'blind-areas' ? '#db2777' : '#2563eb',
      fillColor: layerName === 'blind-areas' ? 'rgba(219, 39, 119, 0.16)' : 'rgba(59, 130, 246, 0.14)'
    })

    isCardPinned.value = true
    setHoverCardPosition(event.pixel)
    hoverInfoCard.value = buildCoverageHoverInfo(clickedFeature, clickedLayer)
    return event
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
}

function ensureLayers() {
  const map = olMapRef.value
  if (!map) return

  if (!serviceAreaLayer) {
    serviceAreaLayer = new VectorLayer({ source: new VectorSource(), zIndex: 20 })
    serviceAreaLayer.set('module', 'service-coverage')
    serviceAreaLayer.set('name', 'service-areas')
    map.addLayer(serviceAreaLayer)
  }

  if (!blindAreaLayer) {
    blindAreaLayer = new VectorLayer({ source: new VectorSource(), zIndex: 30 })
    blindAreaLayer.set('module', 'service-coverage')
    blindAreaLayer.set('name', 'blind-areas')
    map.addLayer(blindAreaLayer)
  }

  if (!equalityLayer) {
    equalityLayer = new VectorLayer({ source: new VectorSource(), zIndex: 25 })
    equalityLayer.set('module', 'service-coverage')
    equalityLayer.set('name', 'equality-areas')
    map.addLayer(equalityLayer)
  }

  if (!hospitalLayer) {
    hospitalLayer = new VectorLayer({ source: new VectorSource(), zIndex: 40 })
    hospitalLayer.set('module', 'service-coverage')
    hospitalLayer.set('name', 'hospitals')
    map.addLayer(hospitalLayer)
  }

  if (!hospitalCoverageLayer) {
    hospitalCoverageLayer = new VectorLayer({ source: new VectorSource(), zIndex: 35 })
    hospitalCoverageLayer.set('module', 'service-coverage')
    hospitalCoverageLayer.set('name', 'hospital-coverage')
    map.addLayer(hospitalCoverageLayer)
  }

  if (!parkCoverageLayer) {
    parkCoverageLayer = new VectorLayer({ source: new VectorSource(), zIndex: 34 })
    parkCoverageLayer.set('module', 'service-coverage')
    parkCoverageLayer.set('name', 'park-coverage')
    map.addLayer(parkCoverageLayer)
  }

  if (!highlightLayer) {
    highlightLayer = new VectorLayer({ source: new VectorSource(), zIndex: 60 })
    highlightLayer.set('module', 'service-coverage')
    highlightLayer.set('name', 'highlight')
    map.addLayer(highlightLayer)
  }
}

function fitFeatures(features) {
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

function readFeaturesFromCollection(featureCollection) {
  if (!featureCollection?.features) return []
  try {
    return geojsonFormat.readFeatures(featureCollection, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    })
  } catch (error) {
    console.warn('read features failed:', error)
    return []
  }
}

function renderMapLayers() {
  ensureLayers()
  if (!serviceAreaLayer || !blindAreaLayer || !equalityLayer || !hospitalLayer || !hospitalCoverageLayer || !parkCoverageLayer) return

  const fitPool = []

  const serviceSource = serviceAreaLayer.getSource()
  serviceSource.clear()
  if (hasAnalysisResult.value && showServiceAreas.value && serviceAreasRaw.value.length) {
    const features = readFeaturesFromCollection({
      type: 'FeatureCollection',
      features: serviceAreasRaw.value
    })
    features.forEach(feature => {
      feature.setStyle(new Style({
        fill: new Fill({ color: 'rgba(30, 64, 175, 0.20)' }),
        stroke: new Stroke({ color: '#3b82f6', width: 2 })
      }))
    })
    serviceSource.addFeatures(features)
    fitPool.push(...features)
  }

  const blindSource = blindAreaLayer.getSource()
  blindSource.clear()
  if (hasAnalysisResult.value && showBlindAreas.value && blindAreasRaw.value.length) {
    const features = readFeaturesFromCollection({
      type: 'FeatureCollection',
      features: blindAreasRaw.value
    })
    features.forEach(feature => {
      feature.setStyle(new Style({
        fill: new Fill({ color: 'rgba(239, 68, 68, 0.26)' }),
        stroke: new Stroke({ color: '#ef4444', width: 2 })
      }))
    })
    blindSource.addFeatures(features)
    fitPool.push(...features)
  }

  const equalitySource = equalityLayer.getSource()
  equalitySource.clear()
  if (hasAnalysisResult.value && equalityRaw.value.length) {
    const features = readFeaturesFromCollection({
      type: 'FeatureCollection',
      features: equalityRaw.value
    })
    features.forEach(feature => {
      const idx = Number(feature.get('service_equality_index') || 0)
      feature.setStyle(new Style({
        fill: new Fill({ color: equalityFillColor(idx) }),
        stroke: new Stroke({ color: '#455a64', width: 1.5 }),
        text: new Text({
          text: feature.get('boundary_name') || '',
          fill: new Fill({ color: '#37474f' }),
          font: '12px sans-serif',
          offsetY: 12
        })
      }))
    })
    equalitySource.addFeatures(features)
    if (!showBlindAreas.value && !showServiceAreas.value) {
      fitPool.push(...features)
    }
  }

  const hospitalSource = hospitalLayer.getSource()
    hospitalSource.clear()
    if (showHospitals.value && facilityPointsData.value.length) {
      const markerFeatures = facilityPointsData.value
        .filter(item => item.lng != null && item.lat != null)
        .map(item => {
          const feature = new Feature({
            geometry: new Point(olProj.fromLonLat([Number(item.lng), Number(item.lat)]))
          })
          feature.set('facilityData', item)
          feature.setStyle(getCoverageIconStyle(item))
          return feature
        })
      hospitalSource.addFeatures(markerFeatures)
      fitPool.push(...markerFeatures)
    }

  const hospitalCovSource = hospitalCoverageLayer.getSource()
  hospitalCovSource.clear()
  if (hospitalCoverageFeature.value) {
    const coverageFeature = {
      type: 'FeatureCollection',
      features: [hospitalCoverageFeature.value]
    }
    const features = readFeaturesFromCollection(coverageFeature)
    features.forEach(feature => {
      feature.setStyle(new Style({
        fill: new Fill({ color: 'rgba(239, 68, 68, 0.25)' }),
        stroke: new Stroke({ color: '#ef4444', width: 2 })
      }))
    })
    hospitalCovSource.addFeatures(features)
    fitPool.push(...features)
  }

  const parkCovSource = parkCoverageLayer.getSource()
  parkCovSource.clear()
  if (parkCoverageFeature.value) {
    const coverageFeature = {
      type: 'FeatureCollection',
      features: [parkCoverageFeature.value]
    }
    const features = readFeaturesFromCollection(coverageFeature)
    features.forEach(feature => {
      feature.setStyle(new Style({
        fill: new Fill({ color: 'rgba(34, 197, 94, 0.25)' }),
        stroke: new Stroke({ color: '#22c55e', width: 2 })
      }))
    })
    parkCovSource.addFeatures(features)
    fitPool.push(...features)
  }

  if (fitPool.length) fitFeatures(fitPool)
}

function equalityColor(index) {
  const value = Number(index || 0)
  if (value >= 0.8) return '#1e40af'
  if (value >= 0.5) return '#3b82f6'
  return '#60a5fa'
}

function equalityFillColor(index) {
  const value = Number(index || 0)
  if (value >= 0.8) return 'rgba(30, 64, 175, 0.25)'
  if (value >= 0.5) return 'rgba(59, 130, 246, 0.25)'
  return 'rgba(96, 165, 250, 0.26)'
}

function priorityTagType(level) {
  if (level === '高') return 'danger'
  if (level === '中') return 'warning'
  return 'success'
}

function formatLngLat(lng, lat) {
  if (lng == null || lat == null) return '-'
  const lon = Number(lng)
  const latitude = Number(lat)
  if (!Number.isFinite(lon) || !Number.isFinite(latitude)) return '-'
  return `${lon.toFixed(6)}, ${latitude.toFixed(6)}`
}

async function loadAllData() {
  loading.value = true
  try {
    await Promise.all([
      loadStatistics(),
      loadBlindAreas(),
      loadServiceAreas(),
      loadPriorityData(),
      loadEqualityData(),
      loadCoverageSummary(),
      loadFacilityPoints()
    ])
    renderMapLayers()
  } finally {
    loading.value = false
  }
}

async function loadStatistics() {
  try {
    const res = await coverageApi.getStatistics()
    if (res?.success) {
      statistics.value = res.data
    }
  } catch (error) {
    console.error('load statistics failed:', error)
  }
}

async function loadBlindAreas() {
  try {
    const res = await coverageApi.getBlindAreas()
    const features = Array.isArray(res?.features) ? res.features : []
    blindAreasRaw.value = features
    blindAreasData.value = features.map(feature => ({
      ...feature.properties,
      geometry: feature.geometry
    }))
  } catch (error) {
    console.error('load blind areas failed:', error)
    blindAreasRaw.value = []
    blindAreasData.value = []
  }
}

async function loadServiceAreas() {
  try {
    const res = await coverageApi.getServiceAreas({ merged: true })
    serviceAreasRaw.value = Array.isArray(res?.features) ? res.features : []
  } catch (error) {
    console.error('load service areas failed:', error)
    serviceAreasRaw.value = []
  }
}

async function loadPriorityData() {
  try {
    const res = await coverageApi.getResourcePriority()
    priorityData.value = res?.success ? (res.data || []) : []
  } catch (error) {
    console.error('load priority failed:', error)
    priorityData.value = []
  }
}

async function loadEqualityData() {
  try {
    const res = await coverageApi.getEqualityAnalysis()
    const features = Array.isArray(res?.features) ? res.features : []
    equalityRaw.value = features
    equalityData.value = features.map(feature => ({
      ...feature.properties,
      geometry: feature.geometry
    }))
  } catch (error) {
    console.error('load equality failed:', error)
    equalityRaw.value = []
    equalityData.value = []
  }
}

async function loadCoverageSummary() {
  try {
    const res = await coverageApi.getCoverageSummary()
    coverageSummaryData.value = res?.success ? (res.data || []) : []
  } catch (error) {
    console.error('load coverage summary failed:', error)
    coverageSummaryData.value = []
  }
}

async function fetchSuperMapFacilityData() {
  const result = {
    facilities: []
  }
  const datasetMap = {
    facilities: 'facilities'
  }

  try {
    for (const [key, datasetName] of Object.entries(datasetMap)) {
      try {
        const response = await supermapApi.queryFeatures('data-elderly_care', datasetName)
        const geojson = convertSuperMapToGeoJSON(response)
        result[key] = geojson.features.map(feature => ({
          ...feature.properties,
          geometry: feature.geometry,
          lng: feature.geometry?.coordinates?.[0],
          lat: feature.geometry?.coordinates?.[1]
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

async function loadFacilityPoints() {
  try {
    const [localRes, supermapRes] = await Promise.all([
      coverageApi.getFacilityPoints(),
      fetchSuperMapFacilityData()
    ])
    
    const localData = localRes?.success ? (localRes.data || []) : []
    facilityPointsData.value = [...localData, ...supermapRes.facilities]
  } catch (error) {
    console.error('load facility points failed:', error)
    facilityPointsData.value = []
  }
}

async function runAnalysis() {
  analyzing.value = true
  try {
    ElMessage.info('正在执行空间分析...')

    if (selectedAnalysisType.value === 'coverage') {
      await coverageApi.analyzeCoverage({
        serviceRadius: 3000,
        method: coverageMode.value,
        networkMinutes: networkParams.value.minutes
      })
    } else if (selectedAnalysisType.value === 'blind') {
      await coverageApi.analyzeBlindAreas({
        serviceRadius: 3000,
        minBlindAreaSize: blindParams.value.minBlindAreaSize,
        method: coverageMode.value,
        networkMinutes: networkParams.value.minutes
      })
    } else {
      await coverageApi.analyzeEquality({
        serviceRadius: equalityParams.value.serviceRadius,
        facilityPer1000Target: equalityParams.value.facilityPer1000Target,
        staffPer1000Target: equalityParams.value.staffPer1000Target
      })
    }
    ElMessage.success('空间分析完成')

    if (selectedAnalysisType.value === 'coverage') {
      activeTab.value = 'coverage'
    } else if (selectedAnalysisType.value === 'blind') {
      activeTab.value = 'blind'
    } else {
      activeTab.value = 'equality'
    }
    hasAnalysisResult.value = true
    await loadAllData()
  } catch (error) {
    console.error('run coverage analysis failed:', error)
    const timeout =
      error?.code === 'ECONNABORTED' ||
      error?.name === 'AxiosError' && String(error?.message || '').toLowerCase().includes('timeout')
    if (timeout) {
      ElMessage.warning('分析耗时较长，请稍后点击刷新数据查看结果')
    } else {
      ElMessage.error('分析执行失败')
    }
  } finally {
    analyzing.value = false
  }
}

function setHighlightFromGeometry(geometry) {
  if (!highlightLayer || !geometry) return
  const source = highlightLayer.getSource()
  source.clear()
  const collection = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry, properties: {} }]
  }
  const features = readFeaturesFromCollection(collection)
  features.forEach(feature => {
    feature.setStyle(new Style({
      fill: new Fill({ color: 'rgba(255, 235, 59, 0.28)' }),
      stroke: new Stroke({ color: '#f9a825', width: 3 })
    }))
  })
  source.addFeatures(features)
  fitFeatures(features)
}

function handleBlindAreaClick(row) {
  if (row.geometry) {
    setHighlightFromGeometry(row.geometry)
  } else if (row.center_lng && row.center_lat) {
    handlePriorityRowClick({
      recommended_location_lng: row.center_lng,
      recommended_location_lat: row.center_lat
    })
  }
}

function handlePriorityRowClick(row) {
  if (!highlightLayer || row.recommended_location_lng == null || row.recommended_location_lat == null) return
  const source = highlightLayer.getSource()
  source.clear()
  const marker = new Feature({
    geometry: new Point(olProj.fromLonLat([Number(row.recommended_location_lng), Number(row.recommended_location_lat)]))
  })
  marker.setStyle(getCoverageIconStyle({ iconType: 'highlight' }))
  source.addFeature(marker)
  fitFeatures([marker])
}

function handleEqualityRowClick(row) {
  if (row.geometry) setHighlightFromGeometry(row.geometry)
}

function pickCoverageFeature(response, analysisType) {
  const features = Array.isArray(response?.features) ? response.features : []
  return features.find(item => item?.properties?.analysisType === analysisType) || null
}

async function analyzeCoverage(target) {
  if (target === 'hospital') {
    hospitalCoverageLoading.value = true
  } else {
    parkCoverageLoading.value = true
  }
  try {
    const response = await mapApi.getIsochroneCoverage({
      target,
      hospitalMinutes: 15,
      parkMinutes: 15
    })
    if (target === 'hospital') {
      hospitalCoverageFeature.value = pickCoverageFeature(response, 'hospital_coverage')
      ElMessage.success(hospitalCoverageFeature.value ? '医院15分钟覆盖分析完成' : '未生成医院覆盖面')
    } else {
      parkCoverageFeature.value = pickCoverageFeature(response, 'park_coverage')
      ElMessage.success(parkCoverageFeature.value ? '公园15分钟覆盖分析完成' : '未生成公园覆盖面')
    }
  } catch (error) {
    console.error('analyze coverage failed:', error)
    ElMessage.error('覆盖分析失败')
  } finally {
    hospitalCoverageLoading.value = false
    parkCoverageLoading.value = false
  }
}

watch([showServiceAreas, showBlindAreas, showHospitals, hospitalCoverageFeature, parkCoverageFeature], () => {
  renderMapLayers()
}, { deep: true })

onMounted(async () => {
  await loadAllData()
})

onBeforeUnmount(() => {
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
})
</script>

<style scoped>
.map-wrap {
  width: 100%;
  height: 100%;
}

.map-view {
  width: 100%;
  height: 100%;
}

.side-wrap {
  padding: 12px;
}

.section-card {
  background: #fff;
  border-radius: 8px;
  padding: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #374151;
  margin-bottom: 8px;
}

.method-param-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.method-param-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.method-param-label {
  font-size: 12px;
  color: #4b5563;
}

.blind-param-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.blind-param-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.blind-param-label {
  font-size: 12px;
  color: #4b5563;
}

.equality-param-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.equality-param-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.equality-param-label {
  font-size: 12px;
  color: #4b5563;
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

.map-chip-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.map-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 16px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid rgba(15, 23, 42, 0.15);
  background: rgba(255, 255, 255, 0.85);
  color: #4b5563;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.map-chip:hover {
  background: rgba(255, 255, 255, 1);
  border-color: rgba(59, 130, 246, 0.3);
  color: #374151;
}

.map-chip--active {
  background: rgba(59, 130, 246, 0.1);
  border-color: rgba(59, 130, 246, 0.4);
  color: #2563eb;
}

.map-chip__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  vertical-align: middle;
}

.map-chip__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
</style>






