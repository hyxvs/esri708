<template>
  <div class="map-base-layer" :class="{ 'map-base-layer--overview-hidden': !overviewOpen }">
    <div ref="container" class="map-base-layer__viewport"></div>

    <div v-if="showControls" class="map-base-layer__dock">
      <el-tooltip effect="light" placement="right" popper-class="gis-tool-tooltip">
        <template #content>
          <div class="gis-tool-tooltip__content">
            <strong>放大地图</strong>
            <span>连续缩放，快速查看局部细节。</span>
          </div>
        </template>
        <button type="button" class="map-base-layer__icon-btn" aria-label="放大地图" @click="zoomIn">+</button>
      </el-tooltip>

      <div class="map-base-layer__zoom-panel">
        <span class="map-base-layer__zoom-caption">缩放</span>
        <el-slider
          v-model="currentZoom"
          vertical
          height="132px"
          :min="minZoom"
          :max="maxZoom"
          :step="0.1"
          :show-tooltip="false"
          @input="handleZoomSliderInput"
        />
        <strong class="map-base-layer__zoom-value">{{ zoomDisplay }}</strong>
      </div>

      <el-tooltip effect="light" placement="right" popper-class="gis-tool-tooltip">
        <template #content>
          <div class="gis-tool-tooltip__content">
            <strong>缩小地图</strong>
            <span>回看更大范围，保持浏览连续性。</span>
          </div>
        </template>
        <button type="button" class="map-base-layer__icon-btn" aria-label="缩小地图" @click="zoomOut">-</button>
      </el-tooltip>

      <el-tooltip effect="light" placement="right" popper-class="gis-tool-tooltip">
        <template #content>
          <div class="gis-tool-tooltip__content">
            <strong>重置视图</strong>
            <span>回到当前模块的初始中心点和默认层级。</span>
          </div>
        </template>
        <button type="button" class="map-base-layer__icon-btn" aria-label="重置视图" @click="resetView">⌂</button>
      </el-tooltip>

      <el-tooltip effect="light" placement="right" popper-class="gis-tool-tooltip">
        <template #content>
          <div class="gis-tool-tooltip__content">
            <strong>{{ overviewOpen ? '收起缩略图' : '打开缩略图' }}</strong>
            <span>显示全局定位缩略图，便于大范围导航。</span>
          </div>
        </template>
        <button
          v-if="showOverview"
          type="button"
          class="map-base-layer__icon-btn"
          :aria-label="overviewOpen ? '收起缩略图' : '打开缩略图'"
          @click="toggleOverview"
        >
          ▣
        </button>
      </el-tooltip>
    </div>

    <transition name="overview-fade">
      <section v-if="showOverview && overviewOpen" class="map-base-layer__overview-panel">
        <header class="map-base-layer__overview-header">
          <div>
            <strong>全局定位</strong>
            <span>点击缩略图可快速平移主地图</span>
          </div>
          <button type="button" class="map-base-layer__overview-close" @click="overviewOpen = false">收起</button>
        </header>
        <div ref="overviewContainer" class="map-base-layer__overview-map"></div>
      </section>
    </transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import XYZ from 'ol/source/XYZ'
import VectorSource from 'ol/source/Vector'
import Map from 'ol/Map'
import View from 'ol/View'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Polygon from 'ol/geom/Polygon'
import Style from 'ol/style/Style'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import { Circle as CircleStyle } from 'ol/style'
import { defaults as defaultControls } from 'ol/control'
import { defaults as defaultInteractions } from 'ol/interaction'
import * as olProj from 'ol/proj'
import GeoJSON from 'ol/format/GeoJSON'
import * as echarts from 'echarts'
import { supermapApi, convertSuperMapToGeoJSON } from '@/api/supermap'

const TIANDITU_TOKEN = 'e06b023c920daea48cc735139360d97c'

