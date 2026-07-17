<template>
  <div>
    <AnalysisMapShell
      title="空间治理"
      right-panel-width="520px"
      min-map-height="520px"
      export-file-prefix="spatial-governance"
    >
    <template #toolbar>
      <el-select v-model="baseMap" size="small" style="width: 130px;">
        <el-option label="天地图矢量底图" value="standard" />
        <el-option label="卫星图" value="satellite" />
        <el-option label="暗黑底图" value="dark" />
      </el-select>

      <el-select v-model="drawMode" size="small" style="width: 110px;" @change="startDrawing">
        <el-option label="不绘制" value="none" />
        <el-option label="多边形" value="Polygon" />
        <el-option label="圆" value="Circle" />
        <el-option label="矩形" value="rectangle" />
      </el-select>

      <el-checkbox-group v-model="activeMapLayers" size="small" class="layer-checks">
        <el-checkbox-button value="elderly">老年人</el-checkbox-button>
        <el-checkbox-button value="facility">设施</el-checkbox-button>
        <el-checkbox-button value="community">社区</el-checkbox-button>
        <el-checkbox-button value="hospital">医院</el-checkbox-button>  
      </el-checkbox-group>

      <ToolbarActionButton size="small" icon="search" type="primary" :loading="queryLoading" @click="queryByGeometry">
        空间查询
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="grid" :loading="queryLoading" @click="queryAllData">查询全部</ToolbarActionButton>
      <ToolbarActionButton size="small" icon="clear" @click="clearDrawing">清除绘制</ToolbarActionButton>

      <el-select v-model="analysisType" size="small" style="width: 130px;">
        <el-option label="风险评估" value="risk-assessment" />
        <el-option label="多因子分析" value="factors" />
        <el-option label="短缺分析" value="shortage-analysis" />
      </el-select>
      <el-popover v-if="analysisType !== 'shortage-analysis'" trigger="click" placement="bottom" :width="320">
        <template #reference>
          <ToolbarActionButton size="small" icon="weight">权重配置</ToolbarActionButton>
        </template>
        <div class="weight-panel">
          <template v-if="analysisType === 'risk-assessment'">
            <div v-for="item in riskWeightItems" :key="item.key" class="weight-row">
              <span class="weight-label">{{ item.label }}</span>
              <el-slider
                v-model="riskWeights[item.key]"
                :min="0.01"
                :max="1"
                :step="0.01"
                :show-tooltip="false"
              />
              <span class="weight-value">{{ (riskWeights[item.key] * 100).toFixed(0) }}%</span>
            </div>
          </template>
          <template v-else>
            <div v-for="item in factorWeightItems" :key="item.key" class="weight-row">
              <span class="weight-label">{{ item.label }}</span>
              <el-slider
                v-model="factorWeights[item.key]"
                :min="0.01"
                :max="1"
                :step="0.01"
                :show-tooltip="false"
              />
              <span class="weight-value">{{ (factorWeights[item.key] * 100).toFixed(0) }}%</span>
            </div>
          </template>
        </div>
      </el-popover>
      <el-switch v-model="liveRecalc" size="small" active-text="实时计算" />
      <ToolbarActionButton size="small" icon="analysis" type="warning" :loading="analysisLoading" @click="runSpatialAnalysis">
        执行分析
      </ToolbarActionButton>
      <ToolbarActionButton size="small" icon="save" :disabled="!analysisRows.length" @click="saveAsBaseline">保存基线</ToolbarActionButton>
      <ToolbarActionButton size="small" icon="compare" :disabled="!baselineAnalysisRows.length" @click="clearBaseline">清除对比</ToolbarActionButton>
    </template>

    <template #map>
      <div class="map-wrap">
        <MapBaseLayer
          ref="mapBaseLayerRef"
          :base-map="baseMap"
          class="map-view"
          @mapReady="onMapReady"
        />
        <section v-if="analysisType === 'factors'" class="weighted-overlay weighted-overlay--left">
          <header class="weighted-overlay__header">
            <h3>多因子分析</h3>
            <span>分析因子</span>
          </header>
          <p class="weighted-overlay__desc">
          </p>
          <div class="weighted-slider-list">
            <div v-for="item in factorWeightItems" :key="item.key" class="weighted-slider-row">
              <span class="weighted-slider-row__label">{{ item.label }}</span>
              <el-slider
                v-model="factorWeights[item.key]"
                :min="0.01"
                :max="1"
                :step="0.01"
                :show-tooltip="false"
              />
              <span class="weighted-slider-row__value">{{ (factorWeights[item.key] * 100).toFixed(0) }}%</span>
            </div>
          </div>
          <div class="weighted-actions">
            <el-button size="small" type="primary" :loading="analysisLoading" @click="runSpatialAnalysis">
              分析
            </el-button>
            <el-button size="small" @click="resetFactorWeights">重置权重</el-button>
          </div>
          <div class="weighted-summary">
            <div class="weighted-summary__item">
              <label>区域数量</label>
              <strong>{{ analysisRows.length }}</strong>
            </div>
            <div class="weighted-summary__item">
              <label>平均评分</label>
              <strong>{{ weightedAverageScore }}</strong>
            </div>
            <div class="weighted-summary__item">
              <label>最高评分</label>
              <strong>{{ weightedTopScore }}</strong>
            </div>
          </div>
        </section>

        <section v-if="analysisType === 'factors'" class="weighted-overlay weighted-overlay--right">
          <header class="weighted-overlay__header weighted-overlay__header--right">
            <h3>优选区域</h3>
            <span>Top {{ weightedTopRows.length }}</span>
          </header>
          <ul class="weighted-rank-list">
            <li
              v-for="row in weightedTopRows"
              :key="row.id || row.name"
              class="weighted-rank-item"
              @click="handleAnalysisRowClick(row)"
            >
              <span class="weighted-rank-item__index">{{ row.rank }}</span>
              <span class="weighted-rank-item__name">{{ row.name }}</span>
              <span class="weighted-rank-item__score">{{ row.displayScore }}</span>
            </li>
          </ul>
        </section>

        <div v-if="analysisType === 'factors'" class="weighted-legend">
          <div class="weighted-legend__title">分析因子</div>
          <div class="weighted-legend__items">
            <div v-for="item in weightedLegendItems" :key="item.level" class="weighted-legend__item">
              <span class="weighted-legend__swatch" :style="{ backgroundColor: item.color }" />
              <span>{{ item.label }}</span>
            </div>
          </div>
        </div>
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
        <el-tabs v-model="sideTab">
          <el-tab-pane label="查询结果" name="query">
            <el-table
              :data="queryResults"
              size="small"
              max-height="580"
              @row-click="handleQueryRowClick"
            >
              <el-table-column prop="name" label="区域名称" min-width="120" />
              <el-table-column prop="layer" label="区域类型" width="90" />
              <el-table-column prop="alarm_level" label="风险等级" width="90" />
              <el-table-column prop="distance" label="距离(米)" width="100">
                <template #default="{ row }">
                  {{ row.distance ? Number(row.distance).toFixed(0) : '-' }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="分析结果" name="grading">
            <el-table
              v-if="analysisType === 'risk-assessment'"
              :data="analysisRows"
              size="small"
              max-height="580"
              @row-click="handleAnalysisRowClick"
            >
              <el-table-column prop="name" label="区域名称" min-width="120" />
              <el-table-column prop="score" label="评分" width="90" />
              <el-table-column prop="riskLevel" label="风险等级" width="120">
                <template #default="{ row }">
                  <el-tag :type="riskTagType(row.riskLevel)" size="small">{{ row.riskLevel }}</el-tag>
                </template>
              </el-table-column>
            </el-table>

            <el-table
              v-else-if="analysisType === 'factors'"
              :data="analysisRows"
              size="small"
              max-height="580"
              @row-click="handleAnalysisRowClick"
            >
              <el-table-column prop="name" label="区域名称" min-width="120" />
              <el-table-column prop="score" label="评分" width="90" />
              <el-table-column prop="weightedLevelLabel" label="风险等级" width="70" />
              <el-table-column prop="factors.elderlyDensity" label="老年人密度" width="90" />
              <el-table-column prop="factors.hospitalCoverage" label="医院覆盖率" width="90" />
              <el-table-column prop="factors.communityService" label="社区服务覆盖率" width="90" />
              <el-table-column prop="factors.alarmDensity" label="报警密度" width="90" />
              <el-table-column prop="factors.trafficConvenience" label="交通便利" width="90" />
              <el-table-column prop="factors.familySupport" label="家庭支持" width="90" />
            </el-table>

            <el-table
              v-else
              :data="analysisRows"
              size="small"
              max-height="580"
              @row-click="handleAnalysisRowClick"
            >
              <el-table-column prop="name" label="区域名称" min-width="120" />
              <el-table-column prop="priority" label="优先级" width="90">
                <template #default="{ row }">
                  <el-tag :type="priorityTagType(row.priority)" size="small">{{ row.priority }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="shortage" label="不足项">
                <template #default="{ row }">
                  {{ Array.isArray(row.shortage) ? row.shortage.join('、') : '-' }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="对比分析" name="compare">
            <el-alert
              v-if="!baselineAnalysisRows.length"
              type="info"
              :closable="false"
              title="请先点击保存基线，再调整权重进行重算。"
            />
            <el-table
              v-else
              :data="comparisonRows"
              size="small"
              max-height="580"
              @row-click="handleComparisonRowClick"
            >
              <el-table-column prop="name" label="区域名称" min-width="120" />
              <el-table-column prop="baselineScore" label="基线值" width="90" />
              <el-table-column prop="currentScore" label="当前值" width="90" />
              <el-table-column prop="deltaScore" label="变化值" width="90">
                <template #default="{ row }">
                  <el-tag :type="row.deltaScore > 0 ? 'danger' : row.deltaScore < 0 ? 'success' : 'info'" size="small">
                    {{ row.deltaScore > 0 ? '+' : '' }}{{ row.deltaScore }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="baselineLevel" label="风险线等级" width="110" />
              <el-table-column prop="currentLevel" label="风险等级" width="110" />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <template #left>
      <StatsChartPanel
        title="区域风险等级"
        :items="leftChartItems"
      />
    </template>
  </AnalysisMapShell>
  <el-dialog
    v-model="pointDetailVisible"
    title="区域详情"
    width="420px"
    destroy-on-close
  >
    <el-descriptions v-if="selectedPointDetailItems.length" :column="1" border size="small">
      <el-descriptions-item
        v-for="item in selectedPointDetailItems"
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
import HeatmapLayer from 'ol/layer/Heatmap'
import VectorSource from 'ol/source/Vector'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import { Circle as CircleStyle, Fill, Stroke, Style, Text } from 'ol/style'
import Draw, { createBox } from 'ol/interaction/Draw'
import Modify from 'ol/interaction/Modify'
import Snap from 'ol/interaction/Snap'
import GeoJSON from 'ol/format/GeoJSON'
import { createEmpty, extend, getCenter, isEmpty } from 'ol/extent'
import AnalysisMapShell from '@/components/AnalysisMapShell.vue'
import MapBaseLayer from '@/components/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ToolbarActionButton.vue'
import { spatialApi } from '@/api/spatial'
import api from '@/api'
import { supermapApi, convertSuperMapToGeoJSON } from '@/api/supermap'

const geojsonFormat = new GeoJSON()

const baseMap = ref('standard')
const sideTab = ref('query')
const drawMode = ref('none')
const analysisType = ref('risk-assessment')
const activeMapLayers = ref(['elderly', 'facility', 'community', 'hospital'])
const liveRecalc = ref(true)
const defaultFactorWeights = Object.freeze({
  elderlyDensity: 0.25,
  hospitalCoverage: 0.2,
  communityService: 0.2,
  alarmDensity: 0.15,
  trafficConvenience: 0.1,
  familySupport: 0.1
})

const riskWeights = ref({
  elderlyDensity: 0.25,
  highRiskEvents: 0.2,
  alarmFrequency: 0.15,
  hospitalAccessibility: 0.15,
  communityService: 0.1,
  trafficConvenience: 0.08,
  familySupport: 0.07
})

const factorWeights = ref({ ...defaultFactorWeights })

const riskWeightItems = [
  { key: 'elderlyDensity', label: '老人密度' },
  { key: 'highRiskEvents', label: '高风险事件' },
  { key: 'alarmFrequency', label: '告警频率' },
  { key: 'hospitalAccessibility', label: '医疗可达性' },
  { key: 'communityService', label: '社区服务' },
  { key: 'trafficConvenience', label: '交通便利性' },
  { key: 'familySupport', label: '家庭支持' }
]

const factorWeightItems = [
  { key: 'elderlyDensity', label: '老人密度' },
  { key: 'hospitalCoverage', label: '医疗覆盖' },
  { key: 'communityService', label: '社区服务' },
  { key: 'alarmDensity', label: '告警密度' },
  { key: 'trafficConvenience', label: '交通便利性' },
  { key: 'familySupport', label: '家庭支持' }
]

const weightedLegendItems = [
  { level: 1, label: '1级', color: 'rgba(32, 84, 255, 0.75)' },
  { level: 2, label: '2级', color: 'rgba(0, 178, 255, 0.75)' },
  { level: 3, label: '3级', color: 'rgba(0, 214, 148, 0.75)' },
  { level: 4, label: '4级', color: 'rgba(255, 224, 23, 0.82)' },
  { level: 5, label: '5级', color: 'rgba(236, 48, 66, 0.82)' },
]

const factorSurfaceMetricConfig = Object.freeze({
  radiusMeters: 2800,
  blurMeters: 4600,
  minRadiusPx: 18,
  maxRadiusPx: 240,
  minBlurPx: 28,
  maxBlurPx: 300
})

const factorSurfaceRuntimeConfig = {
  radiusMeters: factorSurfaceMetricConfig.radiusMeters,
  blurMeters: factorSurfaceMetricConfig.blurMeters
}

const mapBaseLayerRef = ref(null)
const olMapRef = ref(null)
const mapData = ref({
  elderly: [],
  facility: [],
  community: [],
  hospital: []
})
const queryResults = ref([])
const analysisData = ref(null)
const analysisMeta = ref(null)
const boundaryMaskMeta = ref(null)
const baselineAnalysisRows = ref([])
const pointDetailVisible = ref(false)
const selectedPointDetailItems = ref([])
const hoverInfoCard = ref(null)
const hoverCardPosition = ref({ x: 18, y: 96 })

const queryLoading = ref(false)
const analysisLoading = ref(false)

let pointLayer = null
let analysisLayer = null
let factorSurfaceLayer = null
let queryHighlightLayer = null
let drawLayer = null
let drawSource = null
let drawInteraction = null
let modifyInteraction = null
let snapInteraction = null
let mapClickHandler = null
let mapHoverHandler = null
let mapLeaveHandler = null
let resolutionChangeHandler = null
let factorSurfacePreRenderHandler = null
let factorSurfacePostRenderHandler = null
let factorMaskGeometries = []
let factorMaskExtent = null
let factorMaskClipped = false
let liveAnalyzeTimer = null

const drawnFeatureCount = computed(() => drawSource ? drawSource.getFeatures().length : 0)

const analysisRows = computed(() => {
  if (!analysisData.value) return []
  if (analysisType.value === 'shortage-analysis') {
    return analysisData.value.shortageRegions || []
  }
  return analysisData.value
})

const highRiskCount = computed(() => {
  if (analysisType.value === 'risk-assessment') {
    return analysisRows.value.filter(item => Number(item.score) >= 0.6).length
  }
  if (analysisType.value === 'shortage-analysis') {
    return analysisRows.value.filter(item => item.priority === '高').length
  }
  return analysisRows.value.filter(item => getWeightedLevel(item) >= 4).length
})

const leftChartItems = computed(() => ([
  { label: '绘制图形数', value: drawnFeatureCount.value },
  { label: '查询结果数', value: queryResults.value.length },
  { label: '分级区域数', value: analysisRows.value.length },
  { label: '高优先区域', value: highRiskCount.value }
]))

const comparisonRows = computed(() => {
  if (!baselineAnalysisRows.value.length || !analysisRows.value.length) return []
  const baselineMap = new Map(
    baselineAnalysisRows.value.map(item => [String(item.id ?? item.name), item])
  )

  return analysisRows.value
    .map(item => {
      const key = String(item.id ?? item.name)
      const baseline = baselineMap.get(key)
      const currentScore = Number(item.score ?? item?.metrics?.elderlyDensity ?? 0)
      const baselineScore = Number(baseline?.score ?? baseline?.metrics?.elderlyDensity ?? 0)
      return {
        id: item.id,
        name: item.name,
        geometry: item.geometry,
        baselineScore: baselineScore.toFixed(3),
        currentScore: currentScore.toFixed(3),
        deltaScore: (currentScore - baselineScore).toFixed(3),
        baselineLevel: baseline?.riskLevel || baseline?.priority || '-',
        currentLevel: item.riskLevel || item.priority || '-'
      }
    })
    .sort((a, b) => Math.abs(Number(b.deltaScore)) - Math.abs(Number(a.deltaScore)))
})

const weightedScoreThresholds = computed(() => {
  const scores = analysisRows.value
    .map(item => Number(item?.weightedScore ?? item?.score))
    .filter(value => Number.isFinite(value))
    .sort((a, b) => a - b)

  if (!scores.length) {
    return { l1: 0.2, l2: 0.4, l3: 0.6, l4: 0.8 }
  }

  const spread = scores[scores.length - 1] - scores[0]
  if (spread < 0.05) {
    return { l1: 0.2, l2: 0.4, l3: 0.6, l4: 0.8 }
  }

  const pick = ratio => {
    const idx = (scores.length - 1) * ratio
    const lower = Math.floor(idx)
    const upper = Math.ceil(idx)
    if (lower === upper) return scores[lower]
    const part = idx - lower
    return scores[lower] + (scores[upper] - scores[lower]) * part
  }

  return {
    l1: pick(0.2),
    l2: pick(0.4),
    l3: pick(0.6),
    l4: pick(0.8)
  }
})

const weightedTopRows = computed(() => {
  if (analysisType.value !== 'factors') return []

  return [...analysisRows.value]
    .sort((a, b) => Number(b?.weightedScore ?? b?.score ?? 0) - Number(a?.weightedScore ?? a?.score ?? 0))
    .slice(0, 8)
    .map((row, index) => ({
      ...row,
      rank: index + 1,
      displayScore: Number(row?.weightedScore ?? row?.score ?? 0).toFixed(3)
    }))
})

const weightedAverageScore = computed(() => {
  if (analysisType.value !== 'factors' || !analysisRows.value.length) return '0.000'
  const total = analysisRows.value.reduce((sum, row) => {
    return sum + Number(row?.weightedScore ?? row?.score ?? 0)
  }, 0)
  return (total / analysisRows.value.length).toFixed(3)
})

const weightedTopScore = computed(() => {
  if (analysisType.value !== 'factors' || !analysisRows.value.length) return '0.000'
  const max = Math.max(...analysisRows.value.map(row => Number(row?.weightedScore ?? row?.score ?? 0)))
  return Number(max || 0).toFixed(3)
})

function riskTagType(level) {
  if (!level) return 'info'
  if (level.includes('极高') || level.includes('高')) return 'danger'
  if (level.includes('中')) return 'warning'
  return 'success'
}

function priorityTagType(priority) {
  if (priority === '高') return 'danger'
  if (priority === '中') return 'warning'
  return 'success'
}

function layerTypeLabel(layerType) {
  if (layerType === 'elderly') return '老人'
  if (layerType === 'facility') return '设施'
  if (layerType === 'community') return '社区'
  if (layerType === 'hospital') return '医院'
  return layerType || '-'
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

function normalizeWeightMap(weights) {
  const entries = Object.entries(weights || {})
  const positiveSum = entries.reduce((sum, [, value]) => {
    const num = Number(value)
    return sum + (Number.isFinite(num) && num > 0 ? num : 0)
  }, 0)
  if (!positiveSum) return weights

  return entries.reduce((acc, [key, value]) => {
    const num = Number(value)
    acc[key] = Number.isFinite(num) && num > 0 ? Number((num / positiveSum).toFixed(4)) : 0
    return acc
  }, {})
}

function getActiveWeightPayload() {
  if (analysisType.value === 'risk-assessment') {
    return normalizeWeightMap(riskWeights.value)
  }
  if (analysisType.value === 'factors') {
    return normalizeWeightMap(factorWeights.value)
  }
  return null
}

function resetFactorWeights() {
  factorWeights.value = { ...defaultFactorWeights }
  if (!liveRecalc.value) {
    runSpatialAnalysis()
  }
}

function getWeightedLevel(row) {
  const explicitLevel = Number(row?.weightedLevel)
  if (Number.isInteger(explicitLevel) && explicitLevel >= 1 && explicitLevel <= 5) {
    return explicitLevel
  }

  const score = Number(row?.weightedScore ?? row?.score ?? 0)
  const { l1, l2, l3, l4 } = weightedScoreThresholds.value
  if (score <= l1) return 1
  if (score <= l2) return 2
  if (score <= l3) return 3
  if (score <= l4) return 4
  return 5
}

function weightedStyleColors(level) {
  if (level === 5) {
    return {
      strokeColor: '#ec3042',
      fillColor: 'rgba(236, 48, 66, 0.24)'
    }
  }
  if (level === 4) {
    return {
      strokeColor: '#f59e0b',
      fillColor: 'rgba(245, 158, 11, 0.24)'
    }
  }
  if (level === 3) {
    return {
      strokeColor: '#00d694',
      fillColor: 'rgba(0, 214, 148, 0.24)'
    }
  }
  if (level === 2) {
    return {
      strokeColor: '#00b2ff',
      fillColor: 'rgba(0, 178, 255, 0.24)'
    }
  }
  return {
    strokeColor: '#2054ff',
    fillColor: 'rgba(32, 84, 255, 0.24)'
  }
}

function clampWeight(value, fallback = 0) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  if (numeric <= 0) return 0
  if (numeric >= 1) return 1
  return numeric
}

function clampToRange(value, min, max) {
  if (!Number.isFinite(value)) return min
  if (value <= min) return min
  if (value >= max) return max
  return value
}

function appendRingToClipPath(ctx, ring, transform) {
  if (!Array.isArray(ring) || ring.length === 0 || !transform) return
  ring.forEach((coordinate, index) => {
    const x = Number(coordinate?.[0])
    const y = Number(coordinate?.[1])
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const px = transform[0] * x + transform[1] * y + transform[4]
    const py = transform[2] * x + transform[3] * y + transform[5]
    if (index === 0) {
      ctx.moveTo(px, py)
    } else {
      ctx.lineTo(px, py)
    }
  })
  ctx.closePath()
}

function appendGeometryToClipPath(ctx, geometry, transform) {
  if (!geometry || typeof geometry.getType !== 'function') return
  const type = geometry.getType()

  if (type === 'Polygon') {
    const polygonRings = geometry.getCoordinates()
    polygonRings.forEach(ring => appendRingToClipPath(ctx, ring, transform))
    return
  }

  if (type === 'MultiPolygon') {
    const multiPolygonRings = geometry.getCoordinates()
    multiPolygonRings.forEach(polygonRings => {
      polygonRings.forEach(ring => appendRingToClipPath(ctx, ring, transform))
    })
  }
}

function readGeometryFeatures(geometry, properties = {}) {
  if (!geometry) return []
  const featureCollection = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry, properties }]
  }

  try {
    return geojsonFormat.readFeatures(featureCollection, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    })
  } catch (error) {
    console.warn('read geometry feature failed:', error)
    return []
  }
}

