<template>
  <div class="map-layers-page">
    <header class="page-header">
      <h2>图层地图</h2>
      <button class="reset-btn" @click="resetView">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
          <path d="M3 12a9 9 0 1 0 9-9"/>
          <path d="M3 4v5h5"/>
        </svg>
      </button>
    </header>

  <el-dropdown trigger="click" placement="bottom-start">
    <el-button>图层选择</el-button>
    <template #dropdown>
      <div class="layer-switcher" style="padding:16px;width:320px;background:#fff;border-radius:8px;">
        <div class="layer-switcher-header">
          <span>图层选择</span>
          <span class="layer-count">{{ activeLayerCount }}/{{ layerConfigs.length }} 已开启</span>
        </div>
        <div class="layer-chips">
          <button
            v-for="item in layerConfigs"
            :key="item.key"
            class="layer-chip"
            :class="{ 'layer-chip--active': item.visible }"
            :style="item.visible ? { '--chip-color': item.color } : {}"
            @click="toggleLayer(item)"
          >
            <span class="layer-chip__dot" :style="{ background: item.color }"></span>
            <span>{{ item.label }}</span>
          </button>
        </div>
      </div>
    </template>
  </el-dropdown>

    <div class="map-section">
      <div ref="mapContainer" class="map-container"></div>

      <div v-if="loading" class="map-loading">
        <div class="loading-spinner"></div>
      </div>

      <div class="map-controls">
        <button class="map-control-btn" @click="zoomIn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
        </button>
        <button class="map-control-btn" @click="zoomOut">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
        </button>
        <button class="map-control-btn" @click="locate">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <circle cx="12" cy="12" r="3"/>
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
          </svg>
        </button>
      </div>

      <div v-if="focusMarker" class="map-focus-info">
        <div class="focus-info-content">
          <span class="focus-name">{{ focusMarker.name }}</span>
          <button class="focus-close" @click="clearFocus">×</button>
        </div>
      </div>
    </div>

    <div class="legend-section">
      <div class="legend-header">图例</div>
      <div class="legend-grid">
        <div
          v-for="item in layerConfigs"
          :key="item.key"
          class="legend-item"
          :class="{ 'legend-item--inactive': !item.visible }"
        >
          <span class="legend-icon" :style="{ '--icon-color': item.color }">
            <svg v-if="item.key === 'elderly'" viewBox="0 0 24 24" width="16" height="16"><path d="M12 2C8 2 5 5 5 9c0 3 2 5 5 7.5V20h4v-3.5c3-2.5 5-4.5 5-7.5 0-4-3-7-7-7zm-2 13c-1.5-1-2.5-2.5-2.5-4.5 0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5c0 2-1 3.5-2.5 4.5H10z" fill="currentColor"/></svg>
            <svg v-else-if="item.key === 'facility'" viewBox="0 0 24 24" width="16" height="16"><path d="M3 21V5h2v16H3zm4-16v16h2V5H7zm4-2h2v18h-2V3zm4 2v16h2V5h-2zm4-2h2v18h-2V3z" fill="currentColor"/></svg>
            <svg v-else-if="item.key === 'community'" viewBox="0 0 24 24" width="16" height="16"><circle cx="8" cy="8" r="4" fill="currentColor"/><circle cx="16" cy="8" r="4" fill="currentColor"/><circle cx="12" cy="16" r="4" fill="currentColor"/></svg>
            <svg v-else-if="item.key === 'hospital'" viewBox="0 0 24 24" width="16" height="16"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z" fill="currentColor"/></svg>
            <svg v-else-if="item.key === 'alarms'" viewBox="0 0 24 24" width="16" height="16"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" fill="currentColor"/></svg>
            <svg v-else-if="item.key === 'serviceAreas'" viewBox="0 0 24 24" width="16" height="16"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 5h2v6h-2zm0 8h2v2h-2z" fill="currentColor"/></svg>
            <svg v-else-if="item.key === 'roads'" viewBox="0 0 24 24" width="16" height="16"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z" fill="currentColor"/></svg>
            <svg v-else viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>
          </span>
          <span class="legend-label">{{ item.label }}</span>
        </div>
      </div>
    </div>

    <div class="bottom-space"></div>

    <el-dialog
      v-model="showDetailDialog"
      title="图层详情"
      width="90%"
      :close-on-click-modal="true"
      @close="closeDetailDialog"
    >
      <div v-if="selectedFeature" class="detail-content">
        <div class="detail-header">
          <span class="detail-name">{{ selectedFeature.name || '未命名' }}</span>
          <span class="detail-layer" :style="{ background: getLayerColor(selectedFeature.layerKey) }">
            {{ getLayerLabel(selectedFeature.layerKey) }}
          </span>
        </div>
        <div class="detail-body">
          <div v-if="selectedFeature.alarm_level" class="detail-row">
            <span class="detail-label">风险等级</span>
            <span class="detail-value" :class="getRiskClass(selectedFeature.alarm_level)">
              {{ selectedFeature.alarm_level }}
            </span>
          </div>
          <div v-if="selectedFeature.type" class="detail-row">
            <span class="detail-label">类型</span>
            <span class="detail-value">{{ selectedFeature.type }}</span>
          </div>
          <div v-if="selectedFeature.level" class="detail-row">
            <span class="detail-label">等级</span>
            <span class="detail-value" :class="getRiskClass(selectedFeature.level)">
              {{ selectedFeature.level }}
            </span>
          </div>
          <div v-if="selectedFeature.status" class="detail-row">
            <span class="detail-label">状态</span>
            <span class="detail-value">{{ selectedFeature.status }}</span>
          </div>
          <div v-if="selectedFeature.phone" class="detail-row">
            <span class="detail-label">电话</span>
            <span class="detail-value">{{ selectedFeature.phone }}</span>
          </div>
          <div v-if="selectedFeature.address" class="detail-row">
            <span class="detail-label">地址</span>
            <span class="detail-value">{{ selectedFeature.address }}</span>
          </div>
          <div v-if="selectedFeature.elderly_count" class="detail-row">
            <span class="detail-label">覆盖老人数</span>
            <span class="detail-value">{{ selectedFeature.elderly_count }}</span>
          </div>
          <div v-if="selectedFeature.coverage_rate" class="detail-row">
            <span class="detail-label">覆盖率</span>
            <span class="detail-value">{{ selectedFeature.coverage_rate }}%</span>
          </div>
          <div v-if="selectedFeature.clusterCount" class="detail-row">
            <span class="detail-label">聚合数量</span>
            <span class="detail-value">{{ selectedFeature.clusterCount }}个</span>
          </div>
          <div v-if="selectedFeature.trigger_time" class="detail-row">
            <span class="detail-label">触发时间</span>
            <span class="detail-value">{{ formatDateTime(selectedFeature.trigger_time) }}</span>
          </div>
          <div v-if="selectedFeature.elderly_name" class="detail-row">
            <span class="detail-label">老人姓名</span>
            <span class="detail-value">{{ selectedFeature.elderly_name }}</span>
          </div>
          <div v-if="selectedFeature.elderly_id" class="detail-row">
            <span class="detail-label">老人ID</span>
            <span class="detail-value">{{ selectedFeature.elderly_id }}</span>
          </div>
          <div v-if="selectedFeature.lng && selectedFeature.lat" class="detail-row">
            <span class="detail-label">坐标</span>
            <span class="detail-value">{{ selectedFeature.lng.toFixed(6) }}, {{ selectedFeature.lat.toFixed(6) }}</span>
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { Map, View } from 'ol'
import { Circle as CircleGeometry } from 'ol/geom'
import Feature from 'ol/Feature'
import TileLayer from 'ol/layer/Tile'
import XYZ from 'ol/source/XYZ'
import { fromLonLat } from 'ol/proj'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import GeoJSON from 'ol/format/GeoJSON'
import Style from 'ol/style/Style'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import Icon from 'ol/style/Icon'
import { dashboardApi } from '@/api'

