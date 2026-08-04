<template>
  <div class="dashboard-page">
    <PageHeader />
    <main class="dashboard-main">
      <AnalysisMapShell
        title="空间治理"
        :show-header="false"
        :show-module-nav="false"
        :default-tools-open="false"
        :default-side-collapsed="true"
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
      <ToolbarActionButton size="small" icon="history" :disabled="analysisType !== 'risk-assessment' || !analysisRows.length" @click="saveToRiskHistory">保存历史</ToolbarActionButton>
      <ToolbarActionButton size="small" icon="compare" :disabled="!baselineAnalysisRows.length" @click="clearBaseline">清除对比</ToolbarActionButton>
      <el-popover v-if="analysisType === 'shortage-analysis'" trigger="click" placement="bottom" :width="360">
        <template #reference>
          <ToolbarActionButton size="small" icon="sliders">阈值配置</ToolbarActionButton>
        </template>
        <div class="threshold-panel">
          <div class="threshold-panel-header">
            <span class="threshold-panel-title">短缺分析阈值配置</span>
            <el-button size="mini" @click="resetShortageThresholds">重置</el-button>
          </div>
          <div class="threshold-row">
            <span class="threshold-label">老人/医院(P75)</span>
            <el-input-number v-model="shortageThresholdConfig.elderlyPerHospitalP75" :min="0" :max="1000" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">老人/医院(P90)</span>
            <el-input-number v-model="shortageThresholdConfig.elderlyPerHospitalP90" :min="0" :max="2000" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">老人/社区(P75)</span>
            <el-input-number v-model="shortageThresholdConfig.elderlyPerCommunityP75" :min="0" :max="1000" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">老人/社区(P90)</span>
            <el-input-number v-model="shortageThresholdConfig.elderlyPerCommunityP90" :min="0" :max="2000" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">告警率(P75)</span>
            <el-input-number v-model="shortageThresholdConfig.alarmRateP75" :min="0" :max="1" :step="0.01" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">告警率(P90)</span>
            <el-input-number v-model="shortageThresholdConfig.alarmRateP90" :min="0" :max="1" :step="0.01" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">路网密度(P25)</span>
            <el-input-number v-model="shortageThresholdConfig.roadDensityP25" :min="0" :max="10" :step="0.1" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">老人密度(P75)</span>
            <el-input-number v-model="shortageThresholdConfig.elderlyDensityP75" :min="0" :max="500" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">老人密度(P90)</span>
            <el-input-number v-model="shortageThresholdConfig.elderlyDensityP90" :min="0" :max="1000" size="small" />
          </div>
          <div class="threshold-row">
            <span class="threshold-label">家庭支持(P25)</span>
            <el-input-number v-model="shortageThresholdConfig.familySupportP25" :min="0" :max="1" :step="0.01" size="small" />
          </div>
        </div>
      </el-popover>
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
          :closable="isCardPinned"
          @close="closeHoverCard"
          @position-update="handleCardPositionUpdate"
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
              <el-table-column type="expand">
                <template #default="{ row }">
                  <div v-if="row.detailedShortage && row.detailedShortage.length" class="shortage-detail-panel">
                    <div v-for="(item, index) in row.detailedShortage" :key="index" class="shortage-detail-item">
                      <div class="shortage-detail-header">
                        <el-tag :type="item.severity === '严重' ? 'danger' : 'warning'" size="small">
                          {{ item.severity }}
                        </el-tag>
                        <span class="shortage-detail-type">{{ item.type }}</span>
                      </div>
                      <p class="shortage-detail-desc">{{ item.description }}</p>
                      <div class="shortage-detail-rec">
                        <span class="shortage-detail-rec-icon">💡</span>
                        <span>{{ item.recommendation }}</span>
                      </div>
                    </div>
                  </div>
                  <div v-else class="shortage-detail-empty">暂无详细信息</div>
                </template>
              </el-table-column>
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
              <el-table-column label="短板数量" width="70">
                <template #default="{ row }">
                  {{ Array.isArray(row.shortage) ? row.shortage.length : 0 }}
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="对比分析" name="compare">
            <el-alert
              v-if="!baselineAnalysisRows.length && !riskHistory.length"
              type="info"
              :closable="false"
              title="请先点击保存基线，再调整权重进行重算。"
            />
            
            <div v-if="riskHistory.length" class="history-panel">
              <div class="history-panel-header">
                <span class="history-panel-title">📊 历史记录对比</span>
              </div>
              <div class="history-list">
                <div
                  v-for="(item, index) in riskHistory"
                  :key="item.id"
                  class="history-item"
                  :class="{ 'history-item--selected': selectedHistoryIndex === index }"
                  @click="loadFromRiskHistory(index)"
                >
                  <span class="history-item__time">{{ item.timestamp }}</span>
                  <span class="history-item__count">{{ item.data.length }}个区域</span>
                  <el-icon v-if="selectedHistoryIndex === index" class="history-item__check">
                    <Check />
                  </el-icon>
                </div>
              </div>
            </div>
            
            <el-table
              v-if="baselineAnalysisRows.length"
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
        chart-type="bar"
      />
    </template>
  </AnalysisMapShell>
    </main>

  </div>