const props = defineProps({
  baseMap: {
    type: String,
    default: 'standard'
  },
  center: {
    type: Array,
    default: () => [114.935, 25.85]
  },
  zoom: {
    type: Number,
    default: 12
  },
  minZoom: {
    type: Number,
    default: 5
  },
  maxZoom: {
    type: Number,
    default: 18
  },
  showControls: {
    type: Boolean,
    default: true
  },
  showOverview: {
    type: Boolean,
    default: true
  },
  superMapLayers: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['mapReady', 'click'])

const container = ref(null)
const overviewContainer = ref(null)
const currentZoom = ref(Number(props.zoom) || 12)
const overviewOpen = ref(Boolean(props.showOverview))

let map = null
let baseLayer = null
let labelLayer = null
let highlightLayer = null
let chartOverlay = null
let mapInstance = null
let miniMap = null
let miniBaseLayer = null
let miniExtentLayer = null
let mainViewResolutionHandler = null
let mainMapMoveHandler = null
let miniMapClickHandler = null

let superMapLayers = {}
const geojsonFormat = new GeoJSON()

const baseMapConfigs = {
  standard: {
    baseUrl: `https://t{0-7}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`,
    labelUrl: `https://t{0-7}.tianditu.gov.cn/cva_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cva&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`,
    title: '天地图矢量底图'
  },
  satellite: {
    baseUrl: `https://t{0-7}.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`,
    labelUrl: `https://t{0-7}.tianditu.gov.cn/cia_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cia&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TIANDITU_TOKEN}`,
    title: '天地图卫星影像'
  },
  dark: {
    baseUrl: 'https://{a-c}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    title: 'CartoDB暗色地图'
  }
}

const zoomDisplay = computed(() => Number(currentZoom.value || props.zoom || 0).toFixed(1))

const clampZoom = value => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return Number(props.zoom) || 12
  return Math.max(Number(props.minZoom) || 0, Math.min(Number(props.maxZoom) || 20, numeric))
}

const createTileSource = url => new XYZ({
  url,
  crossOrigin: 'anonymous'
})

const createBaseTileLayer = type => {
  const config = baseMapConfigs[type] || baseMapConfigs.standard
  return new TileLayer({
    source: createTileSource(config.baseUrl),
    zIndex: 0
  })
}

const ensureLabelLayer = () => {
  if (labelLayer || !map) return
  labelLayer = new TileLayer({
    source: createTileSource(baseMapConfigs.standard.labelUrl),
    visible: false,
    zIndex: 1
  })
  map.addLayer(labelLayer)
}

const ensureHighlightLayer = () => {
  if (highlightLayer || !map) return
  highlightLayer = new VectorLayer({
    source: new VectorSource(),
    zIndex: 999
  })
  highlightLayer.set('module', 'map-base-layer')
  highlightLayer.set('name', 'click-highlight')
  map.addLayer(highlightLayer)
}

const createHighlightStyle = (geometryType, options = {}) => {
  const color = String(options.color || '#4f91ff')
  const fillColor = String(options.fillColor || 'rgba(79, 145, 255, 0.16)')
  const width = Number(options.width) > 0 ? Number(options.width) : 3

  if (geometryType === 'Point' || geometryType === 'MultiPoint') {
    return new Style({
      image: new CircleStyle({
        radius: Number(options.radius) > 0 ? Number(options.radius) : 10,
        fill: new Fill({ color: fillColor }),
        stroke: new Stroke({ color, width })
      })
    })
  }

  if (geometryType === 'LineString' || geometryType === 'MultiLineString') {
    return new Style({
      stroke: new Stroke({ color, width: Math.max(width, 4) })
    })
  }

  return new Style({
    fill: new Fill({ color: fillColor }),
    stroke: new Stroke({ color, width })
  })
}

const applyBaseMap = type => {
  const config = baseMapConfigs[type] || baseMapConfigs.standard
  if (!baseLayer) return

  baseLayer.setSource(createTileSource(config.baseUrl))

  if (config.labelUrl) {
    ensureLabelLayer()
    labelLayer.setSource(createTileSource(config.labelUrl))
    labelLayer.setVisible(true)
  } else if (labelLayer) {
    labelLayer.setVisible(false)
  }

  if (miniBaseLayer) {
    miniBaseLayer.setSource(createTileSource(config.baseUrl))
  }
}

const syncZoomFromMap = () => {
  if (!map) return
  const zoom = map.getView()?.getZoom?.()
  if (Number.isFinite(zoom)) {
    currentZoom.value = Number(zoom.toFixed(1))
  }
}