function updateFactorMaskByRows(rows, boundaryMask = null) {
  const nextGeometries = []
  const nextExtent = createEmpty()

  const appendMaskGeometry = featureList => {
    featureList.forEach(feature => {
      const geometry = feature.getGeometry()
      if (!geometry || typeof geometry.getType !== 'function') return
      const geometryType = geometry.getType()
      if (geometryType !== 'Polygon' && geometryType !== 'MultiPolygon') return

      nextGeometries.push(geometry.clone())
      if (typeof geometry.getExtent === 'function') {
        extend(nextExtent, geometry.getExtent())
      }
    })
  }

  const maskGeometry = boundaryMask?.geometry || boundaryMask
  if (maskGeometry?.type) {
    appendMaskGeometry(readGeometryFeatures(maskGeometry, { scope: 'boundary-mask' }))
  }

  if (!nextGeometries.length) {
    rows.forEach(row => {
      appendMaskGeometry(readRowGeometryFeatures(row))
    })
  }

  factorMaskGeometries = nextGeometries
  factorMaskExtent = !isEmpty(nextExtent) ? nextExtent.slice(0) : null

  if (factorMaskExtent) {
    const [minX, minY, maxX, maxY] = factorMaskExtent
    const diagonal = Math.hypot(maxX - minX, maxY - minY)
    const adaptiveRadiusMeters = clampToRange(diagonal / 16, 1800, 5600)
    factorSurfaceRuntimeConfig.radiusMeters = adaptiveRadiusMeters
    factorSurfaceRuntimeConfig.blurMeters = clampToRange(adaptiveRadiusMeters * 1.65, 2600, 8600)
    return
  }

  factorSurfaceRuntimeConfig.radiusMeters = factorSurfaceMetricConfig.radiusMeters
  factorSurfaceRuntimeConfig.blurMeters = factorSurfaceMetricConfig.blurMeters
}