</template>
<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Check } from '@element-plus/icons-vue'
import * as olProj from 'ol/proj'
import VectorLayer from 'ol/layer/Vector'
import HeatmapLayer from 'ol/layer/Heatmap'
import VectorSource from 'ol/source/Vector'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Polygon from 'ol/geom/Polygon'
import MultiPolygon from 'ol/geom/MultiPolygon'
import { Circle as CircleStyle, Fill, Stroke, Style, Text, Icon } from 'ol/style'
import Draw, { createBox } from 'ol/interaction/Draw'
import Modify from 'ol/interaction/Modify'
import Snap from 'ol/interaction/Snap'
import GeoJSON from 'ol/format/GeoJSON'
import { createEmpty, extend, getCenter, isEmpty } from 'ol/extent'
import AnalysisMapShell from '@/components/layout/AnalysisMapShell.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import MapBaseLayer from '@/components/map/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/map/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/ui/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ui/ToolbarActionButton.vue'
import api, { spatialApi } from '@/api'

const geojsonFormat = new GeoJSON()

const baseMap = ref('standard')
const sideTab = ref('query')
const drawMode = ref('none')
const analysisType = ref('risk-assessment')
const activeMapLayers = ref(['elderly', 'facility', 'community', 'hospital', 'alarm', 'boundary'])

const mapLayerChips = computed(() => [
  { key: 'elderly', label: '老年人', color: '#1976d2', iconPath: '<circle cx="12" cy="8" r="5"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>' },
  { key: 'facility', label: '设施', color: '#4be0b5', iconPath: '<path d="M3 21V5h2v16H3zm4-16v16h2V5H7zm4-2h2v18h-2V3zm4 2v16h2V5h-2zm4-2h2v18h-2V3z"/>' },
  { key: 'community', label: '社区', color: '#ffb85c', iconPath: '<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="16" r="4"/>' },
  { key: 'hospital', label: '医院', color: '#ff7f7f', iconPath: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>' },
  { key: 'alarm', label: '告警', color: '#ef4444', iconPath: '<path d="M12 2C8.13 2 5 5.13 5 9v7l-2 2v1h18v-1l-2-2V9c0-3.87-3.13-7-7-7zm0 19c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2z"/>' },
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

  if (key === 'boundary') {
    renderBoundaryLayer()
  }
}

const liveRecalc = ref(false)
const shortageThresholdConfig = ref({
  elderlyPerHospitalP75: 100,
  elderlyPerHospitalP90: 180,
  elderlyPerCommunityP75: 350,
  elderlyPerCommunityP90: 600,
  alarmRateP75: 0.18,
  alarmRateP90: 0.28,
  highRiskRatioP75: 0.4,
  highRiskRatioP90: 0.6,
  roadDensityP25: 1.2,
  roadDensityP10: 0.6,
  familySupportP25: 0.35,
  familySupportP10: 0.2,
  elderlyDensityP75: 120,
  elderlyDensityP90: 180
})
const showThresholdConfig = ref(false)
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
  hospital: [],
  alarm: [],
  boundaries: []
})
const queryResults = ref([])
const analysisData = ref(null)
const analysisMeta = ref(null)
const boundaryMaskMeta = ref(null)
const baselineAnalysisRows = ref([])
const riskHistory = ref([])
const selectedHistoryIndex = ref(-1)
const queryDetailVisible = ref(false)
const selectedQueryDetailItems = ref([])
const queryResultListVisible = ref(false)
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

function backToList() {
  queryDetailVisible.value = false
  queryResultListVisible.value = true
}

function showQueryDetail(item) {
  selectedQueryDetailItems.value = buildQueryDetailItems(item)
  queryDetailVisible.value = true
  queryResultListVisible.value = false
}

const queryLoading = ref(false)
const analysisLoading = ref(false)
const iserverAnalyzing = ref(false)

let pointLayer = null
let analysisLayer = null
let factorSurfaceLayer = null
let boundaryLayer = null
let queryHighlightLayer = null
let drawLayer = null
const drawFeatureCountRef = ref(0)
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

const drawnFeatureCount = computed(() => drawFeatureCountRef.value)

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
  if (layerType === 'alarm') return '告警'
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

