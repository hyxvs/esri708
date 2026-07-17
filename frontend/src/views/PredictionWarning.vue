<template>
  <div>
    <AnalysisMapShell
      title="预测预警"
      right-panel-width="520px"
      min-map-height="520px"
      export-file-prefix="prediction-warning"
    >
    <template #toolbar>
      <el-select v-model="baseMap" size="small" style="width: 130px;">
        <el-option label="标准底图" value="standard" />
        <el-option label="卫星影像" value="satellite" />
        <el-option label="暗色底图" value="dark" />
      </el-select>

      <el-select v-model="riskFilter" size="small" style="width: 120px;">
        <el-option label="全部风险" value="all" />
        <el-option label="高风险" value="high" />
        <el-option label="中风险" value="medium" />
        <el-option label="低风险" value="low" />
      </el-select>

      <el-checkbox-group v-model="activeMapLayers" size="small">
        <el-checkbox-button value="roads">道路</el-checkbox-button>
        <el-checkbox-button value="hospitals">医院</el-checkbox-button>
        <el-checkbox-button value="parks">公园</el-checkbox-button>
        <el-checkbox-button value="risk">风险点</el-checkbox-button>
        <el-checkbox-button value="hotspot">时空热点</el-checkbox-button>
      </el-checkbox-group>

      <ToolbarActionButton size="small" icon="analysis" :loading="loading" type="primary" @click="refreshOverview">
        刷新预测
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="refresh" :loading="mapLoading" @click="fetchMapLayerData">
        刷新地图
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="status" :loading="modelStatusLoading" @click="refreshModelStatus">
        模型状态
      </ToolbarActionButton>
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
          closable
          @close="hoverInfoCard = null"
        />
      </div>
    </template>

    <template #side>
      <div class="side-wrap">
        <el-tabs v-model="activeTab">
          <el-tab-pane label="工单预警" name="dispatch">
            <el-table
              :data="dispatchWarnings"
              size="small"
              max-height="560"
              @row-click="handleDispatchRowClick"
            >
              <el-table-column prop="dispatchId" label="工单ID" width="90" />
              <el-table-column prop="emergencyName" label="事件" min-width="120" />
              <el-table-column prop="staffName" label="人员" width="90" />
              <el-table-column prop="probabilityPercent" label="超时概率" width="90">
                <template #default="{ row }">{{ row.probabilityPercent }}%</template>
              </el-table-column>
              <el-table-column prop="riskLevel" label="风险等级" width="90">
                <template #default="{ row }">
                  <el-tag :type="dispatchRiskTagType(row.riskLevel)" size="small">{{ row.riskLevel }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="老人风险" name="elderly">
            <el-table
              :data="elderlyRiskRows"
              size="small"
              max-height="560"
              @row-click="handleElderlyRowClick"
            >
              <el-table-column prop="elderlyId" label="老人ID" width="90" />
              <el-table-column prop="name" label="姓名" width="100" />
              <el-table-column prop="score" label="评分" width="80" />
              <el-table-column label="24h概率" width="90">
                <template #default="{ row }">{{ Math.round((row.probability24h || 0) * 100) }}%</template>
              </el-table-column>
              <el-table-column prop="predictedRiskLevel24h" label="预测等级" width="100">
                <template #default="{ row }">
                  <el-tag :type="elderlyRiskTagType(row.predictedRiskLevel24h)" size="small">
                    {{ row.predictedRiskLevel24h }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="时空热点" name="hotspot">
            <el-table
              :data="hotspotRows"
              size="small"
              max-height="560"
              @row-click="handleHotspotRowClick"
            >
              <el-table-column prop="timeLabel" label="预测时段" width="110" />
              <el-table-column prop="areaName" label="位置网格" min-width="130" />
              <el-table-column prop="dominantType" label="主导类型" width="110" />
              <el-table-column prop="predictedCount" label="预测事件" width="90" />
              <el-table-column prop="confidence" label="置信度" width="80">
                <template #default="{ row }">{{ Math.round((row.confidence || 0) * 100) }}%</template>
              </el-table-column>
              <el-table-column prop="riskLevel" label="风险" width="80">
                <template #default="{ row }">
                  <el-tag :type="hotspotRiskTagType(row.riskLevel)" size="small">{{ row.riskLevel }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="模型信息" name="model">
            <el-descriptions :column="1" border size="small">
              <el-descriptions-item label="当前模型">{{ modelLabel }}</el-descriptions-item>
              <el-descriptions-item label="状态">{{ modelStatus && modelStatus.status ? modelStatus.status : '-' }}</el-descriptions-item>
              <el-descriptions-item label="就绪">{{ modelStatus && modelStatus.ready ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="训练时间">{{ modelStatus && modelStatus.trainedAt ? modelStatus.trainedAt : '-' }}</el-descriptions-item>
              <el-descriptions-item label="热点网格大小">{{ hotspotConfig.gridSizeDeg || '-' }}</el-descriptions-item>
              <el-descriptions-item label="热点预测时长">{{ hotspotConfig.forecastHours || '-' }} 小时</el-descriptions-item>
              <el-descriptions-item label="热点回看天数">{{ hotspotConfig.lookbackDays || '-' }} 天</el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <template #left>
      <StatsChartPanel
        title="预测预警图表"
        :items="leftChartItems"
      />
    </template>
  </AnalysisMapShell>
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
import GeoJSON from 'ol/format/GeoJSON'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Style from 'ol/style/Style'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import { Circle as CircleStyle } from 'ol/style'
import AnalysisMapShell from '@/components/AnalysisMapShell.vue'
import MapBaseLayer from '@/components/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ToolbarActionButton.vue'
import { predictionApi } from '@/api/prediction'
import { mapApi } from '@/api/map'
import { supermapApi, convertSuperMapToGeoJSON } from '@/api/supermap'

const geojsonFormat = new GeoJSON()

const baseMap = ref('standard')
const riskFilter = ref('all')
const activeMapLayers = ref(['roads', 'hospitals', 'parks', 'risk', 'hotspot'])
const activeTab = ref('dispatch')

const loading = ref(false)
const mapLoading = ref(false)
const modelStatusLoading = ref(false)

const overview = ref({})
const modelStatus = ref(null)
const mapLayerData = ref({
  roads: null,
  hospitals: null,
  parks: null
})

const mapBaseLayerRef = ref(null)
const olMapRef = ref(null)
const pointDetailVisible = ref(false)
const pointDetailItems = ref([])
const hoverInfoCard = ref(null)
const hoverCardPosition = ref({ x: 18, y: 96 })

let roadsLayer = null
let hospitalsLayer = null
let parksLayer = null
let riskLayer = null
let hotspotLayer = null
let highlightLayer = null
let mapClickHandler = null
let mapHoverHandler = null
let mapLeaveHandler = null

const alarmSummary = computed(() => overview.value?.alarmVolume?.summary || { next24hTotal: 0 })
const dispatchStats = computed(() => overview.value?.dispatchOvertime?.stats || {
  highRiskCount: 0,
  currentlyOverdueCount: 0
})
const elderlyDistribution = computed(() => overview.value?.elderlyRisk24h?.distribution || {
  high: 0,
  medium: 0,
  low: 0
})
const hotspotConfig = computed(() => overview.value?.spatiotemporalHotspots?.config || {})
const hotspotSummary = computed(() => overview.value?.spatiotemporalHotspots?.summary || {
  hotWindowCount: 0,
  predictedTotalEvents: 0
})

const leftChartItems = computed(() => ([
  { label: '未来24h预警', value: alarmSummary.value.next24hTotal },
  { label: '工单高风险', value: dispatchStats.value.highRiskCount },
  { label: '老人高风险', value: elderlyDistribution.value.high },
  { label: '热点时段数', value: hotspotSummary.value.hotWindowCount },
  { label: '热点预测事件', value: hotspotSummary.value.predictedTotalEvents }
]))

const modelLabel = computed(() => {
  const source = overview.value?.modelSource
  if (source === 'lstm-am') return 'LSTM-AM'
  if (source === 'hybrid') return 'Hybrid'
  if (source) return source
  return '-'
})

function normalizeRisk(level) {
  const value = String(level || '').toLowerCase()
  if (value.includes('high') || value.includes('高')) return 'high'
  if (value.includes('medium') || value.includes('中')) return 'medium'
  return 'low'
}

const dispatchWarnings = computed(() => {
  const rows = overview.value?.dispatchOvertime?.activeWarnings || []
  if (riskFilter.value === 'all') return rows
  return rows.filter(item => normalizeRisk(item.riskLevel) === riskFilter.value)
})

const elderlyRiskRows = computed(() => {
  const rows = overview.value?.elderlyRisk24h?.allScores || []
  if (riskFilter.value === 'all') return rows
  return rows.filter(item => normalizeRisk(item.predictedRiskLevel24h) === riskFilter.value)
})

const hotspotRows = computed(() => {
  const rows = overview.value?.spatiotemporalHotspots?.topHotspots || []
  if (riskFilter.value === 'all') return rows
  return rows.filter(item => normalizeRisk(item.riskLevel) === riskFilter.value)
})

function dispatchRiskTagType(level) {
  const normalized = normalizeRisk(level)
  if (normalized === 'high') return 'danger'
  if (normalized === 'medium') return 'warning'
  return 'success'
}

function elderlyRiskTagType(level) {
  const normalized = normalizeRisk(level)
  if (normalized === 'high') return 'danger'
  if (normalized === 'medium') return 'warning'
  return 'success'
}

function hotspotRiskTagType(level) {
  const normalized = normalizeRisk(level)
  if (normalized === 'high') return 'danger'
  if (normalized === 'medium') return 'warning'
  return 'success'
}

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
  return String(value)
}

function buildPointDetailItems(feature, layerLabel) {
  const properties = { ...feature.getProperties() }
  delete properties.geometry

  const items = [
    { label: '图层', value: layerLabel || '-' },
    { label: '名称', value: formatDetailValue(properties.name || properties.emergencyName || properties.staffName || properties.areaName) }
  ]

  const geometry = feature.getGeometry()
  const geometryType = geometry?.getType?.()
  if (geometryType === 'Point') {
    const coord = olProj.toLonLat(geometry.getCoordinates())
    items.push({
      label: '经纬度',
      value: Number(coord[0]).toFixed(6) + ', ' + Number(coord[1]).toFixed(6)
    })
  }

  const skipKeys = new Set(['name', 'emergencyName', 'staffName', 'layerLabel'])
  Object.entries(properties).forEach(([key, value]) => {
    if (skipKeys.has(key)) return
    items.push({ label: key, value: formatDetailValue(value) })
  })

  return items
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
  const badge = items.find(item => item.label === '图层')?.value || ''
  const ignoredLabels = new Set(['图层', '名称'])
  const preferredMetricLabels = new Set(['评分', '风险等级', '24h概率', '超时概率', '预测事件', '置信度', '经纬度'])
  const metrics = items.filter(item => preferredMetricLabels.has(item.label)).slice(0, 4)
  const details = items
    .filter(item => !ignoredLabels.has(item.label) && !metrics.some(metric => metric.label === item.label))
    .slice(0, 6)

  return {
    eyebrow: '预测预警悬停信息',
    title: String(title),
    badge: String(badge),
    metrics: metrics.map(item => ({ label: item.label, value: item.value })),
    details: details.map(item => ({ label: item.label, value: item.value }))
  }
}

function ensureLayers() {
  const map = olMapRef.value
  if (!map) return

  if (!roadsLayer) {
    roadsLayer = new VectorLayer({
      source: new VectorSource(),
      style: new Style({
        stroke: new Stroke({ color: '#1976d2', width: 2.2 })
      }),
      zIndex: 10
    })
    roadsLayer.set('module', 'prediction-warning')
    roadsLayer.set('name', 'roads')
    map.addLayer(roadsLayer)
  }

  if (!hospitalsLayer) {
    hospitalsLayer = new VectorLayer({
      source: new VectorSource(),
      style: new Style({
        image: new CircleStyle({
          radius: 6,
          fill: new Fill({ color: '#d32f2f' }),
          stroke: new Stroke({ color: '#ffffff', width: 1.5 })
        })
      }),
      zIndex: 20
    })
    hospitalsLayer.set('module', 'prediction-warning')
    hospitalsLayer.set('name', 'hospitals')
    map.addLayer(hospitalsLayer)
  }

  if (!parksLayer) {
    parksLayer = new VectorLayer({
      source: new VectorSource(),
      style: feature => {
        const geometry = feature.getGeometry()
        const type = geometry?.getType?.()
        if (type === 'Point' || type === 'MultiPoint') {
          return new Style({
            image: new CircleStyle({
              radius: 5,
              fill: new Fill({ color: '#2e7d32' }),
              stroke: new Stroke({ color: '#ffffff', width: 1.5 })
            })
          })
        }
        return new Style({
          stroke: new Stroke({ color: '#2e7d32', width: 2 }),
          fill: new Fill({ color: 'rgba(46, 125, 50, 0.18)' })
        })
      },
      zIndex: 15
    })
    parksLayer.set('module', 'prediction-warning')
    parksLayer.set('name', 'parks')
    map.addLayer(parksLayer)
  }

  if (!riskLayer) {
    riskLayer = new VectorLayer({
      source: new VectorSource(),
      style: feature => {
        const layerLabel = feature.get('layerLabel')
        let color = '#388e3c'
        let radius = 5
        if (layerLabel === 'dispatch-warning') {
          const level = normalizeRisk(feature.get('riskLevel'))
          color = level === 'high' ? '#d32f2f' : level === 'medium' ? '#f57c00' : '#388e3c'
          radius = 6
        } else if (layerLabel === 'elderly-risk') {
          const level = normalizeRisk(feature.get('predictedRiskLevel24h'))
          color = level === 'high' ? '#d32f2f' : level === 'medium' ? '#f57c00' : '#388e3c'
          radius = 6
        }
        return new Style({
          image: new CircleStyle({
            radius,
            fill: new Fill({ color }),
            stroke: new Stroke({ color: '#ffffff', width: 1.5 })
          })
        })
      },
      zIndex: 30
    })
    riskLayer.set('module', 'prediction-warning')
    riskLayer.set('name', 'risk')
    map.addLayer(riskLayer)
  }

  if (!hotspotLayer) {
    hotspotLayer = new VectorLayer({
      source: new VectorSource(),
      style: feature => {
        const riskLevel = normalizeRisk(feature.get('riskLevel'))
        const predictedCount = Number(feature.get('predictedCount') || 0)
        const radius = Math.max(6, Math.min(14, 6 + predictedCount * 1.6))
        const color = riskLevel === 'high'
          ? 'rgba(211, 47, 47, 0.82)'
          : riskLevel === 'medium'
            ? 'rgba(245, 124, 0, 0.8)'
            : 'rgba(251, 192, 45, 0.78)'

        return new Style({
          image: new CircleStyle({
            radius,
            fill: new Fill({ color }),
            stroke: new Stroke({ color: '#ffffff', width: 1.6 })
          })
        })
      },
      zIndex: 35
    })
    hotspotLayer.set('module', 'prediction-warning')
    hotspotLayer.set('name', 'hotspot')
    map.addLayer(hotspotLayer)
  }

  if (!highlightLayer) {
    highlightLayer = new VectorLayer({
      source: new VectorSource(),
      zIndex: 50
    })
    highlightLayer.set('module', 'prediction-warning')
    highlightLayer.set('name', 'highlight')
    map.addLayer(highlightLayer)
  }
}

function setLayerVisibility() {
  if (roadsLayer) roadsLayer.setVisible(activeMapLayers.value.includes('roads'))
  if (hospitalsLayer) hospitalsLayer.setVisible(activeMapLayers.value.includes('hospitals'))
  if (parksLayer) parksLayer.setVisible(activeMapLayers.value.includes('parks'))
  if (riskLayer) riskLayer.setVisible(activeMapLayers.value.includes('risk'))
  if (hotspotLayer) hotspotLayer.setVisible(activeMapLayers.value.includes('hotspot'))
}

function updateBaseLayerSource(layer, data, layerLabel) {
  if (!layer) return
  const source = layer.getSource()
  source.clear()
  if (!data) return

  const features = geojsonFormat.readFeatures(data, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857'
  })
  features.forEach(feature => {
    feature.set('layerLabel', layerLabel)
  })
  source.addFeatures(features)
}

function updateRiskLayer() {
  if (!riskLayer) return
  const source = riskLayer.getSource()
  source.clear()

  const features = []
  dispatchWarnings.value.forEach(item => {
    const lng = item.emergencyLng || item.emergency_lng
    const lat = item.emergencyLat || item.emergency_lat
    if (lng == null || lat == null) return

    const feature = new Feature({
      geometry: new Point(olProj.fromLonLat([Number(lng), Number(lat)]))
    })
    feature.setProperties({
      ...item,
      layerLabel: 'dispatch-warning'
    })
    features.push(feature)
  })

  elderlyRiskRows.value.forEach(item => {
    if (item.lng == null || item.lat == null) return
    const feature = new Feature({
      geometry: new Point(olProj.fromLonLat([Number(item.lng), Number(item.lat)]))
    })
    feature.setProperties({
      ...item,
      layerLabel: 'elderly-risk'
    })
    features.push(feature)
  })

  source.addFeatures(features)
}

function updateHotspotLayer() {
  if (!hotspotLayer) return
  const source = hotspotLayer.getSource()
  source.clear()

  const features = []
  hotspotRows.value.forEach(item => {
    if (item.lng == null || item.lat == null) return
    const feature = new Feature({
      geometry: new Point(olProj.fromLonLat([Number(item.lng), Number(item.lat)]))
    })
    feature.setProperties({
      ...item,
      layerLabel: 'spatiotemporal-hotspot'
    })
    features.push(feature)
  })

  source.addFeatures(features)
}

function onMapReady(map) {
  if (olMapRef.value && mapClickHandler) {
    olMapRef.value.un('singleclick', mapClickHandler)
  }
  if (olMapRef.value && mapHoverHandler) {
    olMapRef.value.un('pointermove', mapHoverHandler)
  }

  olMapRef.value = map
  ensureLayers()
  renderAllLayers()
  const viewport = map.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
  }

  mapHoverHandler = evt => {
    if (evt.dragging) return
    let hasFeature = false

    map.forEachFeatureAtPixel(evt.pixel, () => {
      hasFeature = true
      return true
    })

    if (viewport) viewport.style.cursor = hasFeature ? 'pointer' : ''
  }

  mapClickHandler = evt => {
    let hitFeature = null
    let hitLayer = null
    map.forEachFeatureAtPixel(evt.pixel, (feature, layer) => {
      hitFeature = feature
      hitLayer = layer
      return true
    })

    if (!hitFeature) {
      mapBaseLayerRef.value?.clearHighlight?.()
      hoverInfoCard.value = null
      return evt
    }

    const layerName = hitLayer?.get?.('name') || ''
    const highlightColor = layerName === 'hotspot'
      ? '#ef4444'
      : layerName === 'roads'
        ? '#2563eb'
        : layerName === 'parks'
          ? '#16a34a'
          : '#7c3aed'
    mapBaseLayerRef.value?.highlightFeature?.(hitFeature, {
      color: highlightColor,
      fillColor: layerName === 'hotspot' ? 'rgba(239, 68, 68, 0.14)' : 'rgba(79, 145, 255, 0.14)'
    })

    const layerLabel = hitFeature.get('layerLabel') || hitLayer?.get?.('name') || '图层'
    pointDetailItems.value = buildPointDetailItems(hitFeature, layerLabel)
    pointDetailVisible.value = pointDetailItems.value.length > 0
    hoverInfoCard.value = null
    return evt
  }

  map.on('pointermove', mapHoverHandler)
  map.on('singleclick', mapClickHandler)
  mapLeaveHandler = () => {
    if (viewport) viewport.style.cursor = ''
  }
  if (viewport) {
    viewport.addEventListener('pointerleave', mapLeaveHandler)
  }
}

function renderAllLayers() {
  ensureLayers()
  updateBaseLayerSource(roadsLayer, mapLayerData.value.roads, '道路')
  updateBaseLayerSource(hospitalsLayer, mapLayerData.value.hospitals, '医院')
  updateBaseLayerSource(parksLayer, mapLayerData.value.parks, '公园')
  updateRiskLayer()
  updateHotspotLayer()
  setLayerVisibility()
}

async function fetchSuperMapPredictionData() {
  const result = {
    roads: [],
    hospitals: [],
    parks: []
  }
  const datasetMap = {
    roads: 'roads',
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
        mapApi.getRoads(),
        mapApi.getHospitals(),
        mapApi.getParks()
      ]),
      fetchSuperMapPredictionData()
    ])

    const [roadsRes, hospitalsRes, parksRes] = localResponse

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
      roads: roadsRes?.data || roadsRes,
      hospitals: [...normalizeRows(hospitalsData), ...normalizeRows(supermapResponse.hospitals)],
      parks: [...normalizeRows(parksData), ...normalizeRows(supermapResponse.parks)]
    }
    renderAllLayers()
  } catch (error) {
    console.error('fetch map layers failed:', error)
    ElMessage.error('加载地图图层失败')
  } finally {
    mapLoading.value = false
  }
}