const route = useRoute()
const mapContainer = ref(null)
const loading = ref(false)
const focusMarker = ref(null)
const showDetailDialog = ref(false)
const selectedFeature = ref(null)

let map = null
const layerMap = {}

const TIANDITU_TOKEN = 'e06b023c920daea48cc735139360d97c'
const center = [114.935, 25.85]

const baseMapConfigs = {
  standard: {
    baseUrl: `https://t{0-7}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`,
    labelUrl: `https://t{0-7}.tianditu.gov.cn/cva_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cva&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`
  },
  satellite: {
    baseUrl: `https://t{0-7}.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`,
    labelUrl: `https://t{0-7}.tianditu.gov.cn/cia_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cia&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`
  }
}

function createTileSource(url) {
  return new XYZ({ url, crossOrigin: 'anonymous' })
}

const layerConfigs = ref([
  { key: 'elderly', label: '老人', color: '#1976d2', visible: true },
  { key: 'facility', label: '养老设施', color: '#2db88f', visible: true },
  { key: 'community', label: '社区', color: '#ffb54a', visible: false },
  { key: 'hospital', label: '医院', color: '#ef5b68', visible: true },
  { key: 'alarms', label: '告警', color: '#ef5b68', visible: true },
  { key: 'serviceAreas', label: '服务范围', color: '#4caf50', visible: false },
  { key: 'blindAreas', label: '服务盲区', color: '#a85fff', visible: false },
  { key: 'roads', label: '道路', color: '#78909c', visible: false }
])

