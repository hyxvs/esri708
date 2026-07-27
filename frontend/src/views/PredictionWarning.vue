<template>
  <div class="dashboard-page">
    <PageHeader />
    <main class="dashboard-main">
      <AnalysisMapShell
        title="预测预警"
        :show-header="false"
        :show-module-nav="false"
        :default-tools-open="false"
        :default-side-collapsed="true"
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

      <div class="map-chip-row">
        <button
          v-for="chip in mapLayerChips"
          :key="chip.key"
          type="button"
          class="map-chip"
          :class="{ 'map-chip--active': activeMapLayers.includes(chip.key) }"
          @click="toggleLayer(chip.key)"
        >
          <span v-if="chip.iconPath" class="map-chip__icon" v-html="buildLegendIcon(chip.color, chip.iconPath)"></span>
          <span v-else class="map-chip__dot" :style="{ background: chip.color }"></span>
          <span>{{ chip.label }}</span>
        </button>
      </div>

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
          :closable="isCardPinned"
          @close="closeHoverCard"
          @position-update="handleCardPositionUpdate"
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
        chart-type="line"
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
import GeoJSON from 'ol/format/GeoJSON'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Polygon from 'ol/geom/Polygon'
import MultiPolygon from 'ol/geom/MultiPolygon'
import Style from 'ol/style/Style'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import { Circle as CircleStyle, Icon } from 'ol/style'
import { getCenter } from 'ol/extent'
import AnalysisMapShell from '@/components/layout/AnalysisMapShell.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import MapBaseLayer from '@/components/map/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/map/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/ui/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ui/ToolbarActionButton.vue'
import { predictionApi, mapApi, supermapApi, convertSuperMapToGeoJSON, spatialApi } from '@/api'

const geojsonFormat = new GeoJSON()

const baseMap = ref('standard')
const riskFilter = ref('all')
const activeMapLayers = ref(['roads', 'hospitals', 'parks', 'risk', 'hotspot', 'boundary'])