const syncMiniMapView = () => {
  if (!map || !miniMap) return
  const view = map.getView()
  const miniView = miniMap.getView()
  const mainCenter = view.getCenter()
  const mainZoom = Number(view.getZoom())
  if (mainCenter) {
    miniView.setCenter(mainCenter)
  }
  if (Number.isFinite(mainZoom)) {
    miniView.setZoom(Math.max((Number(props.minZoom) || 0) - 1, mainZoom - 3.4))
  }
}

const syncMiniMapExtent = () => {
  if (!map || !miniExtentLayer) return
  const source = miniExtentLayer.getSource()
  if (!source) return

  source.clear()
  const size = map.getSize?.()
  if (!size || !size[0] || !size[1]) return

  const extent = map.getView().calculateExtent(size)
  const coordinates = [
    [
      [extent[0], extent[1]],
      [extent[2], extent[1]],
      [extent[2], extent[3]],
      [extent[0], extent[3]],
      [extent[0], extent[1]]
    ]
  ]
  const feature = new Feature({ geometry: new Polygon(coordinates) })
  feature.setStyle(new Style({
    fill: new Fill({ color: 'rgba(87, 170, 255, 0.16)' }),
    stroke: new Stroke({ color: '#3b82f6', width: 2 })
  }))
  source.addFeature(feature)
}

const syncMiniMapState = () => {
  syncMiniMapView()
  syncMiniMapExtent()
}

const initMiniMap = async () => {
  if (!props.showOverview || miniMap || !overviewContainer.value) return

  miniBaseLayer = createBaseTileLayer(props.baseMap)
  miniExtentLayer = new VectorLayer({
    source: new VectorSource(),
    zIndex: 20
  })

  miniMap = new Map({
    target: overviewContainer.value,
    layers: [miniBaseLayer, miniExtentLayer],
    controls: defaultControls({
      attribution: false,
      rotate: false,
      zoom: false
    }),
    interactions: defaultInteractions({
      altShiftDragRotate: false,
      doubleClickZoom: false,
      keyboard: false,
      mouseWheelZoom: false,
      pinchRotate: false,
      pinchZoom: false,
      shiftDragZoom: false
    }),
    view: new View({
      center: olProj.fromLonLat(props.center),
      zoom: Math.max((Number(props.minZoom) || 0) - 1, (Number(props.zoom) || 12) - 3.4),
      projection: 'EPSG:3857'
    })
  })

  miniMapClickHandler = event => {
    if (!map) return
    map.getView().animate({
      center: event.coordinate,
      duration: 220
    })
  }

  miniMap.on('singleclick', miniMapClickHandler)

  await nextTick()
  miniMap.updateSize()
  syncMiniMapState()
}

const initMap = async () => {
  if (!container.value) return

  if (container.value.clientWidth === 0 || container.value.clientHeight === 0) {
    setTimeout(() => {
      initMap()
    }, 100)
    return
  }

  baseLayer = createBaseTileLayer(props.baseMap)

  map = new Map({
    target: container.value,
    renderer: 'canvas',
    controls: defaultControls({
      attribution: false,
      rotate: false,
      zoom: false
    }),
    layers: [baseLayer],
    view: new View({
      center: olProj.fromLonLat(props.center),
      zoom: clampZoom(props.zoom),
      minZoom: Number(props.minZoom) || 5,
      maxZoom: Number(props.maxZoom) || 18,
      projection: 'EPSG:3857'
    })
  })

  ensureLabelLayer()
  ensureHighlightLayer()
  applyBaseMap(props.baseMap)

  chartOverlay = document.createElement('div')
  chartOverlay.style.position = 'absolute'
  chartOverlay.style.top = '0'
  chartOverlay.style.left = '0'
  chartOverlay.style.width = '100%'
  chartOverlay.style.height = '100%'
  chartOverlay.style.pointerEvents = 'none'
  container.value.appendChild(chartOverlay)

  mapInstance = echarts.init(chartOverlay)

  map.on('click', event => {
    const coordinate = olProj.toLonLat(event.coordinate)
    emit('click', {
      coordinate: event.coordinate,
      lng: coordinate[0],
      lat: coordinate[1]
    })
  })

  mainViewResolutionHandler = () => {
    syncZoomFromMap()
  }
  map.getView().on('change:resolution', mainViewResolutionHandler)

  mainMapMoveHandler = () => {
    syncMiniMapState()
  }
  map.on('moveend', mainMapMoveHandler)

  await nextTick()
  await initMiniMap()
  syncZoomFromMap()
  syncMiniMapState()
  emit('mapReady', map)
}