const activeLayerCount = computed(() => layerConfigs.value.filter(i => i.visible).length)

function createMap() {
  if (!mapContainer.value) return

  const config = baseMapConfigs.standard
  const baseLayer = new TileLayer({
    source: createTileSource(config.baseUrl),
    zIndex: 0
  })
  const labelLayer = new TileLayer({
    source: createTileSource(config.labelUrl),
    zIndex: 1
  })

  map = new Map({
    target: mapContainer.value,
    layers: [baseLayer, labelLayer],
    view: new View({
      center: fromLonLat(center),
      zoom: 9,
      minZoom: 9,
      maxZoom: 18,
      projection: 'EPSG:3857'
    }),
    controls: []
  })

  layerConfigs.value.forEach(config => {
    const layer = new VectorLayer({
      source: new VectorSource(),
      zIndex: config.key === 'roads' ? 5 : config.key === 'serviceAreas' || config.key === 'blindAreas' ? 15 : 20,
      visible: config.visible
    })
    layer.set('layerKey', config.key)
    layer.setStyle(feature => buildStyle(config.key, feature))
    map.addLayer(layer)
    layerMap[config.key] = layer
  })

  loadAllLayers()

  map.on('click', handleMapClick)

  const queryLng = parseFloat(route.query.lng)
  const queryLat = parseFloat(route.query.lat)
  const queryName = route.query.name
  const queryRadius = parseFloat(route.query.radius)
  if (queryLng && queryLat) {
    setFocusMarker(queryLng, queryLat, queryName, queryRadius)
  }
}

function handleMapClick(event) {
  const pixel = event.pixel
  const feature = map.forEachFeatureAtPixel(pixel, (feature) => {
    return feature
  })

  if (feature) {
    const props = feature.getProperties()
    selectedFeature.value = props
    showDetailDialog.value = true
  } else {
    closeDetailDialog()
  }
}

function closeDetailDialog() {
  showDetailDialog.value = false
  selectedFeature.value = null
}

function getLayerColor(layerKey) {
  const config = layerConfigs.value.find(c => c.key === layerKey)
  return config?.color || '#666'
}

function getLayerLabel(layerKey) {
  const config = layerConfigs.value.find(c => c.key === layerKey)
  return config?.label || layerKey
}

function getRiskClass(level) {
  const lvl = String(level || '').toLowerCase()
  if (lvl.includes('高') || lvl.includes('high') || lvl.includes('red')) return 'risk-high'
  if (lvl.includes('中') || lvl.includes('medium') || lvl.includes('orange')) return 'risk-medium'
  if (lvl.includes('低') || lvl.includes('low') || lvl.includes('yellow')) return 'risk-low'
  return ''
}

function formatDateTime(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN')
}