async function refreshOverview(showMessage = true) {
  loading.value = true
  try {
    const response = await predictionApi.getOverview()
    overview.value = response?.data || response || {}
    if (showMessage) {
      ElMessage.success('预测数据已刷新')
    }
    updateRiskLayer()
    updateHotspotLayer()
    setLayerVisibility()
  } catch (error) {
    console.error('refresh overview failed:', error)
    ElMessage.error('加载预测数据失败')
  } finally {
    loading.value = false
  }
}

async function refreshModelStatus() {
  modelStatusLoading.value = true
  try {
    const response = await predictionApi.getLstmAmStatus()
    modelStatus.value = response?.data || response || null
    ElMessage.success('模型状态已刷新')
  } catch (error) {
    console.error('refresh model status failed:', error)
    ElMessage.error('获取模型状态失败')
  } finally {
    modelStatusLoading.value = false
  }
}

function setHighlight(lng, lat) {
  const map = olMapRef.value
  if (!map || !highlightLayer || lng == null || lat == null) return

  const coordinate = olProj.fromLonLat([Number(lng), Number(lat)])
  map.getView().animate({ center: coordinate, zoom: 15, duration: 320 })

  const source = highlightLayer.getSource()
  source.clear()

  const marker = new Feature({
    geometry: new Point(coordinate)
  })
  marker.setStyle(new Style({
    image: new CircleStyle({
      radius: 9,
      fill: new Fill({ color: '#fb8c00' }),
      stroke: new Stroke({ color: '#ffffff', width: 2 })
    })
  }))
  source.addFeature(marker)
  mapBaseLayerRef.value?.highlightLonLat?.(lng, lat, {
    color: '#7c3aed',
    fillColor: 'rgba(124, 58, 237, 0.16)'
  })
}

function handleDispatchRowClick(row) {
  setHighlight(row.emergencyLng || row.emergency_lng, row.emergencyLat || row.emergency_lat)
}

function handleElderlyRowClick(row) {
  setHighlight(row.lng, row.lat)
}

function handleHotspotRowClick(row) {
  setHighlight(row.lng, row.lat)
}

watch([activeMapLayers, riskFilter], () => {
  updateRiskLayer()
  updateHotspotLayer()
  setLayerVisibility()
}, { deep: true })

watch(baseMap, () => {
  setLayerVisibility()
})

onMounted(async () => {
  await Promise.all([
    refreshOverview(false),
    fetchMapLayerData(),
    refreshModelStatus()
  ])
})

onUnmounted(() => {
  const map = olMapRef.value
  if (!map) return

  if (mapClickHandler) {
    map.un('singleclick', mapClickHandler)
  }
  if (mapHoverHandler) {
    map.un('pointermove', mapHoverHandler)
  }
  const viewport = map.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
  }

  const removableLayers = map.getLayers().getArray()
    .filter(layer => layer.get('module') === 'prediction-warning')
  removableLayers.forEach(layer => {
    map.removeLayer(layer)
  })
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
</style>