const getMap = () => map
const getMapInstance = () => mapInstance

const setBaseMap = type => {
  if (map && baseLayer && baseMapConfigs[type]) {
    applyBaseMap(type)
  }
}

const getBaseLayer = () => baseLayer
const getLabelLayer = () => labelLayer

const clearHighlight = () => {
  if (!highlightLayer) return
  highlightLayer.getSource()?.clear()
}

const highlightFeature = (featureOrGeometry, options = {}) => {
  ensureHighlightLayer()
  if (!highlightLayer) return

  clearHighlight()
  const source = highlightLayer.getSource()
  const geometry = typeof featureOrGeometry?.getGeometry === 'function'
    ? featureOrGeometry.getGeometry()
    : featureOrGeometry

  if (!geometry?.clone) return
  const clonedGeometry = geometry.clone()
  const feature = new Feature({ geometry: clonedGeometry })
  feature.setStyle(createHighlightStyle(clonedGeometry.getType?.(), options))
  source.addFeature(feature)
}

const highlightLonLat = (lng, lat, options = {}) => {
  ensureHighlightLayer()
  if (!highlightLayer || lng == null || lat == null) return

  clearHighlight()
  const feature = new Feature({
    geometry: new Point(olProj.fromLonLat([Number(lng), Number(lat)]))
  })
  feature.setStyle(createHighlightStyle('Point', options))
  highlightLayer.getSource()?.addFeature(feature)
}

const zoomIn = () => {
  if (!map) return
  map.getView().animate({ zoom: clampZoom((map.getView().getZoom() || props.zoom) + 0.6), duration: 180 })
}

const zoomOut = () => {
  if (!map) return
  map.getView().animate({ zoom: clampZoom((map.getView().getZoom() || props.zoom) - 0.6), duration: 180 })
}

const handleZoomSliderInput = value => {
  if (!map) return
  map.getView().setZoom(clampZoom(value))
}

const resetView = () => {
  if (!map) return
  clearHighlight()
  map.getView().animate({
    center: olProj.fromLonLat(props.center),
    zoom: clampZoom(props.zoom),
    duration: 240
  })
}

const toggleOverview = async () => {
  overviewOpen.value = !overviewOpen.value
  if (overviewOpen.value) {
    await nextTick()
    if (!miniMap) {
      await initMiniMap()
    }
    miniMap?.updateSize?.()
    syncMiniMapState()
  }
}

const createDefaultStyle = (geometryType, layerType) => {
  const colors = {
    elderly: { fill: 'rgba(255, 100, 100, 0.2)', stroke: '#ff6464', radius: 6 },
    facility: { fill: 'rgba(62, 180, 137, 0.2)', stroke: '#3eb489', radius: 7 },
    community: { fill: 'rgba(245, 158, 11, 0.2)', stroke: '#f59e0b', radius: 6 },
    hospital: { fill: 'rgba(123, 31, 162, 0.2)', stroke: '#7b1fa2', radius: 8 },
    default: { fill: 'rgba(79, 145, 255, 0.2)', stroke: '#4f91ff', radius: 6 }
  }

  const color = colors[layerType] || colors.default

  if (geometryType === 'Point' || geometryType === 'MultiPoint') {
    return new Style({
      image: new CircleStyle({
        radius: color.radius,
        fill: new Fill({ color: color.fill }),
        stroke: new Stroke({ color: color.stroke, width: 2 })
      })
    })
  }

  if (geometryType === 'LineString' || geometryType === 'MultiLineString') {
    return new Style({
      stroke: new Stroke({ color: color.stroke, width: 3 })
    })
  }

  return new Style({
    fill: new Fill({ color: color.fill }),
    stroke: new Stroke({ color: color.stroke, width: 2 })
  })
}