function buildIconSvg(layerKey, feature) {
  const props = feature?.getProperties ? feature.getProperties() : {}
  
  const iconDefs = {
    elderly: {
      baseColor: '#377df5',
      icons: {
        default: '<circle cx="12" cy="8" r="5"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>',
        high: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        medium: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>',
        low: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l5.59-5.59L17 8l-7 7z"/>'
      }
    },
    facility: {
      baseColor: '#2db88f',
      icons: {
        default: '<path d="M3 21V5h2v16H3zm4-16v16h2V5H7zm4-2h2v18h-2V3zm4 2v16h2V5h-2zm4-2h2v18h-2V3z"/>',
        nursing: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>',
        dayCare: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        rehabilitation: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l6.59-6.59L19 8l-8 8z"/>'
      }
    },
    community: {
      baseColor: '#ffb54a',
      icons: {
        default: '<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="16" r="4"/>',
        center: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17l-4-4 1.41-1.41L11 14.17l6.59-6.59L19 8l-8 8z"/>',
        station: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>'
      }
    },
    hospital: {
      baseColor: '#ef5b68',
      icons: {
        default: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>',
        clinic: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        pharmacy: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/>'
      }
    },
    alarms: {
      baseColor: '#ef5b68',
      icons: {
        default: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        high: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/><path d="M12 6v6l4 2"/>',
        medium: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/><path d="M12 6v6l4 2"/>',
        low: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/><path d="M12 6v6l4 2"/>'
      }
    }
  }

  const def = iconDefs[layerKey] || iconDefs.elderly
  let iconType = 'default'
  let color = def.baseColor

  if (layerKey === 'elderly') {
    const riskLevel = String(props.risk_level || props.alarm_level || props.riskLevel || '').toLowerCase()
    if (riskLevel.includes('高') || riskLevel.includes('high') || riskLevel.includes('red')) {
      iconType = 'high'
      color = '#b71c1c'
    } else if (riskLevel.includes('中') || riskLevel.includes('medium') || riskLevel.includes('orange') || riskLevel.includes('橙')) {
      iconType = 'medium'
      color = '#ef6c00'
    } else if (riskLevel.includes('低') || riskLevel.includes('low') || riskLevel.includes('yellow') || riskLevel.includes('黄')) {
      iconType = 'low'
      color = '#fbc02d'
    }
  } else if (layerKey === 'facility') {
    const facilityType = String(props.type || props.facility_type || props.facilityType || '').toLowerCase()
    if (facilityType.includes('养老') || facilityType.includes('nursing')) {
      iconType = 'nursing'
    } else if (facilityType.includes('日间') || facilityType.includes('day')) {
      iconType = 'dayCare'
    } else if (facilityType.includes('康复') || facilityType.includes('rehab')) {
      iconType = 'rehabilitation'
    }
  } else if (layerKey === 'community') {
    const communityType = String(props.type || props.community_type || '').toLowerCase()
    if (communityType.includes('中心') || communityType.includes('center')) {
      iconType = 'center'
    } else if (communityType.includes('站') || communityType.includes('station')) {
      iconType = 'station'
    }
  } else if (layerKey === 'hospital') {
    const hospitalType = String(props.type || props.hospital_type || '').toLowerCase()
    if (hospitalType.includes('诊所') || hospitalType.includes('clinic')) {
      iconType = 'clinic'
    } else if (hospitalType.includes('药房') || hospitalType.includes('pharmacy')) {
      iconType = 'pharmacy'
    }
  } else if (layerKey === 'alarms') {
    const level = String(props.level || props.alarm_level || props.riskLevel || '').toLowerCase()
    if (level.includes('高') || level.includes('high') || level.includes('critical') || level.includes('major') || level.includes('red')) {
      iconType = 'high'
      color = '#b71c1c'
    } else if (level.includes('中') || level.includes('medium') || level.includes('orange') || level.includes('橙')) {
      iconType = 'medium'
      color = '#ef6c00'
    } else {
      iconType = 'low'
      color = '#fbc02d'
    }
  }

  const iconContent = def.icons[iconType] || def.icons.default
  const filledIcon = iconContent.replace(/<path/g, `<path fill="${color}" stroke="${color}"`).replace(/<circle/g, `<circle fill="${color}"`).replace(/<polyline/g, `<polyline stroke="${color}"`).replace(/<line/g, `<line stroke="${color}"`)
  const svg = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28"><g transform="translate(4,4) scale(0.67)">${filledIcon}</g></svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

function buildStyle(layerKey, feature) {
  const config = layerConfigs.value.find(c => c.key === layerKey)

  if (layerKey === 'blindAreas') {
    return new Style({
      fill: new Fill({ color: 'rgba(168, 95, 255, 0.22)' }),
      stroke: new Stroke({ color: '#a85fff', width: 1.5 })
    })
  }

  if (layerKey === 'serviceAreas') {
    return new Style({
      fill: new Fill({ color: 'rgba(76, 175, 80, 0.18)' }),
      stroke: new Stroke({ color: '#4caf50', width: 2 })
    })
  }

  if (layerKey === 'roads') {
    return new Style({
      stroke: new Stroke({ color: '#78909c', width: 2 })
    })
  }

  return new Style({
    image: new Icon({
      src: buildIconSvg(layerKey, feature),
      width: 28,
      height: 28,
      anchor: [0.5, 0.5]
    })
  })
}

async function loadAllLayers() {
  loading.value = true
  try {
    const activeKeys = layerConfigs.value
      .filter(c => c.visible)
      .map(c => c.key)

    if (!activeKeys.length) return

    const response = await dashboardApi.getMapLayers({
      bbox: '114.5,25.6,115.2,26.2',
      zoom: 19,
      windowHours: 24,
      layers: activeKeys.join(',')
    })

    const layers = response?.data?.layers || response?.layers || {}
    const geojsonFormat = new GeoJSON()

    Object.keys(layers).forEach(key => {
      const layer = layerMap[key]
      if (!layer) return
      const source = layer.getSource()
      source.clear()

      const collection = layers[key]
      if (!collection?.features || !Array.isArray(collection.features)) return

      const features = geojsonFormat.readFeatures(collection, {
        dataProjection: 'EPSG:4326',
        featureProjection: 'EPSG:3857'
      })
      features.forEach(f => f.set('layerKey', key))
      source.addFeatures(features)
    })

    if (activeKeys.includes('roads')) {
      await loadRoadsLayer()
    }
  } catch (error) {
    console.error('load map layers failed:', error)
  } finally {
    loading.value = false
  }
}

async function loadRoadsLayer() {
  try {
    const response = await fetch('/api/map/roads')
    const data = await response.json()
    
    const layer = layerMap['roads']
    if (!layer) return
    
    const source = layer.getSource()
    source.clear()
    
    const geojsonFormat = new GeoJSON()
    const features = geojsonFormat.readFeatures(data, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    })
    features.forEach(f => f.set('layerKey', 'roads'))
    source.addFeatures(features)
  } catch (error) {
    console.error('load roads layer failed:', error)
  }
}