function resetShortageThresholds() {
  shortageThresholdConfig.value = {
    elderlyPerHospitalP75: 100,
    elderlyPerHospitalP90: 180,
    elderlyPerCommunityP75: 350,
    elderlyPerCommunityP90: 600,
    alarmRateP75: 0.18,
    alarmRateP90: 0.28,
    highRiskRatioP75: 0.4,
    highRiskRatioP90: 0.6,
    roadDensityP25: 1.2,
    roadDensityP10: 0.6,
    familySupportP25: 0.35,
    familySupportP10: 0.2,
    elderlyDensityP75: 120,
    elderlyDensityP90: 180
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

function inferLayerType(data) {
  if (!data || typeof data !== 'object') return data.layerType
  const hasElderlyFields = data.phone || data.alarm_level || data.elderly_name
  const hasFacilityFields = data.facility_type || data.facility_name || (data.type && data.type !== 'elderly')
  const hasHospitalFields = data.hospital_name || data.beds || data.department
  const hasCommunityFields = data.community_name || data.community_code
  const hasAlarmFields = data.trigger_time || data.triggerTime || data.alarmLevel || (data.type && data.level && !data.phone)
  
  if (hasAlarmFields) return 'alarm'
  if (hasElderlyFields) return 'elderly'
  if (hasHospitalFields) return 'hospital'
  if (hasCommunityFields) return 'community'
  if (hasFacilityFields) return 'facility'
  return data.layerType
}

function buildPointDetailItems(data) {
  if (!data || typeof data !== 'object') return []
  const actualLayerType = inferLayerType(data)
  const items = [
    { label: '类型', value: layerTypeLabel(actualLayerType) },
    { label: '名称', value: formatDetailValue(data.name || data.title) }
  ]

  const lng = data.lng ?? data.longitude
  const lat = data.lat ?? data.latitude
  if (lng != null && lat != null) {
    items.push({
      label: '坐标',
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
  const actualLayerType = inferLayerType(props)
  const title =
    props.name ||
    props.title ||
    props.elderly_name ||
    props.facility_name ||
    props.community_name ||
    props.hospital_name ||
    `${layerTypeLabel(actualLayerType)}点位`

  const detailItems = buildPointDetailItems(props)

  if (actualLayerType === 'alarm') {
    return createHoverInfo({
      eyebrow: '告警事件',
      title,
      badge: props.alarmLevel || props.level || props.type || '告警',
      metrics: [
        { label: '告警类型', value: props.type },
        { label: '告警等级', value: props.alarmLevel || props.level },
        { label: '触发时间', value: props.triggerTime || props.trigger_time },
        { label: '状态', value: props.status }
      ],
      details: detailItems.slice(2, 8)
    })
  }

  return createHoverInfo({
    eyebrow: `${layerTypeLabel(actualLayerType)}图层`,
    title,
    badge: props.risk_level || props.riskLevel || props.level || props.type || layerTypeLabel(actualLayerType),
    metrics: [
      { label: '图层', value: layerTypeLabel(actualLayerType) },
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
  
  if (Array.isArray(props.detailedShortage) && props.detailedShortage.length) {
    props.detailedShortage.forEach((item, index) => {
      details.push(
        { label: `短板${index + 1}类型`, value: item.type },
        { label: `短板${index + 1}严重度`, value: item.severity },
        { label: `短板${index + 1}描述`, value: item.description },
        { label: `短板${index + 1}建议`, value: item.recommendation }
      )
    })
  }
  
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

const pointStyleCache = new Map()

function buildIconSvg(layerType, feature) {
  const props = feature.getProperties() || {}
  
  const iconDefs = {
    elderly: {
      baseColor: '#1976d2',
      icons: {
        default: '<circle cx="12" cy="8" r="5"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>',
        high: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        medium: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>',
        low: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l5.59-5.59L17 8l-7 7z"/>'
      }
    },
    draw: {
      baseColor: '#f59e0b',
      icons: {
        default: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'
      }
    },
    highlight: {
      baseColor: '#fb8c00',
      icons: {
        default: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>'
      }
    },
    facility: {
      baseColor: '#388e3c',
      icons: {
        default: '<path d="M3 21V5h2v16H3zm4-16v16h2V5H7zm4-2h2v18h-2V3zm4 2v16h2V5h-2zm4-2h2v18h-2V3z"/>',
        nursing: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>',
        dayCare: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        rehabilitation: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l6.59-6.59L19 8l-8 8z"/>'
      }
    },
    community: {
      baseColor: '#f57c00',
      icons: {
        default: '<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="16" r="4"/>',
        center: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17l-4-4 1.41-1.41L11 14.17l6.59-6.59L19 8l-8 8z"/>',
        station: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>'
      }
    },
    hospital: {
      baseColor: '#7b1fa2',
      icons: {
        default: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 14l-5-5 1.41-1.41L12 14.17l6.59-6.59L20 8l-8 8z"/>',
        clinic: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        pharmacy: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/>'
      }
    },
    alarm: {
      baseColor: '#ef4444',
      icons: {
        default: '<path d="M12 2C8.13 2 5 5.13 5 9v7l-2 2v1h18v-1l-2-2V9c0-3.87-3.13-7-7-7zm0 19c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2z"/>',
        high: '<path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>',
        medium: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
        low: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>'
      }
    }
  }

  const def = iconDefs[layerType] || iconDefs.elderly
  let iconType = 'default'
  let color = def.baseColor

  if (layerType === 'elderly') {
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
  } else if (layerType === 'facility') {
    const facilityType = String(props.type || props.facility_type || props.facilityType || '').toLowerCase()
    if (facilityType.includes('养老') || facilityType.includes('nursing')) {
      iconType = 'nursing'
    } else if (facilityType.includes('日间') || facilityType.includes('day')) {
      iconType = 'dayCare'
    } else if (facilityType.includes('康复') || facilityType.includes('rehab')) {
      iconType = 'rehabilitation'
    }
  } else if (layerType === 'community') {
    const communityType = String(props.type || props.community_type || '').toLowerCase()
    if (communityType.includes('中心') || communityType.includes('center')) {
      iconType = 'center'
    } else if (communityType.includes('站') || communityType.includes('station')) {
      iconType = 'station'
    }
  } else if (layerType === 'hospital') {
    const hospitalType = String(props.type || props.hospital_type || '').toLowerCase()
    if (hospitalType.includes('诊所') || hospitalType.includes('clinic')) {
      iconType = 'clinic'
    } else if (hospitalType.includes('药房') || hospitalType.includes('pharmacy')) {
      iconType = 'pharmacy'
    }
  } else if (layerType === 'alarm') {
    const alarmLevel = String(props.alarmLevel || props.level || '').toLowerCase()
    if (alarmLevel.includes('高') || alarmLevel.includes('high') || alarmLevel.includes('critical') || alarmLevel.includes('red')) {
      iconType = 'high'
      color = '#b71c1c'
    } else if (alarmLevel.includes('中') || alarmLevel.includes('medium') || alarmLevel.includes('orange')) {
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
  return {
    src: 'data:image/svg+xml,' + encodeURIComponent(svg),
    color,
    iconType
  }
}

function pointStyle(feature) {
  const layerType = feature.get('layerType')
  
  const { src, color, iconType } = buildIconSvg(layerType, feature)
  const cacheKey = `${layerType}:${iconType}:${color}`
  
  if (!pointStyleCache.has(cacheKey)) {
    pointStyleCache.set(cacheKey, new Style({
      image: new Icon({
        src,
        width: 28,
        height: 28,
        anchor: [0.5, 0.5]
      })
    }))
  }
  
  return pointStyleCache.get(cacheKey)
}

function getSpatialIconStyle(layerType) {
  const dummyFeature = new Feature()
  const { src, color, iconType } = buildIconSvg(layerType, dummyFeature)
  const cacheKey = `${layerType}:${iconType}:${color}`
  
  if (!pointStyleCache.has(cacheKey)) {
    pointStyleCache.set(cacheKey, new Style({
      image: new Icon({
        src,
        width: 28,
        height: 28,
        anchor: [0.5, 0.5]
      })
    }))
  }
  
  return pointStyleCache.get(cacheKey)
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
      zIndex: 15
    })
    boundaryLayer.set('module', 'spatial-governance')
    boundaryLayer.set('name', 'boundary-layer')
    olMapRef.value.addLayer(boundaryLayer)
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
    drawFeatureCountRef.value = 0
    drawLayer = new VectorLayer({
      source: drawSource,
      style: feature => {
        const geometry = feature.getGeometry()
        const type = geometry?.getType?.()
        if (type === 'Point' || type === 'MultiPoint') {
          return getSpatialIconStyle('draw')
        }
        return new Style({
          fill: new Fill({ color: 'rgba(255, 235, 59, 0.2)' }),
          stroke: new Stroke({ color: '#f59e0b', width: 2 })
        })
      },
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

  // 先停用所有交互，防止残留的 pointer 事件继续响应
  if (drawInteraction) drawInteraction.setActive(false)
  if (modifyInteraction) modifyInteraction.setActive(false)
  if (snapInteraction) snapInteraction.setActive(false)

  // 从地图交互集合中移除
  if (drawInteraction) map.removeInteraction(drawInteraction)
  if (modifyInteraction) map.removeInteraction(modifyInteraction)
  if (snapInteraction) map.removeInteraction(snapInteraction)

  drawInteraction = null
  modifyInteraction = null
  snapInteraction = null

  // 清除 Snap 交互残留的 overlay（蓝色吸附点残留问题）
  const overlays = map.getOverlays?.()
  if (overlays) {
    const overlaysToRemove = []
    overlays.forEach(overlay => {
      // Snap 交互会添加一个 overlay 用于显示吸附提示点
      const el = overlay.getElement?.()
      if (el && el.classList && el.classList.contains('ol-snap')) {
        overlaysToRemove.push(overlay)
      }
    })
    overlaysToRemove.forEach(o => map.removeOverlay(o))
  }

  // 清除绘制交互残留的鼠标光标样式
  const viewport = map.getViewport?.()
  if (viewport) viewport.style.cursor = ''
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

  drawInteraction.on('drawend', async () => {
    drawFeatureCountRef.value = drawSource.getFeatures().length
    await queryByGeometry()
  })

  map.addInteraction(drawInteraction)
  map.addInteraction(modifyInteraction)
  map.addInteraction(snapInteraction)
}

function clearDrawing() {
  clearInteractions()
  drawMode.value = 'none'
  if (drawSource) {
    drawSource.clear()
    drawFeatureCountRef.value = 0
  }

  if (queryHighlightLayer) {
    queryHighlightLayer.getSource().clear()
  }

  if (analysisLayer) {
    analysisLayer.setVisible(true)
  }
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

function renderBoundaryLayer() {
  if (!boundaryLayer) return
  const source = boundaryLayer.getSource()
  source.clear()

  const isBoundaryActive = activeMapLayers.value.includes('boundary')
  boundaryLayer.setVisible(isBoundaryActive)

  if (!isBoundaryActive) return

  const boundaries = mapData.value.boundaries || []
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
        layerType: 'boundary'
      })
      source.addFeature(feature)
    }
  })
}

function renderBasePoints() {
  if (!pointLayer) return
  const source = pointLayer.getSource()
  source.clear()

  const features = []
  activeMapLayers.value.forEach(layerType => {
    if (layerType === 'boundary') return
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
    const localResponse = await spatialApi.getSpatialData()

    const localPayload = localResponse?.data || {}
    const localData = localPayload.data || {}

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

    mapData.value = {
      elderly: normalizeRows(localData.elderly),
      facility: normalizeRows(localData.facilities),
      community: normalizeRows(localData.communities),
      hospital: normalizeRows(localData.hospitals),
      alarm: normalizeRows(localData.alarms),
      boundaries: localData.boundaries || []
    }

      if (localPayload.meta?.boundaryMask) {
        boundaryMaskMeta.value = localPayload.meta.boundaryMask
        if (analysisType.value === 'factors') {
          updateFactorMaskByRows(analysisRows.value, boundaryMaskMeta.value)
          if (factorSurfaceLayer) {
            factorSurfaceLayer.setExtent(factorMaskExtent || undefined)
          }
        }
      }

    renderBasePoints()
    renderBoundaryLayer()
  } catch (error) {
    console.error('fetch map data failed:', error)
    ElMessage.error('加载地图数据失败')
  }
}

async function queryByGeometry() {
  if (!drawSource || drawSource.getFeatures().length === 0) {
    ElMessage.warning('请先绘制查询区域')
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

    if (analysisLayer && queryResults.value.length > 0) {
      analysisLayer.setVisible(false)
    }

    renderQueryResultsOnMap(queryResults.value)

    if (queryResults.value.length > 0) {
      queryResultListVisible.value = true
    } else {
      ElMessage.info('查询区域内没有找到数据')
    }
  } catch (error) {
    console.error('query by geometry failed:', error)
    ElMessage.error('空间查询失败')
  } finally {
    queryLoading.value = false
  }
}

function renderQueryResultsOnMap(rows) {
  if (!queryHighlightLayer) return
  const source = queryHighlightLayer.getSource()
  source.clear()

  if (!Array.isArray(rows) || !rows.length) return

  const features = []
  rows.forEach(row => {
    let lng = row.lng ?? row.longitude
    let lat = row.lat ?? row.latitude

    // 兼容后端返回的 geojson 几何字段
    if ((lng == null || lat == null) && row.geojson) {
      const coords = row.geojson?.type === 'Point' ? row.geojson.coordinates : null
      if (Array.isArray(coords) && coords.length >= 2) {
        lng = coords[0]
        lat = coords[1]
      }
    }
    if (lng == null || lat == null) return

    const layerType = row.layer || row.layerType || 'highlight'
    const feature = new Feature({
      geometry: new Point(olProj.fromLonLat([Number(lng), Number(lat)]))
    })
    feature.setProperties({ ...row, layerType })
    feature.setStyle(getSpatialIconStyle(layerType))
    features.push(feature)
  })

  source.addFeatures(features)

  // 自动适配视野，展示全部查询结果
  if (features.length > 0 && olMapRef.value) {
    const extent = createEmpty()
    features.forEach(f => {
      const geom = f.getGeometry()
      if (geom && typeof geom.getExtent === 'function') {
        extend(extent, geom.getExtent())
      }
    })
    if (!isEmpty(extent)) {
      olMapRef.value.getView().fit(extent, {
        padding: [60, 60, 60, 60],
        maxZoom: 16,
        duration: 350
      })
    }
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

    if (analysisLayer && queryResults.value.length > 0) {
      analysisLayer.setVisible(false)
    }

    renderQueryResultsOnMap(rows)
    ElMessage.success(`全量查询完成，返回 ${rows.length} 条记录`)
  } finally {
    queryLoading.value = false
  }
}

function buildQueryDetailItems(row) {
  if (!row || typeof row !== 'object') return []
  const items = [
    { label: '区域类型', value: layerTypeLabel(row.layerType || row.layer) },
    { label: '名称', value: formatDetailValue(row.name || row.title) }
  ]

  const lng = row.lng ?? row.longitude
  const lat = row.lat ?? row.latitude
  if (lng != null && lat != null) {
    items.push({
      label: '坐标',
      value: Number(lng).toFixed(6) + ', ' + Number(lat).toFixed(6)
    })
  }

  const skipKeys = new Set([
    'geometry', 'geom', 'layerType', 'lng', 'lat', 'longitude', 'latitude', 'name', 'title', 'layer', 'type'
  ])
  Object.entries(row).forEach(([key, value]) => {
    if (skipKeys.has(key)) return
    items.push({ label: key, value: formatDetailValue(value) })
  })
  return items
}

function handleQueryRowClick(row) {
  const map = olMapRef.value
  if (!map || row.lng == null || row.lat == null) return
  const coordinate = olProj.fromLonLat([Number(row.lng), Number(row.lat)])
  map.getView().animate({ center: coordinate, zoom: 15, duration: 300 })

  // 不再清空查询结果图层，仅平移定位到对应点位
  selectedQueryDetailItems.value = buildQueryDetailItems(row)
  queryDetailVisible.value = selectedQueryDetailItems.value.length > 0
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
    if (!silent) {
      ElMessage.info('正在执行空间分析...')
    }

    let response
    if (analysisType.value === 'risk-assessment') {
      response = await spatialApi.getRiskAssessment(getActiveWeightPayload())
    } else if (analysisType.value === 'factors') {
      response = await spatialApi.getFactors(getActiveWeightPayload())
    } else {
      response = await spatialApi.getShortageAnalysis(shortageThresholdConfig.value)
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
      ElMessage.error('空间分析失败')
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
    renderFactorSurface(analysisRows.value)
    fitToLayer(analysisSource)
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

function saveToRiskHistory() {
  if (analysisType.value !== 'risk-assessment' || !analysisRows.value.length) {
    ElMessage.warning('请先执行风险评估分析')
    return
  }
  
  const historyItem = {
    id: Date.now(),
    timestamp: new Date().toLocaleString('zh-CN'),
    data: analysisRows.value.map(item => JSON.parse(JSON.stringify(item))),
    weights: getActiveWeightPayload(),
    analysisType: analysisType.value
  }
  
  riskHistory.value.unshift(historyItem)
  if (riskHistory.value.length > 10) {
    riskHistory.value = riskHistory.value.slice(0, 10)
  }
  
  ElMessage.success('分析结果已保存到历史记录')
}

function loadFromRiskHistory(index) {
  if (index < 0 || index >= riskHistory.value.length) return
  
  const historyItem = riskHistory.value[index]
  analysisData.value = historyItem.data
  selectedHistoryIndex.value = index
  
  renderAnalysisLayer()
  sideTab.value = 'compare'
  ElMessage.success('已加载历史分析结果')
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

  renderBasePoints()
  renderBoundaryLayer()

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
    
    let hitFeature = null
    let hitLayer = null

    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (layer === drawLayer || layer === queryHighlightLayer || layer === factorSurfaceLayer) {
        return false
      }
      if (layer === pointLayer) {
        hitFeature = feature
        hitLayer = layer
        return true
      }
      return false
    })

    if (!hitFeature) {
      map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
        if (layer === drawLayer || layer === queryHighlightLayer || layer === factorSurfaceLayer) {
          return false
        }
        if (layer === analysisLayer) {
          hitFeature = feature
          hitLayer = layer
          return true
        }
        return false
      })
    }

    if (!hitFeature || !hitLayer) {
      mapBaseLayerRef.value?.clearHighlight?.()
      if (!isCardPinned.value) {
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
        color: hitLayer === pointLayer ? '#3b82f6' : '#f59e0b',
        fillColor: hitLayer === pointLayer ? 'rgba(59, 130, 246, 0.14)' : 'rgba(245, 158, 11, 0.16)'
      })

      hoverCardPosition.value = {
        x: event.pixel[0] + 16,
        y: event.pixel[1] - 8
      }

      if (hitLayer === pointLayer) {
        hoverInfoCard.value = buildPointHoverInfo(hitFeature)
      } else {
        hoverInfoCard.value = buildAnalysisHoverInfo(hitFeature)
      }
    }
  }

  mapClickHandler = event => {
    let hitFeature = null
    let hitLayer = null

    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (layer === drawLayer || layer === queryHighlightLayer || layer === factorSurfaceLayer) {
        return false
      }
      if (layer === pointLayer) {
        hitFeature = feature
        hitLayer = layer
        return true
      }
      return false
    })

    if (!hitFeature) {
      map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
        if (layer === drawLayer || layer === queryHighlightLayer || layer === factorSurfaceLayer) {
          return false
        }
        if (layer === analysisLayer) {
          hitFeature = feature
          hitLayer = layer
          return true
        }
        return false
      })
    }

    if (!hitFeature || !hitLayer) {
      mapBaseLayerRef.value?.clearHighlight?.()
      isCardPinned.value = false
      hoverInfoCard.value = null
      return event
    }

    isCardPinned.value = true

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

    mapBaseLayerRef.value?.highlightFeature?.(hitFeature, {
      color: hitLayer === pointLayer ? '#3b82f6' : '#f59e0b',
      fillColor: hitLayer === pointLayer ? 'rgba(59, 130, 246, 0.14)' : 'rgba(245, 158, 11, 0.16)'
    })

    const viewport = map.getViewport?.()
    const viewportWidth = viewport?.clientWidth || 0
    const viewportHeight = viewport?.clientHeight || 0
    const cardWidth = 340
    const cardHeight = 280

    const rawX = event.pixel[0] + 16
    const rawY = event.pixel[1] - 8

    hoverCardPosition.value = {
      x: Math.max(12, Math.min(rawX, viewportWidth - cardWidth - 12)),
      y: Math.max(12, Math.min(rawY, viewportHeight - cardHeight - 12))
    }

    if (hitLayer === pointLayer) {
      hoverInfoCard.value = buildPointHoverInfo(hitFeature)
    } else {
      hoverInfoCard.value = buildAnalysisHoverInfo(hitFeature)
    }
    return event
  }

  map.on('pointermove', mapHoverHandler)
  map.on('singleclick', mapClickHandler)
  mapLeaveHandler = () => {
    if (viewport) viewport.style.cursor = ''
    if (!isCardPinned.value) {
      hoverInfoCard.value = null
    }
    mapBaseLayerRef.value?.clearHighlight?.()
  }
  if (viewport) {
    viewport.addEventListener('pointerleave', mapLeaveHandler)
  }
  renderBasePoints()
  renderBoundaryLayer()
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
  renderBoundaryLayer()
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

watch(shortageThresholdConfig, () => {
  if (liveRecalc.value && analysisType.value === 'shortage-analysis') {
    scheduleLiveAnalysis()
  }
}, { deep: true })

function handleEscapeKey(e) {
  if (e.key === 'Escape') {
    hoverInfoCard.value = null
    isCardPinned.value = false
  }
}

onMounted(async () => {
  await fetchMapData()
  window.addEventListener('keydown', handleEscapeKey)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscapeKey)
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
  z-index: 32;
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

.weighted-legend {
  position: absolute;
  right: 18px;
  bottom: 18px;
  z-index: 33;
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
.weighted-summary__item strong,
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

.weighted-summary__item {
  background: rgba(247, 251, 255, 0.9) !important;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.detail-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  padding: 20px;
}

.detail-modal {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 249, 255, 0.95));
  border-radius: 20px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  box-shadow: 0 18px 42px rgba(91, 137, 206, 0.18);
  backdrop-filter: blur(14px);
  width: 100%;
  max-width: 420px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: modalSlideIn 0.25s ease-out;
}

.detail-modal--large {
  max-width: 520px;
}

@keyframes modalSlideIn {
  from {
    opacity: 0;
    transform: translateY(-20px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.detail-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
}

.detail-modal__title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 18px;
  font-weight: 600;
  color: #1e293b;
}

.detail-modal__icon {
  font-size: 20px;
}

.detail-modal__close {
  background: rgba(239, 91, 104, 0.12);
  border: 1px solid rgba(239, 91, 104, 0.2);
  border-radius: 999px;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.detail-modal__close:hover {
  background: rgba(239, 91, 104, 0.2);
  border-color: rgba(239, 91, 104, 0.3);
}

.detail-modal__close-icon {
  font-size: 20px;
  color: #ef5b68;
  line-height: 1;
}

.detail-modal__body {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
}

.detail-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-grid__row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  background: #ffffff;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  transition: box-shadow 0.2s ease;
}

.detail-grid__row:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.detail-grid__label {
  font-size: 12px;
  color: #64748b;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.detail-grid__value {
  font-size: 14px;
  color: #1e293b;
  font-weight: 500;
  word-break: break-all;
  line-height: 1.5;
}

.detail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px;
  gap: 10px;
}

.detail-empty__icon {
  font-size: 48px;
  opacity: 0.5;
}

.detail-empty__text {
  font-size: 14px;
  color: #94a3b8;
}

.detail-modal__footer {
  padding: 16px 22px;
  background: #ffffff;
  border-top: 1px solid #e2e8f0;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.detail-modal__btn {
  padding: 10px 24px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  border: none;
  transition: all 0.2s ease;
}

.detail-modal__btn--primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #ffffff;
}