const loadSuperMapLayer = async (layerConfig) => {
  if (!map) return null

  const { name, datasetName, serviceName = 'data-elderty_care', style, visible = true, zIndex = 10 } = layerConfig

  if (superMapLayers[name]) {
    superMapLayers[name].setVisible(visible)
    return superMapLayers[name]
  }

  try {
    const response = await supermapApi.queryFeatures(serviceName, datasetName)
    const geojson = convertSuperMapToGeoJSON(response)

    const vectorSource = new VectorSource({
      features: geojsonFormat.readFeatures(geojson, {
        featureProjection: 'EPSG:3857'
      })
    })

    const vectorLayer = new VectorLayer({
      source: vectorSource,
      style: style || ((feature) => {
        const geomType = feature.getGeometry()?.getType?.() || 'Point'
        return createDefaultStyle(geomType, name)
      }),
      visible,
      zIndex
    })

    vectorLayer.set('module', 'supermap')
    vectorLayer.set('name', name)
    vectorLayer.set('datasetName', datasetName)

    map.addLayer(vectorLayer)
    superMapLayers[name] = vectorLayer

    return vectorLayer
  } catch (error) {
    console.error(`加载 SuperMap 图层 ${name} 失败:`, error)
    return null
  }
}

const removeSuperMapLayer = (layerName) => {
  const layer = superMapLayers[layerName]
  if (layer && map) {
    map.removeLayer(layer)
    delete superMapLayers[layerName]
  }
}

const setSuperMapLayerVisible = (layerName, visible) => {
  const layer = superMapLayers[layerName]
  if (layer) {
    layer.setVisible(visible)
  }
}

const updateSuperMapLayerStyle = (layerName, style) => {
  const layer = superMapLayers[layerName]
  if (layer) {
    layer.setStyle(style)
  }
}

const reloadSuperMapLayer = async (layerName) => {
  removeSuperMapLayer(layerName)
  
  const layerConfig = props.superMapLayers.find(l => l.name === layerName)
  if (layerConfig) {
    return await loadSuperMapLayer(layerConfig)
  }
  return null
}

const loadAllSuperMapLayers = async () => {
  const results = []
  for (const layerConfig of props.superMapLayers) {
    const layer = await loadSuperMapLayer(layerConfig)
    if (layer) {
      results.push(layer)
    }
  }
  return results
}

const clearAllSuperMapLayers = () => {
  Object.keys(superMapLayers).forEach(layerName => {
    removeSuperMapLayer(layerName)
  })
}

const getSuperMapLayer = (layerName) => {
  return superMapLayers[layerName] || null
}

const getAllSuperMapLayers = () => {
  return { ...superMapLayers }
}

defineExpose({
  getMap,
  getMapInstance,
  setBaseMap,
  getBaseLayer,
  getLabelLayer,
  highlightFeature,
  highlightLonLat,
  clearHighlight,
  loadSuperMapLayer,
  removeSuperMapLayer,
  setSuperMapLayerVisible,
  updateSuperMapLayerStyle,
  reloadSuperMapLayer,
  loadAllSuperMapLayers,
  clearAllSuperMapLayers,
  getSuperMapLayer,
  getAllSuperMapLayers
})

onMounted(() => {
  initMap()
})

onUnmounted(() => {
  if (map?.getView && mainViewResolutionHandler) {
    map.getView().un('change:resolution', mainViewResolutionHandler)
  }
  if (map && mainMapMoveHandler) {
    map.un('moveend', mainMapMoveHandler)
  }
  if (miniMap && miniMapClickHandler) {
    miniMap.un('singleclick', miniMapClickHandler)
  }
  if (miniMap) {
    miniMap.setTarget(null)
    miniMap = null
  }
  if (mapInstance) {
    mapInstance.dispose()
    mapInstance = null
  }
  if (map) {
    map.setTarget(null)
    map = null
  }
  baseLayer = null
  labelLayer = null
  highlightLayer = null
  miniBaseLayer = null
  miniExtentLayer = null
  superMapLayers = {}
})

watch(() => props.baseMap, newType => {
  setBaseMap(newType)
})