function toggleLayer(config) {
  config.visible = !config.visible
  const layer = layerMap[config.key]
  if (layer) {
    layer.setVisible(config.visible)
  }
  if (config.visible) {
    loadAllLayers()
  }
}

function zoomIn() {
  if (!map) return
  const view = map.getView()
  view.animate({ zoom: Math.min(18, (view.getZoom() || 12) + 1), duration: 250 })
}

function zoomOut() {
  if (!map) return
  const view = map.getView()
  view.animate({ zoom: Math.max(11, (view.getZoom() || 11) - 1), duration: 250 })
}

function locate() {
  if (!map) return
  map.getView().animate({ center: fromLonLat(center), zoom: 10.4, duration: 350 })
}

function resetView() {
  locate()
  layerConfigs.value.forEach(c => {
    const layer = layerMap[c.key]
    if (layer) layer.setVisible(c.visible)
  })
}

function setFocusMarker(lng, lat, name, radius) {
  focusMarker.value = { lng, lat, name: name || '指定位置', radius }
  if (!map) return
  const coord = fromLonLat([lng, lat])
  map.getView().animate({ center: coord, zoom: 15, duration: 350 })

  if (radius && radius > 0) {
    const fenceLayer = layerMap['fence']
    if (!fenceLayer) {
      const newLayer = new VectorLayer({
        source: new VectorSource(),
        zIndex: 25,
        visible: true
      })
      newLayer.set('layerKey', 'fence')
      newLayer.setStyle(() => new Style({
        fill: new Fill({ color: 'rgba(239, 91, 104, 0.15)' }),
        stroke: new Stroke({ color: '#ef5b68', width: 2, lineDash: [8, 4] })
      }))
      map.addLayer(newLayer)
      layerMap['fence'] = newLayer
    }

    const fenceSource = layerMap['fence'].getSource()
    fenceSource.clear()

    const circle = new CircleGeometry(coord, radius)
    const feature = new Feature({ geometry: circle })
    feature.set('layerKey', 'fence')
    feature.set('name', name || '围栏范围')
    feature.set('radius', radius)
    fenceSource.addFeature(feature)
  }
}