function syncFactorSurfaceKernelWithView() {
  const map = olMapRef.value
  if (!map || !factorSurfaceLayer) return
  const resolution = map.getView()?.getResolution()
  if (!Number.isFinite(resolution) || resolution <= 0) return

  const radius = Math.round(
    clampToRange(
      factorSurfaceRuntimeConfig.radiusMeters / resolution,
      factorSurfaceMetricConfig.minRadiusPx,
      factorSurfaceMetricConfig.maxRadiusPx
    )
  )
  const blur = Math.round(
    clampToRange(
      factorSurfaceRuntimeConfig.blurMeters / resolution,
      factorSurfaceMetricConfig.minBlurPx,
      factorSurfaceMetricConfig.maxBlurPx
    )
  )

  factorSurfaceLayer.setRadius(radius)
  factorSurfaceLayer.setBlur(blur)
}

function readRowGeometryFeatures(row) {
  if (!row?.geometry) return []
  const { geometry, ...properties } = row
  return readGeometryFeatures(geometry, properties)
}

function buildFactorSurfaceSamples(rows) {
  const samples = []
  rows.forEach(row => {
    const weightScore = clampWeight(row?.weightedScore ?? row?.score, 0)
    if (weightScore <= 0) return

    const geometryFeatures = readRowGeometryFeatures(row)
    geometryFeatures.forEach(feature => {
      const geometry = feature.getGeometry()
      if (!geometry || typeof geometry.getExtent !== 'function') return
      const extent = geometry.getExtent()
      if (!extent || isEmpty(extent)) return

      const center = getCenter(extent)
      const [minX, minY, maxX, maxY] = extent
      const width = Math.max(maxX - minX, 1)
      const height = Math.max(maxY - minY, 1)
      const shortSide = Math.min(width, height)
      const sampleStep = Math.max(180, Math.min(420, shortSide / 3))

      const pushSample = (coord, ratio = 1) => {
        if (typeof geometry.intersectsCoordinate === 'function' && !geometry.intersectsCoordinate(coord)) {
          return
        }
        const sample = new Feature({ geometry: new Point(coord) })
        sample.set('heatWeight', clampWeight(weightScore * ratio, 0.06))
        sample.set('regionName', row.name)
        sample.set('regionId', row.id)
        sample.set('weightedLevel', getWeightedLevel(row))
        samples.push(sample)
      }
      let generated = 0
      const maxPerRegion = 36
      for (let x = minX + sampleStep / 2; x < maxX && generated < maxPerRegion; x += sampleStep) {
        for (let y = minY + sampleStep / 2; y < maxY && generated < maxPerRegion; y += sampleStep) {
          const coord = [x, y]
          if (Math.abs(x - center[0]) < sampleStep * 0.2 && Math.abs(y - center[1]) < sampleStep * 0.2) {
            continue
          }
          if (typeof geometry.intersectsCoordinate === 'function' && !geometry.intersectsCoordinate(coord)) {
            continue
          }
          pushSample(coord, 0.95)
          generated += 1
        }
      }
      const ringRadius = Math.max(150, Math.min(640, shortSide * 0.38))
      for (let index = 0; index < 8; index += 1) {
        const angle = (Math.PI * 2 * index) / 8
        const coord = [
          center[0] + Math.cos(angle) * ringRadius,
          center[1] + Math.sin(angle) * ringRadius
        ]
        pushSample(coord, 0.82)
      }
    })
  })
  
  return samples
}