.detail-modal__btn--primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.detail-modal__btn--secondary {
  background: #f1f5f9;
  color: #64748b;
}

.detail-modal__btn--secondary:hover {
  background: #e2e8f0;
}

.detail-modal__header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-modal__back {
  background: rgba(59, 130, 246, 0.12);
  border: 1px solid rgba(59, 130, 246, 0.2);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 13px;
  color: #3b82f6;
  cursor: pointer;
  transition: all 0.2s ease;
}

.detail-modal__back:hover {
  background: rgba(59, 130, 246, 0.2);
  border-color: rgba(59, 130, 246, 0.3);
}

.detail-modal__count {
  font-size: 13px;
  font-weight: 400;
  opacity: 0.85;
}

.query-result-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.query-result-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: #ffffff;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  transition: all 0.2s ease;
}

.query-result-item:hover {
  border-color: #667eea;
  background: #f8fafc;
  transform: translateX(4px);
  box-shadow: 0 2px 8px rgba(102, 126, 234, 0.15);
}

.query-result-item__index {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  flex-shrink: 0;
}

.query-result-item__content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.query-result-item__name {
  font-size: 14px;
  color: #1e293b;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.query-result-item__type {
  font-size: 12px;
  color: #64748b;
}

.query-result-item__arrow {
  font-size: 20px;
  color: #cbd5e1;
  transition: color 0.2s ease;
}