function clearFocus() {
  focusMarker.value = null
}

onMounted(() => {
  createMap()
})

onUnmounted(() => {
  if (map) {
    map.dispose()
    map = null
  }
})
</script>

<style scoped>
.map-layers-page {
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
  margin-bottom: 12px;
}

.page-header h2 {
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
}

.reset-btn {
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
}

.layer-switcher {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 14px;
  margin-bottom: 12px;
  box-shadow: var(--gis-shadow-sm);
}

.layer-switcher-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.layer-count {
  font-size: 12px;
  font-weight: 400;
  color: var(--gis-text-muted);
}

.layer-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.layer-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--gis-border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-muted);
  font-size: 13px;
  cursor: pointer;
}

.layer-chip--active {
  background: color-mix(in srgb, var(--chip-color) 12%, white);
  border-color: var(--chip-color);
  color: var(--chip-color);
  font-weight: 600;
}

.layer-chip__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.map-section {
  position: relative;
  height: 380px;
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  overflow: hidden;
  box-shadow: var(--gis-shadow-sm);
  margin-bottom: 12px;
}

.map-container {
  width: 100%;
  height: 100%;
}

.map-loading {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: rgba(255, 255, 255, 0.9);
  padding: 16px;
  border-radius: 50%;
}

.loading-spinner {
  width: 32px;
  height: 32px;
  border: 3px solid rgba(188, 210, 242, 0.5);
  border-top-color: var(--gis-accent-strong);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.map-controls {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.map-control-btn {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--gis-radius-sm);
  background: rgba(255, 255, 255, 0.95);
  color: var(--gis-text-secondary);
  box-shadow: var(--gis-shadow-sm);
  cursor: pointer;
}

.map-control-btn:active {
  background: rgba(244, 249, 255, 0.95);
}

.map-focus-info {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
}

.focus-info-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-sm);
  box-shadow: var(--gis-shadow-sm);
}

.focus-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.focus-close {
  width: 24px;
  height: 24px;
  border: none;
  background: none;
  font-size: 20px;
  color: var(--gis-text-muted);
  cursor: pointer;
}

.legend-section {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  padding: 14px;
  box-shadow: var(--gis-shadow-sm);
}

.legend-header {
  font-size: 14px;
  font-weight: 600;
  color: var(--gis-text-primary);
  margin-bottom: 12px;
}

.legend-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--gis-text-secondary);
}

.legend-item--inactive {
  opacity: 0.4;
}

.legend-icon {
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--icon-color);
  flex-shrink: 0;
}

.bottom-space {
  height: 20px;
}

.detail-content {
  padding: 8px 0;
}

.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--gis-border);
}

.detail-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--gis-text-primary);
}

.detail-layer {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  color: white;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.detail-label {
  font-size: 13px;
  color: var(--gis-text-muted);
}

.detail-value {
  font-size: 13px;
  color: var(--gis-text-primary);
  font-weight: 500;
}

.detail-value.risk-high {
  color: #b71c1c;
  font-weight: 600;
}

.detail-value.risk-medium {
  color: #ef6c00;
  font-weight: 600;
}

.detail-value.risk-low {
  color: #fbc02d;
  font-weight: 600;
}
</style>