function renderFactorSurface(rows) {
  if (!factorSurfaceLayer) return
  const source = factorSurfaceLayer.getSource()
  source.clear()
  updateFactorMaskByRows(rows, boundaryMaskMeta.value)
  factorSurfaceLayer.setExtent(factorMaskExtent || undefined)

  const samples = buildFactorSurfaceSamples(rows)
  if (samples.length) {
    source.addFeatures(samples)
  }
  factorSurfaceLayer.setVisible(analysisType.value === 'factors' && samples.length > 0)
  syncFactorSurfaceKernelWithView()
}

function clearFactorSurface() {
  if (!factorSurfaceLayer) return
  factorSurfaceLayer.getSource().clear()
  factorSurfaceLayer.setExtent(undefined)
  factorSurfaceLayer.setVisible(false)
  factorMaskGeometries = []
  factorMaskExtent = null
  factorSurfaceRuntimeConfig.radiusMeters = factorSurfaceMetricConfig.radiusMeters
  factorSurfaceRuntimeConfig.blurMeters = factorSurfaceMetricConfig.blurMeters
}

function buildPointDetailItems(data) {
  if (!data || typeof data !== 'object') return []
  const items = [
    { label: '绫诲瀷', value: layerTypeLabel(data.layerType) },
    { label: '鍚嶇О', value: formatDetailValue(data.name || data.title) }
  ]

  const lng = data.lng ?? data.longitude
  const lat = data.lat ?? data.latitude
  if (lng != null && lat != null) {
    items.push({
      label: '鍧愭爣',
      value: Number(lng).toFixed(6) + ', ' + Number(lat).toFixed(6)
    })
  }

  const skipKeys = new Set([
    'geometry', 'geom', 'layerType', 'lng', 'lat', 'longitude', 'latitude', 'name', 'title'
  ])
  Object.entries(data).forEach(([key, value]) => {
    if (skipKeys.has(key)) return
    items.push({ label: key, value: formatDetailValue(value) })
  })
  return items
}

function setHoverCardPosition(pixel) {
  const viewport = olMapRef.value?.getViewport?.()
  const width = viewport?.clientWidth || 0
  const height = viewport?.clientHeight || 0
  const cardWidth = 360
  const cardHeight = 320
  hoverCardPosition.value = {
    x: Math.max(12, Math.min((pixel?.[0] || 0) + 18, Math.max(12, width - cardWidth - 12))),
    y: Math.max(12, Math.min((pixel?.[1] || 0) + 18, Math.max(12, height - cardHeight - 12)))
  }
}

function clearHoverInfoCard() {
  hoverInfoCard.value = null
}

function createHoverInfo({ eyebrow, title, badge, metrics = [], details = [] }) {
  return {
    eyebrow,
    title,
    badge,
    metrics: metrics
      .filter(item => item && item.value != null && item.value !== '')
      .map(item => ({ label: item.label, value: formatDetailValue(item.value) })),
    details: details
      .filter(item => item && item.value != null && item.value !== '')
      .map(item => ({ label: item.label, value: formatDetailValue(item.value) }))
  }
}