.query-result-item:hover .query-result-item__arrow {
  color: #667eea;
}

.shortage-detail-panel {
  padding: 12px 0;
}

.shortage-detail-item {
  padding: 10px 12px;
  background: #f8fafc;
  border-radius: 8px;
  margin-bottom: 8px;
  border-left: 3px solid #667eea;
}

.shortage-detail-item:last-child {
  margin-bottom: 0;
}

.shortage-detail-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.shortage-detail-type {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}

.shortage-detail-desc {
  margin: 0 0 8px;
  font-size: 12px;
  color: #64748b;
  line-height: 1.5;
}

.shortage-detail-rec {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12px;
  color: #059669;
  line-height: 1.5;
  background: rgba(5, 150, 105, 0.08);
  padding: 8px;
  border-radius: 6px;
}

.shortage-detail-rec-icon {
  font-size: 14px;
  flex-shrink: 0;
}

.shortage-detail-empty {
  padding: 20px;
  text-align: center;
  color: #94a3b8;
  font-size: 13px;
}

.history-panel {
  margin-bottom: 16px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}

.history-panel-header {
  padding: 10px 12px;
  border-bottom: 1px solid #e2e8f0;
}

.history-panel-title {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}

.history-list {
  padding: 8px;
  max-height: 180px;
  overflow-y: auto;
}

.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  margin-bottom: 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s ease;
  background: #ffffff;
}

.history-item:hover {
  background: #f0f9ff;
}

.history-item--selected {
  background: #dbeafe;
  border: 1px solid #3b82f6;
}

.history-item__time {
  font-size: 12px;
  color: #374151;
}

.history-item__count {
  font-size: 11px;
  color: #6b7280;
  padding: 2px 6px;
  background: rgba(107, 114, 128, 0.1);
  border-radius: 4px;
}

.history-item__check {
  color: #3b82f6;
  font-size: 14px;
}

.threshold-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}

.threshold-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.threshold-panel-title {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}

.threshold-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.threshold-label {
  font-size: 12px;
  color: #4b5563;
  min-width: 100px;
}

.threshold-row :deep(.el-input-number) {
  width: 120px;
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

