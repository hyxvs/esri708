<template>
  <div>
    <AnalysisMapShell
      title="服务覆盖分析"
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
            <span class="equality-param-label">璁炬柦/鍗冧汉</span>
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
        <el-checkbox v-model="showServiceAreas">服务覆盖分析</el-checkbox>
        <el-checkbox v-model="showBlindAreas">盲区分析</el-checkbox>
        <el-checkbox v-model="showHospitals">设施点</el-checkbox>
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
                <el-table-column prop="total_served" label="服务人数0" />
               0" />
                <el-table-column prop="total_unserved" label="未服务人数" width="100" />
                <el-table-column prop="avg_coverage_rate" label="覆盖率(%)" width="100" />
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </div>
      </template>

      <template #left>
        <StatsChartPanel
          title="服务覆盖分析"
          :items="leftChartItems"
        />
      </template>
    </AnalysisMapShell>
    <el-dialog
      v-model="facilityDetailVisible"
      title="设施点详情"
      width="420px"
      destroy-on-close
    >
      <el-descriptions v-if="selectedFacility" :column="1" border size="small">
        <el-descriptions-item label="设施名称">{{ selectedFacility.facility_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="设施类型">{{ selectedFacility.facility_type || '-' }}</el-descriptions-item>
        <el-descriptions-item label="覆盖半径(m)">{{ selectedFacility.service_radius == null ? '-' : selectedFacility.service_radius }}</el-descriptions-item>
        <el-descriptions-item label="服务人数">{{ selectedFacility.elderly_within_service == null ? '-' : selectedFacility.elderly_within_service }}</el-descriptions-item>
        <el-descriptions-item label="未服务人数">{{ selectedFacility.elderly_outside_service == null ? '-' : selectedFacility.elderly_outside_service }}</el-descriptions-item>
        <el-descriptions-item label="覆盖率(%)">
          {{ selectedFacility.coverage_rate == null ? '-' : Number(selectedFacility.coverage_rate).toFixed(2) }}
        </el-descriptions-item>
        <el-descriptions-item label="平均服务距离(m)">
          {{ selectedFacility.avg_distance_to_elderly == null ? '-' : Number(selectedFacility.avg_distance_to_elderly).toFixed(2) }}
        </el-descriptions-item>
        <el-descriptions-item label="经纬度">
          {{ formatLngLat(selectedFacility.lng, selectedFacility.lat) }}
        </el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="facilityDetailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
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
import { Circle as CircleStyle } from 'ol/style'
import * as olProj from 'ol/proj'
import { createEmpty, extend, isEmpty } from 'ol/extent'
import AnalysisMapShell from '@/components/AnalysisMapShell.vue'
import MapBaseLayer from '@/components/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ToolbarActionButton.vue'
import { coverageApi } from '@/api/coverage'
import { supermapApi, convertSuperMapToGeoJSON } from '@/api/supermap'

const geojsonFormat = new GeoJSON()

const baseMap = ref('standard')
const selectedAnalysisType = ref('coverage')
const activeTab = ref('blind')
const loading = ref(false)
const analyzing = ref(false)

const showServiceAreas = ref(true)
const showBlindAreas = ref(true)
const showHospitals = ref(true)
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
const facilityDetailVisible = ref(false)
const selectedFacility = ref(null)
const hoverInfoCard = ref(null)
const hoverCardPosition = ref({ x: 18, y: 96 })

const leftChartItems = computed(() => ([
  { label: '盲区数量', value: statistics.value?.blindAreasStatistics?.totalBlindAreas || 0 },
  { label: '盲区老人', value: statistics.value?.blindAreasStatistics?.totalBlindElderly || 0 },
  { label: '均等化指数', value: Number(statistics.value?.equalityStatistics?.avg_equality_index || 0) },
  { label: '覆盖类型数', value: coverageSummaryData.value.length }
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
      facilityData.facility_name || 'Facility Point',
      facilityData.facility_type || 'Facility',
      [
        { label: 'Radius', value: facilityData.service_radius != null ? `${facilityData.service_radius} m` : null },
        { label: 'Served', value: facilityData.elderly_within_service },
        { label: 'Coverage', value: facilityData.coverage_rate != null ? `${Number(facilityData.coverage_rate).toFixed(2)}%` : null }
      ],
      [
        { label: 'Unserved', value: facilityData.elderly_outside_service },
        { label: 'Avg Distance', value: facilityData.avg_distance_to_elderly != null ? `${Number(facilityData.avg_distance_to_elderly).toFixed(2)} m` : null },
        { label: 'Location', value: formatLngLat(facilityData.lng, facilityData.lat) }
      ]
    )
  }

  const props = feature?.getProperties?.() || {}
  delete props.geometry
  const layerName = layer?.get?.('name') || ''

  if (layerName === 'blind-areas') {
    return createHoverInfo(
      props.name || 'Blind Area',
      props.priority_level || 'Pending',
      [
        { label: 'Elderly', value: props.elderly_count },
        { label: 'Area', value: props.area_size != null ? Number(props.area_size).toFixed(2) : null },
        { label: 'Nearest Facility', value: props.nearest_facility_distance != null ? `${Number(props.nearest_facility_distance).toFixed(2)} m` : null }
      ],
      [
        { label: 'Center', value: props.center_lng != null && props.center_lat != null ? formatLngLat(props.center_lng, props.center_lat) : null }
      ]
    )
  }

  if (layerName === 'service-areas') {
    return createHoverInfo(
      props.facility_name || props.name || 'Service Area',
      props.facility_type || 'Coverage',
      [
        { label: 'Radius', value: props.coverage_radius != null ? `${props.coverage_radius} m` : null },
        { label: 'Served Elderly', value: props.elderly_count },
        { label: 'Area', value: props.coverage_area != null ? Number(props.coverage_area).toFixed(2) : null }
      ],
      [
        { label: 'Facility ID', value: props.facility_id }
      ]
    )
  }

  if (layerName === 'equality-areas') {
    return createHoverInfo(
      props.boundary_name || props.name || 'Equality Area',
      'Equality',
      [
        { label: 'Total Elderly', value: props.total_elderly },
        { label: 'Equality Index', value: props.service_equality_index != null ? Number(props.service_equality_index).toFixed(3) : null },
        { label: 'Ranking', value: props.ranking }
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
    let hasFeature = false
    map.forEachFeatureAtPixel(event.pixel, () => {
      hasFeature = true
      return true
    })

    if (viewport) viewport.style.cursor = hasFeature ? 'pointer' : ''
  }

  mapClickHandler = (event) => {
    let clickedFeature = null
    let clickedLayer = null
    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      clickedFeature = feature
      clickedLayer = layer
      return true
    })

    if (!clickedFeature) {
      mapBaseLayerRef.value?.clearHighlight?.()
      hoverInfoCard.value = null
      return event
    }

    const layerName = clickedLayer?.get?.('name') || ''
    mapBaseLayerRef.value?.highlightFeature?.(clickedFeature, {
      color: layerName === 'blind-areas' ? '#db2777' : '#2563eb',
      fillColor: layerName === 'blind-areas' ? 'rgba(219, 39, 119, 0.16)' : 'rgba(59, 130, 246, 0.14)'
    })

    const facilityData = clickedFeature.get('facilityData')
    if (facilityData) {
      selectedFacility.value = facilityData
      facilityDetailVisible.value = true
      hoverInfoCard.value = null
      return event
    }

    setHoverCardPosition(event.pixel)
    hoverInfoCard.value = buildCoverageHoverInfo(clickedFeature, clickedLayer)
    return event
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
  if (!serviceAreaLayer || !blindAreaLayer || !equalityLayer || !hospitalLayer) return

  const fitPool = []

  const serviceSource = serviceAreaLayer.getSource()
  serviceSource.clear()
  if (showServiceAreas.value && serviceAreasRaw.value.length) {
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
  if (showBlindAreas.value && blindAreasRaw.value.length) {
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
  if (equalityRaw.value.length) {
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
        feature.setStyle(new Style({
          image: new CircleStyle({
            radius: 6,
            fill: new Fill({ color: '#3b82f6' }),
            stroke: new Stroke({ color: '#ffffff', width: 1.5 })
          })
        }))
        return feature
      })
    hospitalSource.addFeatures(markerFeatures)
    fitPool.push(...markerFeatures)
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
    if (selectedAnalysisType.value === 'coverage') {
      await coverageApi.analyzeCoverage({
        serviceRadius: 3000,
        method: coverageMode.value,
        networkMinutes: networkParams.value.minutes
      })
      ElMessage.success('服务覆盖分析完成')
      activeTab.value = 'coverage'
    } else if (selectedAnalysisType.value === 'blind') {
      await coverageApi.analyzeBlindAreas({
        serviceRadius: 3000,
        minBlindAreaSize: blindParams.value.minBlindAreaSize,
        method: coverageMode.value,
        networkMinutes: networkParams.value.minutes
      })
      ElMessage.success('盲区识别分析完成')
      activeTab.value = 'blind'
    } else {
      await coverageApi.analyzeEquality({
        serviceRadius: equalityParams.value.serviceRadius,
        facilityPer1000Target: equalityParams.value.facilityPer1000Target,
        staffPer1000Target: equalityParams.value.staffPer1000Target
      })
      ElMessage.success('均等化分析完成')
      activeTab.value = 'equality'
    }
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
  marker.setStyle(new Style({
    image: new CircleStyle({
      radius: 10,
      fill: new Fill({ color: '#ff8f00' }),
      stroke: new Stroke({ color: '#ffffff', width: 2 })
    })
  }))
  source.addFeature(marker)
  fitFeatures([marker])
}

function handleEqualityRowClick(row) {
  if (row.geometry) setHighlightFromGeometry(row.geometry)
}

watch([showServiceAreas, showBlindAreas, showHospitals], () => {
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
</style>