function buildPointHoverInfo(feature) {
  const props = feature?.getProperties?.() || {}
  delete props.geometry
  const title =
    props.name ||
    props.title ||
    props.elderly_name ||
    props.facility_name ||
    props.community_name ||
    props.hospital_name ||
    `${layerTypeLabel(props.layerType)}点位`

  const detailItems = buildPointDetailItems(props)
  return createHoverInfo({
    eyebrow: `${layerTypeLabel(props.layerType)}图层`,
    title,
    badge: props.risk_level || props.riskLevel || props.level || props.type || layerTypeLabel(props.layerType),
    metrics: [
      { label: '图层', value: layerTypeLabel(props.layerType) },
      { label: '状态', value: props.status },
      { label: '风险等级', value: props.risk_level || props.riskLevel },
      { label: '服务半径', value: props.service_radius != null ? `${props.service_radius} m` : null }
    ],
    details: detailItems.slice(2, 8)
  })
}

function buildAnalysisHoverInfo(feature) {
  const props = feature?.getProperties?.() || {}
  delete props.geometry
  delete props.defaultStyle
  const title = props.name || '分析区域'
  const metrics = []
  const details = [{ label: '区域ID', value: props.id }]

  if (analysisType.value === 'risk-assessment') {
    metrics.push(
      { label: '综合风险', value: props.score != null ? Number(props.score).toFixed(3) : null },
      { label: '风险等级', value: props.riskLevel },
      { label: '老人密度', value: props.metrics?.elderlyDensity ?? props.elderlyDensity },
      { label: '医疗可达', value: props.metrics?.hospitalAccessibility ?? props.hospitalAccessibility }
    )
    details.push(
      { label: '高风险事件', value: props.metrics?.highRiskEvents ?? props.highRiskEvents },
      { label: '告警频率', value: props.metrics?.alarmFrequency ?? props.alarmFrequency },
      { label: '社区服务', value: props.metrics?.communityService ?? props.communityService },
      { label: '交通便利', value: props.metrics?.trafficConvenience ?? props.trafficConvenience },
      { label: '家庭支持', value: props.metrics?.familySupport ?? props.familySupport }
    )
    return createHoverInfo({
      eyebrow: '风险分级',
      title,
      badge: props.riskLevel || '区域',
      metrics,
      details
    })
  }

  if (analysisType.value === 'factors') {
    const score = props.weightedScore ?? props.score
    metrics.push(
      { label: '综合评分', value: score != null ? Number(score).toFixed(3) : null },
      { label: '分级', value: `${getWeightedLevel(props)}级` },
      { label: '老人密度', value: props.factors?.elderlyDensity ?? props.elderlyDensity },
      { label: '医疗覆盖', value: props.factors?.hospitalCoverage ?? props.hospitalCoverage }
    )
    details.push(
      { label: '社区服务', value: props.factors?.communityService ?? props.communityService },
      { label: '告警密度', value: props.factors?.alarmDensity ?? props.alarmDensity },
      { label: '交通便利', value: props.factors?.trafficConvenience ?? props.trafficConvenience },
      { label: '家庭支持', value: props.factors?.familySupport ?? props.familySupport }
    )
    return createHoverInfo({
      eyebrow: '加权总和分析',
      title,
      badge: `${getWeightedLevel(props)}级`,
      metrics,
      details
    })
  }

  metrics.push(
    { label: '优先级', value: props.priority },
    { label: '短板数量', value: Array.isArray(props.shortage) ? props.shortage.length : 0 },
    { label: '老人密度', value: props.metrics?.elderlyDensity ?? props.elderlyDensity },
    { label: '医疗覆盖', value: props.metrics?.hospitalCoverage ?? props.hospitalCoverage }
  )
  details.push(
    { label: '短板项', value: Array.isArray(props.shortage) ? props.shortage.join('、') : props.shortage },
    { label: '社区服务', value: props.metrics?.communityService ?? props.communityService },
    { label: '告警密度', value: props.metrics?.alarmDensity ?? props.alarmDensity }
  )
  return createHoverInfo({
    eyebrow: '短板分析',
    title,
    badge: props.priority || '待研判',
    metrics,
    details
  })
}

function buildAnalysisDetailItems(feature) {
  const props = { ...(feature?.getProperties?.() || {}) }

  const items = [
    {
      label: '图层',
      value:
        analysisType.value === 'risk-assessment'
          ? '风险分级'
          : analysisType.value === 'factors'
            ? '多因子分析'
            : '短板分析'
    },
    { label: '区域', value: formatDetailValue(props.name) }
  ]

  if (props.id != null) {
    items.push({ label: '区域ID', value: formatDetailValue(props.id) })
  }

  const score = props.weightedScore ?? props.score
  if (score != null && Number.isFinite(Number(score))) {
    items.push({ label: '评分', value: Number(score).toFixed(3) })
  }
  if (props.riskLevel) {
    items.push({ label: '风险等级', value: formatDetailValue(props.riskLevel) })
  }

  return items
}

function pointStyle(feature) {
  const layerType = feature.get('layerType')
  let color = '#1976d2'
  let radius = 5
  if (layerType === 'elderly') {
    const isHighRisk = feature.get('risk_level') === '高' || feature.get('riskLevel') === '高'
    color = isHighRisk ? '#d32f2f' : '#1976d2'
    radius = isHighRisk ? 7 : 5
  } else if (layerType === 'facility') {
    color = '#388e3c'
    radius = 6
  } else if (layerType === 'community') {
    color = '#f57c00'
    radius = 5
  } else if (layerType === 'hospital') {
    color = '#7b1fa2'
    radius = 6
  }

  return new Style({
    image: new CircleStyle({
      radius,
      fill: new Fill({ color }),
      stroke: new Stroke({ color: '#ffffff', width: 1.5 })
    })
  })
}

function ensureLayers() {
  if (!olMapRef.value) return

  if (!pointLayer) {
    pointLayer = new VectorLayer({
      source: new VectorSource(),
      style: pointStyle,
      zIndex: 20
    })
    pointLayer.set('module', 'spatial-governance')
    pointLayer.set('name', 'base-points')
    olMapRef.value.addLayer(pointLayer)
  }

  if (!analysisLayer) {
    analysisLayer = new VectorLayer({
      source: new VectorSource(),
      zIndex: 25
    })
    analysisLayer.set('module', 'spatial-governance')
    analysisLayer.set('name', 'analysis-layer')
    olMapRef.value.addLayer(analysisLayer)
  }

  if (!factorSurfaceLayer) {
    factorSurfaceLayer = new HeatmapLayer({
      source: new VectorSource(),
      zIndex: 24,
      blur: 100,
      radius: 60,
      gradient: [
        'rgba(32, 84, 255, 0.98)',
        'rgba(0, 178, 255, 0.96)',
        'rgba(0, 214, 148, 0.95)',
        'rgba(255, 224, 23, 0.96)',
        'rgba(255, 140, 24, 0.98)',
        'rgba(236, 48, 66, 0.99)'
      ],
      weight: feature => {
        const weight = Number(feature.get('heatWeight') ?? feature.get('weight') ?? 0)
        if (!Number.isFinite(weight)) return 0
        if (weight <= 0) return 0
        if (weight >= 1) return 1
        return weight
      }
    })
    factorSurfaceLayer.set('module', 'spatial-governance')
    factorSurfaceLayer.set('name', 'factor-surface')
    factorSurfaceLayer.setVisible(false)
    olMapRef.value.addLayer(factorSurfaceLayer)
  }

  if (factorSurfaceLayer && !factorSurfacePreRenderHandler && !factorSurfacePostRenderHandler) {
    factorSurfacePreRenderHandler = event => {
      factorMaskClipped = false
      const ctx = event.context
      const transform = event?.frameState?.coordinateToPixelTransform
      const canClip2d = (
        ctx &&
        typeof ctx.save === 'function' &&
        typeof ctx.beginPath === 'function' &&
        typeof ctx.clip === 'function'
      )
      if (!canClip2d || !transform || !factorMaskGeometries.length) return

      ctx.save()
      ctx.beginPath()
      factorMaskGeometries.forEach(geometry => {
        appendGeometryToClipPath(ctx, geometry, transform)
      })
      try {
        ctx.clip('evenodd')
      } catch (_error) {
        ctx.clip()
      }
      factorMaskClipped = true
    }

    factorSurfacePostRenderHandler = event => {
      if (factorMaskClipped && event?.context && typeof event.context.restore === 'function') {
        event.context.restore()
      }
      factorMaskClipped = false
    }

    factorSurfaceLayer.on('prerender', factorSurfacePreRenderHandler)
    factorSurfaceLayer.on('postrender', factorSurfacePostRenderHandler)
  }

  syncFactorSurfaceKernelWithView()

  if (!queryHighlightLayer) {
    queryHighlightLayer = new VectorLayer({
      source: new VectorSource(),
      zIndex: 30
    })
    queryHighlightLayer.set('module', 'spatial-governance')
    queryHighlightLayer.set('name', 'query-highlight')
    olMapRef.value.addLayer(queryHighlightLayer)
  }

  if (!drawSource) {
    drawSource = new VectorSource()
    drawLayer = new VectorLayer({
      source: drawSource,
      style: new Style({
        fill: new Fill({ color: 'rgba(255, 235, 59, 0.2)' }),
        stroke: new Stroke({ color: '#f59e0b', width: 2 }),
        image: new CircleStyle({ radius: 4, fill: new Fill({ color: '#f59e0b' }) })
      }),
      zIndex: 40
    })
    drawLayer.set('module', 'spatial-governance')
    drawLayer.set('name', 'draw-layer')
    olMapRef.value.addLayer(drawLayer)
  }
}