const mapLayerChips = computed(() => [
  { key: 'roads', label: '道路', color: '#9ca3af', iconPath: '' },
  { key: 'hospitals', label: '医院', color: '#ff7f7f', iconPath: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>' },
  { key: 'parks', label: '公园', color: '#4be0b5', iconPath: '<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="16" r="4"/>' },
  { key: 'risk', label: '风险点', color: '#ffb85c', iconPath: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>' },
  { key: 'hotspot', label: '时空热点', color: '#ff5252', iconPath: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>' },
  { key: 'boundary', label: '行政边界', color: '#8b5cf6', iconPath: '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>' }
])

function buildLegendIcon(color, iconPath) {
  const filledPath = iconPath.replace(/<path/g, `<path fill="${color}" stroke="${color}"`).replace(/<circle/g, `<circle fill="${color}"`).replace(/<polyline/g, `<polyline stroke="${color}"`).replace(/<line/g, `<line stroke="${color}"`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20"><g transform="translate(4,4) scale(0.67)">${filledPath}</g></svg>`
}

function toggleLayer(key) {
  const index = activeMapLayers.value.indexOf(key)
  if (index > -1) {
    activeMapLayers.value.splice(index, 1)
  } else {
    activeMapLayers.value.push(key)
  }
}

const activeTab = ref('dispatch')

const loading = ref(false)
const mapLoading = ref(false)
const modelStatusLoading = ref(false)

const overview = ref({})
const modelStatus = ref(null)
const mapLayerData = ref({
  roads: null,
  hospitals: null,
  parks: null,
  boundaries: []
})

const mapBaseLayerRef = ref(null)
const olMapRef = ref(null)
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

const predictionIconCache = new Map()

function buildPredictionIconSvg(layerType, feature) {
  const props = feature.getProperties ? feature.getProperties() : {}
  
  const iconDefs = {
    hospital: {
      baseColor: '#d32f2f',
      icons: {
        default: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>',
        clinic: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        pharmacy: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/>'
      }
    },
    park: {
      baseColor: '#2e7d32',
      icons: {
        default: '<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="16" r="4"/>'
      }
    },
    risk: {
      baseColor: '#388e3c',
      icons: {
        default: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l6.59-6.59L19 8l-8 8z"/>',
        high: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        medium: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>',
        low: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l5.59-5.59L17 8l-7 7z"/>'
      }
    },
    hotspot: {
      baseColor: '#d32f2f',
      icons: {
        default: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        high: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/><path d="M12 6v6l4 2"/>',
        medium: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/><path d="M12 6v6l4 2"/>',
        low: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/><path d="M12 6v6l4 2"/>'
      }
    },
    highlight: {
      baseColor: '#fb8c00',
      icons: {
        default: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>'
      }
    }
  }

  const def = iconDefs[layerType] || iconDefs.risk
  let iconType = 'default'
  let color = def.baseColor

  if (layerType === 'hospital') {
    const hospitalType = String(props.type || props.hospital_type || '').toLowerCase()
    if (hospitalType.includes('诊所') || hospitalType.includes('clinic')) {
      iconType = 'clinic'
    } else if (hospitalType.includes('药房') || hospitalType.includes('pharmacy')) {
      iconType = 'pharmacy'
    }
  } else if (layerType === 'risk') {
    const riskLevel = normalizeRisk(props.riskLevel || props.predictedRiskLevel24h || '')
    iconType = riskLevel || 'default'
    if (riskLevel === 'high') color = '#d32f2f'
    else if (riskLevel === 'medium') color = '#f57c00'
    else color = '#388e3c'
  } else if (layerType === 'hotspot') {
    const riskLevel = normalizeRisk(props.riskLevel || '')
    iconType = riskLevel || 'default'
    if (riskLevel === 'high') color = 'rgba(211, 47, 47, 0.82)'
    else if (riskLevel === 'medium') color = 'rgba(245, 124, 0, 0.8)'
    else color = 'rgba(251, 192, 45, 0.78)'
  }

  const iconContent = def.icons[iconType] || def.icons.default
  const filledIcon = iconContent.replace(/<path/g, `<path fill="${color}" stroke="${color}"`).replace(/<circle/g, `<circle fill="${color}"`).replace(/<polyline/g, `<polyline stroke="${color}"`).replace(/<line/g, `<line stroke="${color}"`)
  const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28"><g transform="translate(4,4) scale(0.67)">${filledIcon}</g></svg>`
  return {
    src: 'data:image/svg+xml,' + encodeURIComponent(svg),
    color,
    iconType
  }
}

function getPredictionIconStyle(layerType, feature) {
  const { src, color, iconType } = buildPredictionIconSvg(layerType, feature)
  const cacheKey = `${layerType}:${iconType}:${color}`
  
  if (!predictionIconCache.has(cacheKey)) {
    predictionIconCache.set(cacheKey, new Style({
      image: new Icon({
        src,
        width: 28,
        height: 28,
        anchor: [0.5, 0.5]
      })
    }))
  }
  
  return predictionIconCache.get(cacheKey)
}

let roadsLayer = null
let hospitalsLayer = null
let parksLayer = null
let riskLayer = null
let hotspotLayer = null
let boundaryLayer = null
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
      style: feature => getPredictionIconStyle('hospital', feature),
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
          return getPredictionIconStyle('park', feature)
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
      style: feature => getPredictionIconStyle('risk', feature),
      zIndex: 30
    })
    riskLayer.set('module', 'prediction-warning')
    riskLayer.set('name', 'risk')
    map.addLayer(riskLayer)
  }

  if (!hotspotLayer) {
    hotspotLayer = new VectorLayer({
      source: new VectorSource(),
      style: feature => getPredictionIconStyle('hotspot', feature),
      zIndex: 35
    })
    hotspotLayer.set('module', 'prediction-warning')
    hotspotLayer.set('name', 'hotspot')
    map.addLayer(hotspotLayer)
  }

  if (!boundaryLayer) {
    boundaryLayer = new VectorLayer({
      source: new VectorSource(),
      style: new Style({
        fill: new Fill({
          color: 'rgba(139, 92, 246, 0.15)'
        }),
        stroke: new Stroke({
          color: '#8b5cf6',
          width: 2
        })
      }),
      zIndex: 8
    })
    boundaryLayer.set('module', 'prediction-warning')
    boundaryLayer.set('name', 'boundary')
    map.addLayer(boundaryLayer)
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
  if (boundaryLayer) boundaryLayer.setVisible(activeMapLayers.value.includes('boundary'))
}

function updateBaseLayerSource(layer, data, layerLabel) {
  if (!layer) return
  const source = layer.getSource()
  source.clear()
  if (!data) return

  try {
    if (!data?.type || !data?.features || !Array.isArray(data.features)) {
      console.warn(`[PredictionWarning] ${layerLabel} data is not valid GeoJSON FeatureCollection`)
      return
    }
    const features = geojsonFormat.readFeatures(data, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    })
    features.forEach(feature => {
      feature.set('layerLabel', layerLabel)
    })
    source.addFeatures(features)
  } catch (error) {
    console.warn(`[PredictionWarning] ${layerLabel} readFeatures failed:`, error)
  }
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

function renderBoundaryLayer() {
  if (!boundaryLayer) return
  const source = boundaryLayer.getSource()
  source.clear()

  const isBoundaryActive = activeMapLayers.value.includes('boundary')
  boundaryLayer.setVisible(isBoundaryActive)

  if (!isBoundaryActive) return

  const boundaries = mapLayerData.value.boundaries || []
  boundaries.forEach(item => {
    const geometry = item.geometry
    if (!geometry || !geometry.type || !geometry.coordinates) return

    let feature
    if (geometry.type === 'Polygon') {
      const coordinates = geometry.coordinates.map(ring =>
        ring.map(coord => olProj.fromLonLat([Number(coord[0]), Number(coord[1])]))
      )
      feature = new Feature({
        geometry: new Polygon(coordinates)
      })
    } else if (geometry.type === 'MultiPolygon') {
      const coordinates = geometry.coordinates.map(polygon =>
        polygon.map(ring =>
          ring.map(coord => olProj.fromLonLat([Number(coord[0]), Number(coord[1])]))
        )
      )
      feature = new Feature({
        geometry: new MultiPolygon(coordinates)
      })
    }

    if (feature) {
      feature.setProperties({
        id: item.id,
        name: item.name,
        layerLabel: '行政边界'
      })
      source.addFeature(feature)
    }
  })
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
    let hitFeature = null
    let hitLayer = null

    map.forEachFeatureAtPixel(evt.pixel, (feature, layer) => {
      hasFeature = true
      hitFeature = feature
      hitLayer = layer
      return true
    })

    if (viewport) viewport.style.cursor = hasFeature ? 'pointer' : ''

    if (!hasFeature) {
      if (!isCardPinned.value) {
        hoverInfoCard.value = null
      }
      return
    }

    if (!isCardPinned.value) {
      const layerLabel = hitFeature.get('layerLabel') || hitLayer?.get?.('name') || '图层'
      const detailItems = buildPointDetailItems(hitFeature, layerLabel)
      hoverInfoCard.value = {
        eyebrow: layerLabel + '图层',
        title: hitFeature.get('name') || hitFeature.get('NAME') || hitFeature.get('label') || layerLabel,
        badge: hitLayer?.get?.('name') || '',
        position: evt.pixel,
        details: detailItems.slice(0, 6).map(item => ({
          label: item.label,
          value: item.value
        }))
      }
    }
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
      closeHoverCard()
      return evt
    }

    const geometry = hitFeature.getGeometry()
    if (geometry) {
      const center = geometry.getExtent ? getCenter(geometry.getExtent()) : geometry.getCoordinates()
      const currentZoom = map.getView().getZoom()
      const targetZoom = geometry.getType() === 'Point' ? Math.max(currentZoom + 1, 15) : Math.max(currentZoom, 14)
      
      map.getView().animate({
        center: center,
        zoom: targetZoom,
        duration: 600,
        easing: t => {
          return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        }
      })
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
    const detailItems = buildPointDetailItems(hitFeature, layerLabel)
    
    setHoverCardPosition(evt.pixel)
    
    isCardPinned.value = true
    hoverInfoCard.value = {
      eyebrow: layerLabel + '图层',
      title: hitFeature.get('name') || hitFeature.get('NAME') || hitFeature.get('label') || layerLabel,
      badge: hitLayer?.get?.('name') || '',
      position: hoverCardPosition.value,
      details: detailItems.slice(0, 6).map(item => ({
        label: item.label,
        value: item.value
      }))
    }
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
  renderBoundaryLayer()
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
    const [localResponse, supermapResponse, spatialResponse] = await Promise.all([
      Promise.all([
        mapApi.getRoads(),
        mapApi.getHospitals(),
        mapApi.getParks()
      ]),
      fetchSuperMapPredictionData(),
      spatialApi.getSpatialData().catch(() => null)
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
    const boundariesData = spatialResponse?.data?.boundaries || spatialResponse?.boundaries || []

    mapLayerData.value = {
      roads: roadsRes?.data || roadsRes,
      hospitals: [...normalizeRows(hospitalsData), ...normalizeRows(supermapResponse.hospitals)],
      parks: [...normalizeRows(parksData), ...normalizeRows(supermapResponse.parks)],
      boundaries: boundariesData
    }
    renderAllLayers()
  } catch (error) {
    if (error?.code === 'ERR_CANCELED' || error?.message === 'canceled') return
    console.error('[PredictionWarning] fetch map layers failed:', error)
    console.error('[PredictionWarning] error code:', error?.code)
    console.error('[PredictionWarning] error message:', error?.message)
    console.error('[PredictionWarning] error response:', error?.response)
    console.error('[PredictionWarning] error config:', error?.config)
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
  marker.setStyle(getPredictionIconStyle('highlight', marker))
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
  renderBoundaryLayer()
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