watch(() => props.center, newCenter => {
  if (map) {
    map.getView().setCenter(olProj.fromLonLat(newCenter))
  }
  if (miniMap) {
    miniMap.getView().setCenter(olProj.fromLonLat(newCenter))
    syncMiniMapExtent()
  }
}, { deep: true })

watch(() => props.zoom, newZoom => {
  if (map) {
    map.getView().setZoom(clampZoom(newZoom))
  }
})

watch(overviewOpen, async value => {
  if (!value) return
  await nextTick()
  if (!miniMap) {
    await initMiniMap()
  }
  miniMap?.updateSize?.()
  syncMiniMapState()
})
</script>

<style scoped>
.map-base-layer {
  position: relative;
  width: 100%;
  height: 100%;
}

.map-base-layer__viewport {
  width: 100%;
  height: 100%;
  position: relative;
}

.map-base-layer__dock {
  position: absolute;
  top: 18px;
  left: 18px;
  z-index: 32;
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: none;
}

.map-base-layer__zoom-panel,
.map-base-layer__icon-btn,
.map-base-layer__overview-panel {
  pointer-events: auto;
}

.map-base-layer__icon-btn {
  width: 42px;
  height: 42px;
  border: 1px solid rgba(186, 210, 242, 0.86);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow: 0 10px 24px rgba(86, 132, 208, 0.14);
  color: var(--gis-text-primary);
  font-size: 20px;
  font-weight: 600;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    background 0.18s ease;
}

.map-base-layer__icon-btn:hover {
  transform: translateY(-1px);
  border-color: rgba(108, 167, 246, 0.75);
  background: rgba(248, 251, 255, 0.98);
  box-shadow: 0 14px 28px rgba(72, 122, 203, 0.18);
}

.map-base-layer__zoom-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 58px;
  padding: 12px 10px;
  border-radius: 18px;
  border: 1px solid rgba(186, 210, 242, 0.86);
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 12px 28px rgba(86, 132, 208, 0.14);
}

.map-base-layer__zoom-caption {
  font-size: 11px;
  color: var(--gis-text-muted);
  letter-spacing: 0.4px;
}

.map-base-layer__zoom-value {
  font-family: var(--font-number);
  font-size: 13px;
  color: var(--gis-accent-strong);
}

.map-base-layer__overview-panel {
  position: absolute;
  left: 18px;
  bottom: 18px;
  z-index: 31;
  width: 220px;
  padding: 10px;
  border-radius: 18px;
  border: 1px solid rgba(186, 210, 242, 0.82);
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 18px 36px rgba(93, 136, 207, 0.16);
  backdrop-filter: blur(10px);
}

.map-base-layer__overview-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.map-base-layer__overview-header strong {
  display: block;
  font-size: 13px;
  color: var(--gis-text-primary);
}

.map-base-layer__overview-header span {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--gis-text-muted);
  line-height: 1.45;
}

.map-base-layer__overview-close {
  border: none;
  background: transparent;
  color: var(--gis-accent-strong);
  font-size: 12px;
  cursor: pointer;
}

.map-base-layer__overview-map {
  width: 100%;
  height: 140px;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid rgba(196, 216, 245, 0.86);
  background: rgba(241, 247, 255, 0.9);
}

:deep(.map-base-layer__overview-map .ol-viewport) {
  border-radius: 14px;
}

:deep(.map-base-layer__overview-map canvas) {
  border-radius: 14px;
}

:deep(.map-base-layer__zoom-panel .el-slider__runway) {
  margin: 0;
  width: 4px;
  border-radius: 999px;
  background: rgba(188, 210, 242, 0.6);
}

:deep(.map-base-layer__zoom-panel .el-slider__bar) {
  background: linear-gradient(180deg, #8ecfff 0%, #3b82f6 100%);
}

:deep(.map-base-layer__zoom-panel .el-slider__button) {
  width: 14px;
  height: 14px;
  border: 2px solid #ffffff;
  background: #5ea9ff;
  box-shadow: 0 4px 12px rgba(88, 155, 240, 0.28);
}

.overview-fade-enter-active,
.overview-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.overview-fade-enter-from,
.overview-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (max-width: 1024px) {
  .map-base-layer__overview-panel {
    width: 188px;
  }

  .map-base-layer__overview-map {
    height: 120px;
  }
}
</style>