function clearInteractions() {
  const map = olMapRef.value
  if (!map) return
  if (drawInteraction) map.removeInteraction(drawInteraction)
  if (modifyInteraction) map.removeInteraction(modifyInteraction)
  if (snapInteraction) map.removeInteraction(snapInteraction)
  drawInteraction = null
  modifyInteraction = null
  snapInteraction = null
}

function startDrawing() {
  const map = olMapRef.value
  if (!map || !drawSource) return
  clearInteractions()
  if (drawMode.value === 'none') return

  let drawType = drawMode.value
  let geometryFunction
  if (drawMode.value === 'rectangle') {
    drawType = 'Circle'
    geometryFunction = createBox()
  }

  drawInteraction = new Draw({
    source: drawSource,
    type: drawType,
    geometryFunction
  })
  modifyInteraction = new Modify({ source: drawSource })
  snapInteraction = new Snap({ source: drawSource })

  map.addInteraction(drawInteraction)
  map.addInteraction(modifyInteraction)
  map.addInteraction(snapInteraction)
}

function clearDrawing() {
  clearInteractions()
  drawMode.value = 'none'
  if (drawSource) drawSource.clear()
}

function fitToLayer(source) {
  const map = olMapRef.value
  if (!map || !source) return
  const features = source.getFeatures()
  if (!features.length) return
  const extent = createEmpty()
  features.forEach(feature => {
    const geometry = feature.getGeometry()
    if (geometry && typeof geometry.getExtent === 'function') {
      extend(extent, geometry.getExtent())
    }
  })
  if (!isEmpty(extent)) {
    map.getView().fit(extent, { padding: [40, 40, 40, 40], maxZoom: 15, duration: 350 })
  }
}

function fitToExtent(extent) {
  const map = olMapRef.value
  if (!map || !Array.isArray(extent) || isEmpty(extent)) return
  map.getView().fit(extent, { padding: [40, 40, 40, 40], maxZoom: 15, duration: 350 })
}

function renderBasePoints() {
  if (!pointLayer) return
  const source = pointLayer.getSource()
  source.clear()

  const features = []
  activeMapLayers.value.forEach(layerType => {
    const rows = mapData.value[layerType] || []
    rows.forEach(item => {
      const lng = item.lng ?? item.longitude
      const lat = item.lat ?? item.latitude
      if (lng == null || lat == null) return
      const { geometry: _ignoreGeometry, ...itemProps } = item || {}
      const feature = new Feature({
        geometry: new Point(olProj.fromLonLat([Number(lng), Number(lat)]))
      })
      feature.setProperties({
        ...itemProps,
        layerType
      })
      features.push(feature)
    })
  })

  source.addFeatures(features)
}

async function fetchMapData() {
  try {
    const [localResponse, supermapResponse] = await Promise.all([
      spatialApi.getSpatialData(),
      fetchSuperMapData()
    ])

    const localPayload = localResponse?.data || {}
    const supermapPayload = supermapResponse || {}

    const normalizeRows = rows => {
      if (!Array.isArray(rows)) return []
      return rows
        .map(item => {
          const pointGeometry = item?.geometry
          const geometryLng = pointGeometry?.type === 'Point' ? pointGeometry.coordinates?.[0] : null
          const geometryLat = pointGeometry?.type === 'Point' ? pointGeometry.coordinates?.[1] : null
          return {
            ...item,
            lng: item?.lng ?? geometryLng,
            lat: item?.lat ?? geometryLat
          }
        })
        .filter(item => item?.lng != null && item?.lat != null)
    }

    const mergeData = (localData, supermapData) => {
      return [...normalizeRows(localData), ...normalizeRows(supermapData)]
    }

    mapData.value = {
      elderly: mergeData(localPayload.elderly, supermapPayload.elderly),
      facility: mergeData(localPayload.facilities, supermapPayload.facilities),
      community: mergeData(localPayload.communities, supermapPayload.communities),
      hospital: mergeData(localPayload.hospitals, supermapPayload.hospitals)
    }

    if (localResponse?.meta?.boundaryMask) {
      boundaryMaskMeta.value = localResponse.meta.boundaryMask
      if (analysisType.value === 'factors') {
        updateFactorMaskByRows(analysisRows.value, boundaryMaskMeta.value)
        if (factorSurfaceLayer) {
          factorSurfaceLayer.setExtent(factorMaskExtent || undefined)
        }
      }
    }

    renderBasePoints()
  } catch (error) {
    console.error('fetch map data failed:', error)
    ElMessage.error('鍔犺浇绌洪棿鏁版嵁鍥惧眰澶辫触')
  }
}

async function fetchSuperMapData() {
  const result = {
    elderly: [],
    facility: [],
    community: [],
    hospital: []
  }

  const datasetMap = {
    elderly: 'elderly',
    facility: 'facilities',
    community: 'communities',
    hospital: 'hospitals'
  }

  try {
    for (const [key, datasetName] of Object.entries(datasetMap)) {
      try {
        const response = await supermapApi.queryFeatures('data-elderly_care', datasetName)
        const geojson = convertSuperMapToGeoJSON(response)
        result[key] = geojson.features.map(feature => ({
          ...feature.properties,
          geometry: feature.geometry,
          lng: feature.geometry?.type === 'Point' ? feature.geometry.coordinates?.[0] : null,
          lat: feature.geometry?.type === 'Point' ? feature.geometry.coordinates?.[1] : null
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

async function queryByGeometry() {
  if (!drawSource || drawSource.getFeatures().length === 0) {
    ElMessage.warning('璇峰厛缁樺埗鏌ヨ鍖哄煙')
    return
  }

  queryLoading.value = true
  try {
    const feature = drawSource.getFeatures()[drawSource.getFeatures().length - 1]
    const geometry = feature.getGeometry()
    const requestGeojson = new GeoJSON({
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    }).writeGeometryObject(geometry)

    const response = await api.post('/map/spatial-query', {
      geometry: requestGeojson,
      layers: activeMapLayers.value
    })

    queryResults.value = Array.isArray(response) ? response : []
    sideTab.value = 'query'
    ElMessage.success(`空间查询完成，返回 ${queryResults.value.length} 条记录`)
  } catch (error) {
    console.error('query by geometry failed:', error)
    ElMessage.error('绌洪棿鏌ヨ澶辫触')
  } finally {
    queryLoading.value = false
  }
}

async function queryAllData() {
  queryLoading.value = true
  try {
    const rows = []
    activeMapLayers.value.forEach(layerType => {
      const dataset = mapData.value[layerType] || []
      dataset.forEach(item => {
        rows.push({
          ...item,
          layer: layerType,
          type: layerType
        })
      })
    })
    queryResults.value = rows
    sideTab.value = 'query'
    ElMessage.success(`全量查询完成，返回 ${rows.length} 条记录`)
  } finally {
    queryLoading.value = false
  }
}

function handleQueryRowClick(row) {
  const map = olMapRef.value
  if (!map || row.lng == null || row.lat == null) return
  const coordinate = olProj.fromLonLat([Number(row.lng), Number(row.lat)])
  map.getView().animate({ center: coordinate, zoom: 15, duration: 300 })

  if (!queryHighlightLayer) return
  const source = queryHighlightLayer.getSource()
  source.clear()
  const marker = new Feature({ geometry: new Point(coordinate) })
  marker.setStyle(new Style({
    image: new CircleStyle({
      radius: 10,
      fill: new Fill({ color: '#fb8c00' }),
      stroke: new Stroke({ color: '#ffffff', width: 2 })
    })
  }))
  source.addFeature(marker)
}

function readAnalysisFeatures(rows) {
  const allFeatures = []
  rows.forEach(row => {
    const features = readRowGeometryFeatures(row)
    features.forEach(feature => {
      const style = buildAnalysisStyle(row)
      feature.setStyle(style)
      feature.set('defaultStyle', style)
      allFeatures.push(feature)
    })
  })
  return allFeatures
}

function buildAnalysisStyle(row) {
  let fillColor = 'rgba(25, 118, 210, 0.20)'
  let strokeColor = '#1976d2'
  let labelText = row.name || ''
  if (analysisType.value === 'risk-assessment') {
    strokeColor = row.riskColor || '#ef5350'
    fillColor = `${strokeColor}55`
  } else if (analysisType.value === 'factors') {
    const level = getWeightedLevel(row)
    const weightedColors = weightedStyleColors(level)
    strokeColor = `${weightedColors.strokeColor}88`
    fillColor = weightedColors.fillColor
    labelText = ''
  } else {
    if (row.priority === '高') {
      strokeColor = '#d32f2f'
      fillColor = 'rgba(211, 47, 47, 0.30)'
    } else if (row.priority === '中') {
      strokeColor = '#f57c00'
      fillColor = 'rgba(245, 124, 0, 0.28)'
    } else {
      strokeColor = '#388e3c'
      fillColor = 'rgba(56, 142, 60, 0.24)'
    }
  }
  return new Style({
    fill: new Fill({ color: fillColor }),
    stroke: new Stroke({ color: strokeColor, width: 2 }),
    text: new Text({
      text: labelText,
      fill: new Fill({ color: '#263238' }),
      font: '12px sans-serif',
      offsetY: 12
    })
  })
}

async function runSpatialAnalysis(options = {}) {
  const { silent = false } = options
  
  if (!silent && analysisRows.value.length > 0 && baselineAnalysisRows.value.length === 0) {
    const currentWeights = getActiveWeightPayload()
    if (currentWeights) {
      ElMessage.warning('请先点击保存基线，再调整权重进行重算。')
      return
    }
  }
  
  analysisLoading.value = true
  try {
    let response
    if (analysisType.value === 'risk-assessment') {
      response = await spatialApi.getRiskAssessment(getActiveWeightPayload())
    } else if (analysisType.value === 'factors') {
      response = await spatialApi.getFactors(getActiveWeightPayload())
    } else {
      response = await spatialApi.getShortageAnalysis()
    }
    analysisData.value = response?.data || null
    analysisMeta.value = response?.meta || null
    if (analysisMeta.value?.boundaryMask) {
      boundaryMaskMeta.value = analysisMeta.value.boundaryMask
    }
    renderAnalysisLayer()
    sideTab.value = sideTab.value === 'compare' ? 'compare' : 'grading'
    if (!silent) {
      ElMessage.success('空间分析完成。')
    }
  } catch (error) {
    console.error('run spatial analysis failed:', error)
    if (!silent) {
      ElMessage.error('绌洪棿鍒嗘瀽澶辫触')
    }
  } finally {
    analysisLoading.value = false
  }
}

function renderAnalysisLayer() {
  if (!analysisLayer) return
  const analysisSource = analysisLayer.getSource()
  analysisSource.clear()

  const features = readAnalysisFeatures(analysisRows.value)
  analysisSource.addFeatures(features)

  if (analysisType.value === 'factors') {
    clearFactorSurface() 
    return
  }

  clearFactorSurface()
  fitToLayer(analysisSource)
}

function handleAnalysisRowClick(row) {
  if (!analysisLayer || !row) return
  const source = analysisLayer.getSource()
  const targetKey = String(row.id ?? row.name ?? '')
  source.getFeatures().forEach(feature => {
    feature.setStyle(feature.get('defaultStyle'))
    const featureKey = String(feature.get('id') ?? feature.get('name') ?? '')
    if (featureKey === targetKey || feature.get('name') === row.name) {
      const baseStyle = feature.get('defaultStyle')
      feature.setStyle(new Style({
        fill: new Fill({ color: 'rgba(255, 235, 59, 0.35)' }),
        stroke: new Stroke({ color: '#f59e0b', width: 3 }),
        text: baseStyle?.getText() || undefined
      }))
      const geometry = feature.getGeometry()
      if (geometry && typeof geometry.getExtent === 'function' && olMapRef.value) {
        olMapRef.value.getView().fit(geometry.getExtent(), {
          padding: [40, 40, 40, 40],
          duration: 300
        })
      }
    }
  })
}

function saveAsBaseline() {
  baselineAnalysisRows.value = analysisRows.value.map(item => JSON.parse(JSON.stringify(item)))
  sideTab.value = 'compare'
  ElMessage.success('空间分析结果已保存为基线。')
}

function clearBaseline() {
  baselineAnalysisRows.value = []
  if (sideTab.value === 'compare') {
    sideTab.value = 'grading'
  }
}

function handleComparisonRowClick(row) {
  if (!row) return
  handleAnalysisRowClick({ name: row.name })
}

function onMapReady(map) {
  if (olMapRef.value && mapClickHandler) {
    olMapRef.value.un('singleclick', mapClickHandler)
  }
  if (olMapRef.value && mapHoverHandler) {
    olMapRef.value.un('pointermove', mapHoverHandler)
  }
  if (olMapRef.value && resolutionChangeHandler) {
    olMapRef.value.getView()?.un('change:resolution', resolutionChangeHandler)
  }
  olMapRef.value = map
  const viewport = map.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
  }
  ensureLayers()

  resolutionChangeHandler = () => {
    syncFactorSurfaceKernelWithView()
  }
  map.getView()?.on('change:resolution', resolutionChangeHandler)

  if (analysisType.value === 'factors' && analysisRows.value.length) {
    updateFactorMaskByRows(analysisRows.value, boundaryMaskMeta.value)
  }
  syncFactorSurfaceKernelWithView()

  mapHoverHandler = event => {
    if (event.dragging) return
    let hasFeature = false
    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (layer === drawLayer || layer === queryHighlightLayer || layer === factorSurfaceLayer) {
        return false
      }
      if (layer === pointLayer || layer === analysisLayer) {
        hasFeature = true
        return true
      }
      return false
    })

    if (viewport) {
      viewport.style.cursor = hasFeature ? 'pointer' : ''
    }
  }

  mapClickHandler = event => {
    let hitFeature = null
    let hitLayer = null
    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (layer === drawLayer || layer === queryHighlightLayer || layer === factorSurfaceLayer) {
        return false
      }
      if (layer === pointLayer || layer === analysisLayer) {
        hitFeature = feature
        hitLayer = layer
        return true
      }
      return false
    })

    if (!hitFeature || !hitLayer) {
      mapBaseLayerRef.value?.clearHighlight?.()
      hoverInfoCard.value = null
      return event
    }

    mapBaseLayerRef.value?.highlightFeature?.(hitFeature, {
      color: hitLayer === pointLayer ? '#3b82f6' : '#f59e0b',
      fillColor: hitLayer === pointLayer ? 'rgba(59, 130, 246, 0.14)' : 'rgba(245, 158, 11, 0.16)'
    })

    hoverInfoCard.value = null
    selectedPointDetailItems.value = hitLayer === pointLayer
      ? buildPointDetailItems({ ...hitFeature.getProperties() })
      : buildAnalysisDetailItems(hitFeature)
    pointDetailVisible.value = selectedPointDetailItems.value.length > 0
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
  renderBasePoints()
}

function scheduleLiveAnalysis() {
  if (!liveRecalc.value) return
  if (!['risk-assessment', 'factors'].includes(analysisType.value)) return
  if (analysisLoading.value) return

  if (analysisRows.value.length > 0 && baselineAnalysisRows.value.length === 0) {
    const currentWeights = getActiveWeightPayload()
    if (currentWeights) {
      ElMessage.warning('请先点击保存基线，再调整权重进行重算。')
      return
    }
  }

  if (liveAnalyzeTimer) {
    clearTimeout(liveAnalyzeTimer)
  }
  liveAnalyzeTimer = setTimeout(() => {
    runSpatialAnalysis({ silent: true })
  }, 350)
}

watch(activeMapLayers, () => {
  renderBasePoints()
}, { deep: true })

watch(analysisType, () => {
  analysisData.value = null
  analysisMeta.value = null
  baselineAnalysisRows.value = []
  if (analysisLayer) {
    analysisLayer.getSource().clear()
  }
  clearFactorSurface()
  if (sideTab.value !== 'query') {
    sideTab.value = 'grading'
  }
  scheduleLiveAnalysis()
})

watch(
  [riskWeights, factorWeights],
  () => {
    scheduleLiveAnalysis()
  },
  { deep: true }
)

watch(liveRecalc, (enabled) => {
  if (enabled) {
    scheduleLiveAnalysis()
  }
})

onMounted(async () => {
  await fetchMapData()
  await runSpatialAnalysis()
})

onUnmounted(() => {
  clearInteractions()
  if (liveAnalyzeTimer) {
    clearTimeout(liveAnalyzeTimer)
    liveAnalyzeTimer = null
  }
  if (olMapRef.value && mapClickHandler) {
    olMapRef.value.un('singleclick', mapClickHandler)
  }
  if (olMapRef.value && mapHoverHandler) {
    olMapRef.value.un('pointermove', mapHoverHandler)
  }
  const viewport = olMapRef.value?.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
    mapLeaveHandler = null
  }
  if (olMapRef.value && resolutionChangeHandler) {
    olMapRef.value.getView()?.un('change:resolution', resolutionChangeHandler)
    resolutionChangeHandler = null
  }
  if (factorSurfaceLayer && factorSurfacePreRenderHandler) {
    factorSurfaceLayer.un('prerender', factorSurfacePreRenderHandler)
    factorSurfacePreRenderHandler = null
  }
  if (factorSurfaceLayer && factorSurfacePostRenderHandler) {
    factorSurfaceLayer.un('postrender', factorSurfacePostRenderHandler)
    factorSurfacePostRenderHandler = null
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

.side-wrap {
  padding: 12px;
}

.layer-checks {
  margin-right: 2px;
}

.weight-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 320px;
  overflow: auto;
}

.weight-row {
  display: grid;
  grid-template-columns: 68px 1fr 42px;
  gap: 8px;
  align-items: center;
}

.weight-label {
  font-size: 12px;
  color: #4b5563;
}

.weight-value {
  text-align: right;
  font-size: 12px;
  color: #6b7280;
  font-family: var(--font-number);
}

.footer-stats {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}

.stat-label {
  font-size: 12px;
  color: var(--gis-text-muted);
}

.stat-value {
  margin-top: 4px;
  font-size: 18px;
  font-weight: 600;
  color: var(--gis-text-primary);
  font-family: var(--font-number);
}

.weighted-overlay {
  position: absolute;
  top: 14px;
  z-index: 9;
  width: 280px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(23, 31, 44, 0.82);
  box-shadow: 0 10px 24px rgba(14, 21, 33, 0.35);
  color: #e6edf8;
  backdrop-filter: blur(4px);
}

.weighted-overlay--left {
  left: 14px;
}

.weighted-overlay--right {
  right: 14px;
  width: 245px;
}

.weighted-overlay__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 6px;
}

.weighted-overlay__header h3 {
  margin: 0;
  color: #8fe3c0;
  font-size: 24px;
  font-weight: 500;
  letter-spacing: 1px;
}

.weighted-overlay__header span {
  font-size: 12px;
  color: rgba(235, 242, 255, 0.76);
}

.weighted-overlay__header--right h3 {
  color: #f7d28b;
  font-size: 16px;
  font-weight: 600;
}

.weighted-overlay__desc {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: rgba(232, 242, 255, 0.9);
}

.weighted-slider-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.weighted-slider-row {
  display: grid;
  grid-template-columns: 82px 1fr 42px;
  align-items: center;
  gap: 6px;
}

.weighted-slider-row__label {
  font-size: 12px;
  color: rgba(226, 236, 248, 0.95);
}

.weighted-slider-row__value {
  text-align: right;
  font-size: 12px;
  color: #8ecdf9;
  font-family: var(--font-number);
}

.weighted-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}

.weighted-summary {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.weighted-summary__item {
  border-radius: 8px;
  padding: 8px;
  background: rgba(140, 160, 185, 0.14);
}

.weighted-summary__item label {
  display: block;
  font-size: 11px;
  color: rgba(227, 239, 255, 0.78);
}

.weighted-summary__item strong {
  display: block;
  margin-top: 4px;
  color: #fbfdff;
  font-family: var(--font-number);
  font-size: 16px;
  font-weight: 600;
}

.weighted-rank-list {
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.weighted-rank-item {
  display: grid;
  grid-template-columns: 24px 1fr 52px;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: background 0.18s ease;
}

.weighted-rank-item:hover {
  background: rgba(255, 255, 255, 0.15);
}

.weighted-rank-item__index {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: rgba(255, 194, 84, 0.24);
  color: #ffd48b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  font-family: var(--font-number);
}

.weighted-rank-item__name {
  font-size: 12px;
  color: #f1f6ff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.weighted-rank-item__score {
  text-align: right;
  color: #8fe3c0;
  font-size: 12px;
  font-family: var(--font-number);
}

.weighted-legend {
  position: absolute;
  right: 18px;
  bottom: 18px;
  z-index: 9;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.2);
}

.weighted-legend__title {
  font-size: 12px;
  color: #1f2937;
  margin-bottom: 6px;
  font-weight: 600;
}

.weighted-legend__items {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.weighted-legend__item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #374151;
}

.weighted-legend__swatch {
  width: 14px;
  height: 10px;
  border-radius: 2px;
  border: 1px solid rgba(15, 23, 42, 0.15);
}

@media (max-width: 1279px) {
  .weighted-overlay {
    width: 250px;
  }

  .weighted-overlay--right {
    width: 220px;
  }
}

@media (max-width: 1024px) {
  .weighted-overlay {
    display: none;
  }
}

.weighted-overlay,
.weighted-legend {
  border: 1px solid rgba(188, 210, 242, 0.82) !important;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 248, 255, 0.94)) !important;
  color: var(--gis-text-primary) !important;
  box-shadow: 0 16px 32px rgba(101, 154, 223, 0.12) !important;
}

.weighted-overlay__header h3,
.weighted-overlay__header--right h3,
.weighted-summary__item strong,
.weighted-rank-item__name,
.weighted-rank-item__score,
.weighted-legend__title,
.weighted-legend__item {
  color: var(--gis-text-primary) !important;
}

.weighted-overlay__header span,
.weighted-overlay__desc,
.weighted-slider-row__label,
.weighted-slider-row__value,
.weighted-summary__item label {
  color: var(--gis-text-muted) !important;
}

.weighted-summary__item,
.weighted-rank-item {
  background: rgba(247, 251, 255, 0.9) !important;
}

.weighted-rank-item__index {
  background: rgba(90, 168, 255, 0.16) !important;
  color: var(--gis-accent-strong) !important;
}
</style>

