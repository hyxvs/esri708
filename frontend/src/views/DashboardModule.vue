<template>
  <div class="dashboard-page">
    <header class="dashboard-header">
      <div class="header-left">
        <h1>养老服务治理平台</h1>
        <nav class="main-nav">
          <router-link to="/dashboard" class="nav-item nav-item--primary">
            <span class="nav-item__icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="7" height="7" rx="1"/>
                <rect x="14" y="3" width="7" height="7" rx="1"/>
                <rect x="3" y="14" width="7" height="7" rx="1"/>
                <rect x="14" y="14" width="7" height="7" rx="1"/>
              </svg>
            </span>
            <span class="nav-item__text">综合驾驶舱</span>
          </router-link>
          <router-link to="/spatial-governance" class="nav-item">空间治理</router-link>
          <router-link to="/prediction-warning" class="nav-item">预测预警</router-link>
          <router-link to="/emergency-response" class="nav-item">应急响应</router-link>
          <router-link to="/service-coverage" class="nav-item">服务覆盖</router-link>
          <router-link to="/admin" class="nav-item">后台管理</router-link>
        </nav>
      </div>
      <div class="header-right">
        <span class="clock">{{ currentTime }}</span>
        <el-dropdown @command="handleCommand">
          <span class="user-chip">{{ authStore.user && authStore.user.name ? authStore.user.name : '管理员' }}</span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </header>

    <main class="dashboard-main">
      <AnalysisMapShell
        title="综合驾驶舱"
        :show-header="false"
        :show-bottom-footer="true"
        left-panel-width="360px"
        right-panel-width="360px"
        min-map-height="640px"
        export-file-prefix="dashboard"
      >
        <template #toolbar>
          <el-select v-model="baseMap" size="small" style="width: 130px;">
            <el-option label="标准底图" value="standard" />
            <el-option label="卫星影像" value="satellite" />
            <el-option label="深色底图" value="dark" />
          </el-select>

          <el-radio-group v-model="timeWindow" size="small">
            <el-radio-button value="24h">近24h</el-radio-button>
            <el-radio-button value="7d">近7d</el-radio-button>
            <el-radio-button value="30d">近30d</el-radio-button>
          </el-radio-group>

          <el-select v-model="drawMode" size="small" style="width: 110px;" @change="onDrawModeChange">
            <el-option label="不绘制" value="none" />
            <el-option label="矩形" value="rectangle" />
            <el-option label="多边形" value="Polygon" />
          </el-select>

          <ToolbarActionButton size="small" icon="filter" :disabled="!hasDrawGeometry" @click="applySpatialFilter">
            应用空间筛选
          </ToolbarActionButton>
          <ToolbarActionButton size="small" icon="clear" :disabled="!spatialFilterGeometry" @click="clearSpatialFilter">
            清除筛选
          </ToolbarActionButton>

          <ToolbarActionButton size="small" :icon="playbackRunning ? 'stop' : 'playback'" :type="playbackRunning ? 'danger' : 'warning'" @click="togglePlayback">
            {{ playbackRunning ? '停止回放' : '告警回放' }}
          </ToolbarActionButton>

          <ToolbarActionButton size="small" icon="refresh" type="primary" :loading="refreshing" @click="manualRefresh">
            刷新数据
          </ToolbarActionButton>
          <ToolbarActionButton size="small" icon="layer" @click="layerManagerVisible = true">
            图层管理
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
              @close="clearHoverCard"
            />
            <div class="map-topbar">
              <div class="map-title-group">
                <span class="map-title-label">养老地图</span>
                <strong>智慧养老态势总览</strong>
              </div>
              <div class="map-chip-row">
                <button
                  v-for="chip in mapLayerChips"
                  :key="chip.key"
                  type="button"
                  class="map-chip"
                  :class="{ 'map-chip--active': chip.visible }"
                  @click="toggleLayerVisibility(chip.key)"
                >
                  <span class="map-chip__dot" :style="{ background: chip.color }"></span>
                  <span>{{ chip.label }}</span>
                </button>
              </div>
            </div>
            <div class="map-badge">
              <span>时间窗口: {{ timeWindowLabel }}</span>
              <span>{{ spatialFilterGeometry ? '空间筛选已生效' : '全域动态监测' }}</span>
              <span v-if="playbackRunning">回放中 {{ playbackIndex + 1 }}/{{ playbackRows.length }}</span>
            </div>
            <div class="timeline-strip">
              <div class="timeline-row">
                <span class="timeline-label">时间范围</span>
                <el-slider
                  v-model="timeWindowStep"
                  :min="0"
                  :max="2"
                  :step="1"
                  :show-tooltip="false"
                  :marks="timeWindowMarks"
                  @change="handleTimeWindowStepChange"
                />
              </div>
              <div class="timeline-row">
                <span class="timeline-label">告警回放进度</span>
                <el-slider
                  v-model="playbackScrubber"
                  :min="0"
                  :max="playbackMax"
                  :step="1"
                  :show-tooltip="false"
                  :disabled="playbackMax === 0"
                  @input="handlePlaybackScrub"
                />
                <span class="timeline-indicator">{{ playbackIndicator }}</span>
              </div>
            </div>
          </div>
        </template>

        <template #side>
          <div class="side-wrap dashboard-column">
            <section class="section-card ops-section-card">
              <div class="section-header">
                <h3 class="section-title">联动态势</h3>
                <span class="section-subtitle">实时</span>
              </div>
              <div class="demand-card-grid">
                <article
                  v-for="item in demandCards"
                  :key="item.label"
                  class="demand-card clickable"
                  :style="{ '--accent': item.color }"
                  @click="item.action && item.action()"
                >
                  <span class="demand-card__label">{{ item.label }}</span>
                  <strong class="demand-card__value">{{ formatCount(item.value) }}</strong>
                  <span class="demand-card__note">{{ item.note }}</span>
                </article>
              </div>
            </section>

            <section class="section-card ops-section-card">
              <div class="section-header">
                <h3 class="section-title">重点区域热度</h3>
                <span class="section-subtitle">Top {{ riskRankingRows.length }}</span>
              </div>
              <div class="ranking-list">
                <button
                  v-for="item in riskRankingRows"
                  :key="item.name"
                  type="button"
                  class="ranking-row"
                  @click="handleRiskRegionClick(item)"
                >
                  <span class="ranking-row__name">{{ item.name }}</span>
                  <span class="ranking-row__bar">
                    <i :style="{ width: `${item.percent}%` }"></i>
                  </span>
                  <strong class="ranking-row__value">{{ item.percent }}%</strong>
                </button>
              </div>
            </section>

            <section class="section-card ops-section-card">
              <div class="section-header">
                <h3 class="section-title">运行健康度</h3>
                <span class="section-subtitle">模型综合</span>
              </div>
              <div class="health-card">
                <el-progress
                  type="circle"
                  :percentage="Math.round(operationsHealth)"
                  :stroke-width="10"
                  :width="132"
                  color="#37d7ff"
                >
                  <template #default>
                    <div class="health-card__inner">
                      <strong>{{ operationsHealth.toFixed(1) }}%</strong>
                      <span>健康度</span>
                    </div>
                  </template>
                </el-progress>
                <div class="health-card__stars">
                  <span
                    v-for="star in 5"
                    :key="star"
                    :class="{ 'is-active': star <= healthStars }"
                  >
                    ★
                  </span>
                </div>
              </div>
            </section>

            <section class="section-card ops-section-card ops-section-card--grow">
              <div class="section-header">
                <h3 class="section-title">态势面板</h3>
                <span class="section-subtitle">地图联动</span>
              </div>

              <el-tabs v-model="activeSideTab">
                <el-tab-pane label="告警记录" name="alarms">
                  <el-table
                    :data="recentAlarmRows"
                    size="small"
                    max-height="460"
                    @row-click="handleAlarmRowClick"
                  >
                    <el-table-column prop="type" label="告警类型" width="120" />
                    <el-table-column prop="level" label="等级" width="90" />
                    <el-table-column prop="status" label="状态" width="90" />
                    <el-table-column prop="elderly_name" label="老人姓名" min-width="110" />
                    <el-table-column prop="trigger_time" label="时间" min-width="120">
                      <template #default="{ row }">
                        {{ formatTime(row.trigger_time) }}
                      </template>
                    </el-table-column>
                  </el-table>
                </el-tab-pane>

                <el-tab-pane label="风险区域" name="risk">
                  <el-table
                    :data="riskRegions"
                    size="small"
                    max-height="460"
                    @row-click="handleRiskRegionClick"
                  >
                    <el-table-column prop="name" label="区域名称" min-width="130" />
                    <el-table-column prop="riskLevel" label="风险等级" width="95">
                      <template #default="{ row }">
                        <el-tag :type="riskTagType(row.riskLevel)" size="small">{{ row.riskLevel }}</el-tag>
                      </template>
                    </el-table-column>
                    <el-table-column prop="riskScore" label="风险分" width="90">
                      <template #default="{ row }">
                        {{ formatDecimal(row.riskScore, 3) }}
                      </template>
                    </el-table-column>
                    <el-table-column prop="alarmCount" label="告警数" width="80" />
                    <el-table-column prop="highRiskAlarmCount" label="高风险告警" width="100" />
                  </el-table>
                </el-tab-pane>

                <el-tab-pane label="筛选统计" name="selection">
                  <el-descriptions :column="1" border size="small">
                    <el-descriptions-item label="筛选状态">
                      {{ spatialFilterGeometry ? '已启用空间筛选' : '全图统计' }}
                    </el-descriptions-item>
                    <el-descriptions-item label="老年人数量">{{ activeSummary.elderly_count }}</el-descriptions-item>
                    <el-descriptions-item label="高风险老人">{{ activeSummary.high_risk_elderly_count }}</el-descriptions-item>
                    <el-descriptions-item label="设施数量">{{ activeSummary.facility_count }}</el-descriptions-item>
                    <el-descriptions-item label="社区数量">{{ activeSummary.community_count }}</el-descriptions-item>
                    <el-descriptions-item label="医院数量">{{ activeSummary.hospital_count }}</el-descriptions-item>
                    <el-descriptions-item label="服务覆盖面">{{ activeSummary.service_area_count }}</el-descriptions-item>
                    <el-descriptions-item label="盲区面">{{ activeSummary.blind_area_count }}</el-descriptions-item>
                    <el-descriptions-item label="应急轨迹">{{ activeSummary.emergency_track_count }}</el-descriptions-item>
                  </el-descriptions>
                </el-tab-pane>
              </el-tabs>
            </section>
          </div>
        </template>

        <template #left>
          <div class="dashboard-column dashboard-column--left">
            <section class="section-card ops-section-card">
              <div class="section-header">
                <h3 class="section-title">养老服务概况</h3>
                <span class="section-subtitle">数据库实况</span>
              </div>
              <div class="overview-grid">
                <article
                  v-for="item in overviewCards"
                  :key="item.label"
                  class="overview-card clickable"
                  :style="{ '--accent': item.color }"
                  @click="item.action && item.action()"
                >
                  <span class="overview-card__icon">{{ item.badge }}</span>
                  <div class="overview-card__content">
                    <span class="overview-card__label">{{ item.label }}</span>
                    <strong class="overview-card__value">{{ formatCount(item.value) }}</strong>
                  </div>
                </article>
              </div>
            </section>

            <section class="section-card ops-section-card">
              <StatsChartPanel
                title="治理雷达"
                subtitle="覆盖、盲区、应急与人员态势"
                :items="leftChartItems"
              />
            </section>

            <section class="section-card ops-section-card">
              <div class="section-header">
                <h3 class="section-title">服务类型统计</h3>
                <span class="section-subtitle">当前视图</span>
              </div>
              <div class="service-breakdown">
                <div
                  v-for="item in serviceBreakdownRows"
                  :key="item.label"
                  class="service-breakdown__row"
                >
                  <span class="service-breakdown__label">{{ item.label }}</span>
                  <span class="service-breakdown__track">
                    <i :style="{ width: `${item.percent}%`, background: item.color }"></i>
                  </span>
                  <strong class="service-breakdown__value">{{ formatCount(item.value) }}</strong>
                </div>
              </div>
            </section>

            <section class="section-card ops-section-card">
              <div class="section-header">
                <h3 class="section-title">最新服务动态</h3>
                <span class="section-subtitle">Top {{ recentDynamics.length }}</span>
              </div>
              <div class="activity-list">
                <button
                  v-for="item in recentDynamics"
                  :key="item.id"
                  type="button"
                  class="activity-row"
                  @click="handleAlarmRowClick(item)"
                >
                  <span class="activity-row__time">{{ formatTime(item.trigger_time) }}</span>
                  <span class="activity-row__content">
                    {{ item.elderly_name || '未关联老人' }} {{ item.type || '触发事件' }}
                  </span>
                  <span class="activity-row__action">查看</span>
                </button>
              </div>
            </section>
          </div>
        </template>

        <template #footer>
          <div class="footer-stats">
            <article
              v-for="item in footerStats"
              :key="item.label"
              class="footer-stat"
            >
              <span class="footer-stat__label">{{ item.label }}</span>
              <strong class="footer-stat__value">{{ formatCount(item.value) }}</strong>
              <span class="footer-stat__meta">{{ item.meta }}</span>
            </article>
          </div>
        </template>
      </AnalysisMapShell>
    </main>

    <el-drawer
      v-model="layerManagerVisible"
      title="图层管理器"
      size="460px"
      destroy-on-close
    >
      <div class="layer-toolbar">
        <span>图层管理</span>
      </div>
      <div class="layer-list">
        <div
          v-for="(item, index) in layerConfigs"
          :key="item.key"
          class="layer-row"
        >
          <div class="layer-main">
            <span class="legend-swatch" :style="{ background: item.legendColor }"></span>
            <span class="layer-name">{{ item.label }}</span>
            <span class="layer-legend">{{ item.legendText }}</span>
          </div>
          <div class="layer-actions">
            <el-switch
              v-model="item.visible"
              size="small"
              @change="onLayerVisibilityChanged"
            />
            <el-slider
              v-model="item.opacity"
              :min="0.1"
              :max="1"
              :step="0.05"
              size="small"
              style="width: 120px;"
              @change="applyLayerStyles"
            />
            <el-button size="small" :disabled="index === 0" @click="moveLayerUp(index)">上移</el-button>
            <el-button size="small" :disabled="index === layerConfigs.length - 1" @click="moveLayerDown(index)">下移</el-button>
          </div>
        </div>
      </div>
    </el-drawer>

    <el-drawer
      v-model="pointDetailVisible"
      title="点详情查看"
      size="460px"
      destroy-on-close
    >
      <template v-if="pointDetailData">
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item
            v-for="item in pointBasicItems"
            :key="item.label"
            :label="item.label"
          >
            {{ item.value }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="detail-section">
          <div class="detail-title">最近告警</div>
          <el-table
            :data="pointDetailData.recentAlarms || []"
            size="small"
            max-height="220"
            @row-click="handleAlarmRowClick"
          >
            <el-table-column prop="type" label="告警类型" width="110" />
            <el-table-column prop="level" label="告警等级" width="80" />
            <el-table-column prop="status" label="状态" width="90" />
            <el-table-column prop="trigger_time" label="触发时间" min-width="130">
              <template #default="{ row }">
                {{ formatTime(row.trigger_time) }}
              </template>
            </el-table-column>
          </el-table>
        </div>

        <div v-if="pointDetailCoverageItems.length" class="detail-section">
          <div class="detail-title">服务半径与覆盖</div>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item
              v-for="item in pointDetailCoverageItems"
              :key="item.label"
              :label="item.label"
            >
              {{ item.value }}
            </el-descriptions-item>
          </el-descriptions>
        </div>
      </template>
      <div v-else class="empty-detail">暂无点详情</div>
      <template #footer>
        <el-button @click="pointDetailVisible = false">关闭</el-button>
      </template>
    </el-drawer>
  </div>
</template>
<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import { transformExtent } from 'ol/proj'
import * as olProj from 'ol/proj'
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
import Draw, { createBox } from 'ol/interaction/Draw'
import Modify from 'ol/interaction/Modify'
import Snap from 'ol/interaction/Snap'
import { createEmpty, extend, isEmpty } from 'ol/extent'
import AnalysisMapShell from '@/components/AnalysisMapShell.vue'
import MapBaseLayer from '@/components/MapBaseLayer.vue'
import MapHoverInfoCard from '@/components/MapHoverInfoCard.vue'
import StatsChartPanel from '@/components/StatsChartPanel.vue'
import ToolbarActionButton from '@/components/ToolbarActionButton.vue'
import { useAuthStore } from '@/stores/auth'
import { dashboardApi } from '@/api/dashboard'

const router = useRouter()
const authStore = useAuthStore()
const geojsonFormat = new GeoJSON()

const baseMap = ref('dark')
const timeWindow = ref('24h')
const drawMode = ref('none')
const activeSideTab = ref('alarms')

const currentTime = ref('')
const overview = ref({})
const realtimeStatus = ref({})
const refreshing = ref(false)
const layerManagerVisible = ref(false)

const mapBaseLayerRef = ref(null)
const olMapRef = ref(null)
const mapLayerCollections = ref({})
const riskRegions = ref([])

const spatialFilterGeometry = ref(null)
const selectionSummary = ref(null)
const drawFeatureCount = ref(0)

const pointDetailVisible = ref(false)
const pointDetailData = ref(null)
const hoverInfoCard = ref(null)
const hoverCardPosition = ref({ x: 18, y: 96 })

const playbackRunning = ref(false)
const playbackIndex = ref(0)
const playbackTimer = ref(null)
const playbackScrubber = ref(0)
const timeWindowStep = ref(0)

const timeWindowMarks = {
  0: '24h',
  1: '7d',
  2: '30d'
}

let mapMoveHandler = null
let mapClickHandler = null
let mapHoverHandler = null
let mapLeaveHandler = null
let clockTimer = null
let drawInteraction = null
let modifyInteraction = null
let snapInteraction = null
let lastLayerRequestId = 0
let mapLayerAbortController = null
let hoverDetailToken = 0
let currentHoverDetailKey = ''

const clusterStyleCache = new Map()
const pointStyleCache = new Map()
const hoverDetailCache = new Map()

const layerConfigs = ref([
  { key: 'elderly', label: '老人', visible: true, opacity: 0.95, legendColor: '#1976d2', legendText: '点' },
  { key: 'facility', label: '设施', visible: true, opacity: 0.95, legendColor: '#2e7d32', legendText: '点' },
  { key: 'community', label: '社区', visible: true, opacity: 0.95, legendColor: '#f57c00', legendText: '点' },
  { key: 'hospital', label: '医院', visible: true, opacity: 0.95, legendColor: '#d32f2f', legendText: '点' },
  { key: 'alarms', label: '告警', visible: true, opacity: 1, legendColor: '#ef5350', legendText: '点' },
  { key: 'serviceAreas', label: '服务覆盖面', visible: false, opacity: 0.62, legendColor: 'rgba(33, 150, 243, 0.30)', legendText: '合并面' },
  { key: 'blindAreas', label: '盲区', visible: true, opacity: 0.85, legendColor: 'rgba(233, 30, 99, 0.35)', legendText: '面' },
  { key: 'emergencyTracks', label: '应急轨迹', visible: true, opacity: 0.9, legendColor: '#7b1fa2', legendText: '线' }
])

const mapLayers = {}
let highlightLayer = null
let drawLayer = null
let drawSource = null

const timeWindowLabel = computed(() => {
  if (timeWindow.value === '7d') return '近7天'
  if (timeWindow.value === '30d') return '近30天'
  return '近24小时'
})

const hasDrawGeometry = computed(() => drawFeatureCount.value > 0)

const activeSummary = computed(() => {
  if (selectionSummary.value?.summary) {
    return normalizeSummary(selectionSummary.value.summary)
  }
  return normalizeSummary({
    elderly_count: overview.value.total_elderly,
    high_risk_elderly_count: overview.value.high_risk_count,
    facility_count: overview.value.total_facilities,
    community_count: getLayerTotal('community'),
    hospital_count: getLayerTotal('hospital'),
    alarm_count: recentAlarmRows.value.length,
    service_area_count: getLayerTotal('serviceAreas'),
    blind_area_count: getLayerTotal('blindAreas'),
    emergency_track_count: getLayerTotal('emergencyTracks')
  })
})

const leftChartItems = computed(() => ([
  { label: '覆盖面数量', value: activeSummary.value.service_area_count },
  { label: '盲区面数量', value: activeSummary.value.blind_area_count },
  { label: '应急轨迹数', value: activeSummary.value.emergency_track_count },
  { label: '在岗人员', value: realtimeStatus.value.on_duty_staff || 0 },
  { label: '活跃派单', value: realtimeStatus.value.active_dispatches || 0 },
  { label: '今日告警', value: realtimeStatus.value.today_alarms || 0 }
]))

const overviewCards = computed(() => ([
  { badge: '机', label: '服务机构', value: overview.value.total_facilities, color: '#35d5ff', action: () => focusLayer('facility') },
  { badge: '人', label: '服务人员', value: overview.value.total_staff, color: '#4af0b1', action: null },
  { badge: '老', label: '服务老人', value: overview.value.total_elderly, color: '#4f90ff', action: () => focusLayer('elderly') },
  { badge: '险', label: '高风险老人', value: overview.value.high_risk_count, color: '#ff8f75', action: focusTopRiskRegion }
]))

const demandCards = computed(() => ([
  { label: '在岗人员', value: realtimeStatus.value.on_duty_staff, note: '值守网络已连接', color: '#f4b355', action: null },
  { label: '活跃派单', value: realtimeStatus.value.active_dispatches, note: `${timeWindowLabel.value}联动中`, color: '#37d7ff', action: () => focusLayer('emergencyTracks') },
  { label: '待处置应急', value: overview.value.pending_emergencies, note: '需持续闭环跟进', color: '#b77bff', action: focusTopRiskRegion },
  { label: '今日告警', value: realtimeStatus.value.today_alarms, note: '当天累计事件', color: '#ff6676', action: () => focusLayer('alarms') }
]))

const serviceBreakdownRows = computed(() => {
  const rows = [
    { label: '服务覆盖面', value: activeSummary.value.service_area_count, color: 'linear-gradient(90deg, #39d0ff, #2d74ff)' },
    { label: '养老设施', value: activeSummary.value.facility_count, color: 'linear-gradient(90deg, #57e1be, #13b48a)' },
    { label: '社区节点', value: activeSummary.value.community_count, color: 'linear-gradient(90deg, #ffbb64, #f38c29)' },
    { label: '医疗机构', value: activeSummary.value.hospital_count, color: 'linear-gradient(90deg, #ff8d85, #e8535b)' },
    { label: '盲区面', value: activeSummary.value.blind_area_count, color: 'linear-gradient(90deg, #d69cff, #8d5bff)' },
    { label: '应急轨迹', value: activeSummary.value.emergency_track_count, color: 'linear-gradient(90deg, #ffe58d, #f7b624)' }
  ]
  const maxValue = Math.max(1, ...rows.map(item => toNumber(item.value, 0)))
  return rows.map(item => ({
    ...item,
    percent: Math.max(8, Math.round((toNumber(item.value, 0) / maxValue) * 100))
  }))
})

const recentDynamics = computed(() => recentAlarmRows.value.slice(0, 5))

const riskRankingRows = computed(() => {
  const rows = riskRegions.value.slice(0, 6)
  const maxScore = Math.max(1, ...rows.map(item => toNumber(item.riskScore, 0)))
  return rows.map(item => ({
    ...item,
    percent: Math.max(6, Math.round((toNumber(item.riskScore, 0) / maxScore) * 100))
  }))
})

const mapLayerChips = computed(() => {
  const chipConfigs = [
    { key: 'elderly', label: '老人', color: '#43cfff' },
    { key: 'facility', label: '养老机构', color: '#4be0b5' },
    { key: 'community', label: '社区服务中心', color: '#ffb85c' },
    { key: 'hospital', label: '医疗机构', color: '#ff7f7f' },
    { key: 'alarms', label: '告警', color: '#ff5f70' },
    { key: 'serviceAreas', label: '覆盖面', color: '#6b87ff' }
  ]
  return chipConfigs.map(item => ({
    ...item,
    visible: getLayerConfig(item.key)?.visible !== false
  }))
})

const topRiskRegion = computed(() => riskRegions.value[0] || null)

const operationsHealth = computed(() => {
  const coverageCount = toNumber(activeSummary.value.service_area_count, 0)
  const blindCount = toNumber(activeSummary.value.blind_area_count, 0)
  const alarmCount = toNumber(realtimeStatus.value.today_alarms, 0)
  const dispatchCount = toNumber(realtimeStatus.value.active_dispatches, 0)
  const staffCount = Math.max(1, toNumber(realtimeStatus.value.on_duty_staff, 1))
  const coverageScore = coverageCount + blindCount > 0 ? coverageCount / (coverageCount + blindCount) : 0.72
  const alarmScore = Math.max(0, 1 - Math.min(1, alarmCount / 40))
  const dispatchScore = Math.min(1, dispatchCount / staffCount)
  const total = (coverageScore * 0.52) + (alarmScore * 0.28) + (dispatchScore * 0.2)
  return Math.max(0, Math.min(99.9, Number((total * 100).toFixed(1))))
})

const healthStars = computed(() => Math.max(1, Math.min(5, Math.round(operationsHealth.value / 20))))

const footerStats = computed(() => ([
  { label: '重点风险区域', value: riskRegions.value.length, meta: `${timeWindowLabel.value}研判` },
  { label: '服务覆盖面', value: activeSummary.value.service_area_count, meta: spatialFilterGeometry.value ? '圈选区域' : '全域监测' },
  { label: '活跃派单', value: realtimeStatus.value.active_dispatches || 0, meta: '应急联动中' },
  { label: '今日告警', value: realtimeStatus.value.today_alarms || 0, meta: '当天累计' }
]))

const recentAlarmRows = computed(() => {
  if (selectionSummary.value?.recentAlarms?.length) {
    return selectionSummary.value.recentAlarms
  }
  const collection = mapLayerCollections.value.alarms
  const features = Array.isArray(collection?.features) ? collection.features : []
  return features
    .map(item => ({
      ...(item.properties || {}),
      geometry: item.geometry
    }))
    .filter(item => !item.isCluster)
    .sort((a, b) => dayjs(b.trigger_time).valueOf() - dayjs(a.trigger_time).valueOf())
    .slice(0, 50)
})

const playbackRows = computed(() => {
  return [...recentAlarmRows.value]
    .filter(item => item.lng != null && item.lat != null)
    .sort((a, b) => dayjs(a.trigger_time).valueOf() - dayjs(b.trigger_time).valueOf())
})

const playbackMax = computed(() => Math.max(playbackRows.value.length - 1, 0))

const playbackIndicator = computed(() => {
  if (!playbackRows.value.length) return '0/0'
  return `${Math.min(playbackScrubber.value + 1, playbackRows.value.length)}/${playbackRows.value.length}`
})

const pointBasicItems = computed(() => {
  if (!pointDetailData.value?.basic) return []
  const basic = pointDetailData.value.basic
  return Object.keys(basic).map(key => ({
    label: key,
    value: formatValue(basic[key])
  }))
})

const pointDetailCoverageItems = computed(() => {
  const coverage = pointDetailData.value?.coverage
  if (!coverage || typeof coverage !== 'object') return []
  return Object.keys(coverage).map(key => ({
    label: key,
    value: formatValue(coverage[key])
  }))
})

function normalizeSummary(summary) {
  return {
    elderly_count: toNumber(summary?.elderly_count, 0),
    high_risk_elderly_count: toNumber(summary?.high_risk_elderly_count, 0),
    facility_count: toNumber(summary?.facility_count, 0),
    community_count: toNumber(summary?.community_count, 0),
    hospital_count: toNumber(summary?.hospital_count, 0),
    alarm_count: toNumber(summary?.alarm_count, 0),
    service_area_count: toNumber(summary?.service_area_count, 0),
    blind_area_count: toNumber(summary?.blind_area_count, 0),
    emergency_track_count: toNumber(summary?.emergency_track_count, 0)
  }
}

function getLayerTotal(layerKey) {
  return toNumber(mapLayerCollections.value?.[layerKey]?.meta?.total, 0)
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function formatValue(value) {
  if (value == null || value === '') return '-'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '-'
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

function formatCount(value) {
  const numeric = toNumber(value, 0)
  return numeric.toLocaleString('zh-CN')
}

function formatDecimal(value, digits = 2) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '-'
  return numeric.toFixed(digits)
}

function setHoverCardPosition(pixel) {
  const viewport = olMapRef.value?.getViewport?.()
  const width = viewport?.clientWidth || 0
  const height = viewport?.clientHeight || 0
  const cardWidth = 360
  const cardHeight = 280
  hoverCardPosition.value = {
    x: Math.max(12, Math.min((pixel?.[0] || 0) + 18, Math.max(12, width - cardWidth - 12))),
    y: Math.max(12, Math.min((pixel?.[1] || 0) + 18, Math.max(12, height - cardHeight - 12)))
  }
}

function clearHoverCard() {
  hoverInfoCard.value = null
  currentHoverDetailKey = ''
}

function createHoverInfo({ eyebrow, title, badge, metrics = [], details = [] }) {
  return {
    eyebrow,
    title,
    badge,
    metrics: metrics
      .filter(item => item && item.value != null && item.value !== '')
      .map(item => ({ label: item.label, value: formatValue(item.value) })),
    details: details
      .filter(item => item && item.value != null && item.value !== '')
      .map(item => ({ label: item.label, value: formatValue(item.value) }))
  }
}

function buildDashboardPointHoverInfo(layerKey, feature, detailData) {
  const basic = detailData?.basic || {}
  const coverage = detailData?.coverage || {}
  const recentAlarmCount = Array.isArray(detailData?.recentAlarms) ? detailData.recentAlarms.length : 0
  const featureProps = feature?.getProperties?.() || {}
  const title =
    basic.name ||
    basic.facilityName ||
    basic.elderlyName ||
    featureProps.name ||
    featureProps.elderly_name ||
    `${layerTypeLabel(layerKey)}点位`

  return createHoverInfo({
    eyebrow: `${layerTypeLabel(layerKey)}悬停详情`,
    title,
    badge: basic.riskLevel || basic.level || basic.type || layerTypeLabel(layerKey),
    metrics: [
      { label: '最近告警', value: recentAlarmCount },
      { label: '服务半径', value: coverage.serviceRadius != null ? `${coverage.serviceRadius} m` : null },
      { label: '覆盖率', value: coverage.coverageRate != null ? `${formatDecimal(coverage.coverageRate, 2)}%` : null },
      {
        label: '状态',
        value: basic.status || (
          coverage.inServiceRange == null
            ? null
            : (coverage.inServiceRange ? '在服务范围内' : '服务范围外')
        )
      }
    ],
    details: [
      { label: '电话', value: basic.phone },
      { label: '地址', value: basic.address },
      {
        label: '经纬度',
        value: basic.lng != null && basic.lat != null ? `${formatDecimal(basic.lng, 6)}, ${formatDecimal(basic.lat, 6)}` : null
      },
      { label: '最近设施', value: coverage.facilityName },
      { label: '设施类型', value: coverage.facilityType },
      { label: '平均距离', value: coverage.avgDistanceToElderly != null ? `${formatDecimal(coverage.avgDistanceToElderly, 2)} m` : null }
    ]
  })
}

function buildDashboardFeatureHoverInfo(layerKey, feature) {
  const props = feature?.getProperties?.() || {}
  const title = props.name || props.facility_name || props.facilityName || `${layerTypeLabel(layerKey)}图层`

  if (layerKey === 'serviceAreas') {
    return createHoverInfo({
      eyebrow: '服务覆盖面',
      title,
      badge: props.facility_type || '覆盖区域',
      metrics: [
        { label: '覆盖半径', value: props.coverage_radius != null ? `${props.coverage_radius} m` : null },
        { label: '服务老人', value: props.elderly_count },
        { label: '覆盖面积', value: props.coverage_area != null ? formatDecimal(props.coverage_area, 2) : null }
      ],
      details: [
        { label: '设施ID', value: props.facility_id },
        { label: '设施类型', value: props.facility_type }
      ]
    })
  }

  if (layerKey === 'blindAreas') {
    return createHoverInfo({
      eyebrow: '服务盲区',
      title,
      badge: props.priority_level || '待研判',
      metrics: [
        { label: '老人数量', value: props.elderly_count },
        { label: '盲区面积', value: props.area_size != null ? formatDecimal(props.area_size, 2) : null },
        { label: '最近设施', value: props.nearest_facility_distance != null ? `${formatDecimal(props.nearest_facility_distance, 2)} m` : null }
      ],
      details: [
        {
          label: '中心点',
          value: props.center_lng != null && props.center_lat != null ? `${formatDecimal(props.center_lng, 6)}, ${formatDecimal(props.center_lat, 6)}` : null
        }
      ]
    })
  }

  if (layerKey === 'emergencyTracks') {
    return createHoverInfo({
      eyebrow: '应急轨迹',
      title,
      badge: '轨迹',
      metrics: [
        { label: '距离', value: props.distance != null ? `${formatDecimal(props.distance, 2)} m` : null },
        { label: '耗时', value: props.duration != null ? `${formatDecimal(props.duration, 2)} min` : null }
      ],
      details: [
        { label: '开始时间', value: props.start_time ? formatTime(props.start_time) : null },
        { label: '结束时间', value: props.end_time ? formatTime(props.end_time) : null },
        { label: '道路名称', value: props.road_name }
      ]
    })
  }

  return createHoverInfo({
    eyebrow: `${layerTypeLabel(layerKey)}图层`,
    title,
    badge: layerTypeLabel(layerKey),
    metrics: [
      { label: 'ID', value: props.id },
      { label: '状态', value: props.status }
    ]
  })
}

async function showDashboardHoverPointDetail(layerKey, featureId, feature) {
  const requestKey = `${layerKey}:${featureId}`
  currentHoverDetailKey = requestKey
  if (hoverDetailCache.has(requestKey)) {
    hoverInfoCard.value = buildDashboardPointHoverInfo(layerKey, feature, hoverDetailCache.get(requestKey))
    return
  }

  hoverInfoCard.value = createHoverInfo({
    eyebrow: `${layerTypeLabel(layerKey)}悬停详情`,
    title: feature?.get('name') || feature?.get('elderly_name') || `${layerTypeLabel(layerKey)}点位`,
    badge: '加载中',
    metrics: [{ label: '详情', value: '正在读取数据库信息' }]
  })

  const token = ++hoverDetailToken
  try {
    const response = await dashboardApi.getPointDetail({
      layer: layerKey,
      id: featureId,
      windowHours: timeWindowToHours()
    })
    if (token !== hoverDetailToken || currentHoverDetailKey !== requestKey) return
    const detailData = response?.data || null
    if (!detailData) return
    hoverDetailCache.set(requestKey, detailData)
    hoverInfoCard.value = buildDashboardPointHoverInfo(layerKey, feature, detailData)
  } catch (error) {
    if (token !== hoverDetailToken || currentHoverDetailKey !== requestKey) return
    console.error('hover point detail failed:', error)
    hoverInfoCard.value = createHoverInfo({
      eyebrow: `${layerTypeLabel(layerKey)}悬停详情`,
      title: feature?.get('name') || `${layerTypeLabel(layerKey)}点位`,
      badge: '读取失败',
      metrics: [{ label: '提示', value: '详情加载失败' }]
    })
  }
}

function timeWindowToHours() {
  if (timeWindow.value === '7d') return 24 * 7
  if (timeWindow.value === '30d') return 24 * 30
  return 24
}

function syncTimeWindowStepByValue() {
  if (timeWindow.value === '7d') {
    timeWindowStep.value = 1
  } else if (timeWindow.value === '30d') {
    timeWindowStep.value = 2
  } else {
    timeWindowStep.value = 0
  }
}

function handleTimeWindowStepChange(step) {
  if (Number(step) === 1) {
    timeWindow.value = '7d'
  } else if (Number(step) === 2) {
    timeWindow.value = '30d'
  } else {
    timeWindow.value = '24h'
  }
}

function updateClock() {
  currentTime.value = dayjs().format('YYYY-MM-DD HH:mm:ss')
}

function handleCommand(command) {
  if (command !== 'logout') return
  authStore.logout()
  router.push('/login')
}

function formatTime(value) {
  if (!value) return '-'
  return dayjs(value).format('MM-DD HH:mm')
}

function getLayerConfig(layerKey) {
  return layerConfigs.value.find(item => item.key === layerKey)
}

function layerTypeLabel(layerKey) {
  return getLayerConfig(layerKey)?.label || layerKey || '-'
}

function toggleLayerVisibility(layerKey) {
  const config = getLayerConfig(layerKey)
  if (!config) return
  config.visible = !config.visible
  onLayerVisibilityChanged()
}

function riskTagType(level) {
  if (!level) return 'info'
  if (String(level).includes('高')) return 'danger'
  if (String(level).includes('中')) return 'warning'
  return 'success'
}

function createMapLayer(layerKey) {
  const layer = new VectorLayer({
    source: new VectorSource(),
    zIndex: 20
  })
  layer.set('module', 'dashboard')
  layer.set('layerKey', layerKey)

  if (['elderly', 'facility', 'community', 'hospital', 'alarms'].includes(layerKey)) {
    layer.setStyle(feature => buildPointStyle(layerKey, feature))
  } else if (layerKey === 'serviceAreas') {
    layer.setStyle(() => new Style({
      fill: new Fill({ color: 'rgba(33, 150, 243, 0.18)' }),
      stroke: new Stroke({ color: 'rgba(25, 118, 210, 0.45)', width: 0.8 })
    }))
  } else if (layerKey === 'blindAreas') {
    layer.setStyle(() => new Style({
      fill: new Fill({ color: 'rgba(233, 30, 99, 0.22)' }),
      stroke: new Stroke({ color: '#c2185b', width: 1.8 })
    }))
  } else if (layerKey === 'emergencyTracks') {
    layer.setStyle(() => new Style({
      stroke: new Stroke({ color: '#7b1fa2', width: 2.4, lineDash: [8, 6] })
    }))
  }
  return layer
}

function buildPointStyle(layerKey, feature) {
  const isCluster = Boolean(feature.get('isCluster'))
  if (isCluster) {
    const clusterCount = toNumber(feature.get('clusterCount'), 1)
    const countBucket = Math.min(250, Math.max(1, clusterCount))
    const cacheKey = `cluster:${countBucket}`
    if (!clusterStyleCache.has(cacheKey)) {
      const radius = Math.max(10, Math.min(22, 8 + Math.log2(countBucket + 1) * 3))
      clusterStyleCache.set(cacheKey, new Style({
        image: new CircleStyle({
          radius,
          fill: new Fill({ color: 'rgba(25, 118, 210, 0.72)' }),
          stroke: new Stroke({ color: '#ffffff', width: 2 })
        }),
        text: new Text({
          text: String(countBucket),
          fill: new Fill({ color: '#ffffff' }),
          font: 'bold 12px sans-serif'
        })
      }))
    }
    const cachedStyle = clusterStyleCache.get(cacheKey)
    const styleText = cachedStyle?.getText()
    if (styleText && styleText.getText() !== String(clusterCount)) {
      styleText.setText(String(clusterCount))
    }
    return cachedStyle
  }

  let color = '#1976d2'
  let radius = 5
  if (layerKey === 'facility') color = '#2e7d32'
  if (layerKey === 'community') color = '#f57c00'
  if (layerKey === 'hospital') color = '#d32f2f'
  if (layerKey === 'alarms') {
    radius = 6
    const level = String(feature.get('level') || '').toLowerCase()
    if (level.includes('高') || level.includes('high') || level.includes('critical') || level.includes('major') || level.includes('red')) {
      color = '#b71c1c'
    } else if (level.includes('橙') || level.includes('中') || level.includes('orange') || level.includes('medium')) {
      color = '#ef6c00'
    } else {
      color = '#fbc02d'
    }
  }

  const pointCacheKey = `${layerKey}:${color}:${radius}`
  if (!pointStyleCache.has(pointCacheKey)) {
    pointStyleCache.set(pointCacheKey, new Style({
      image: new CircleStyle({
        radius,
        fill: new Fill({ color }),
        stroke: new Stroke({ color: '#ffffff', width: 1.5 })
      })
    }))
  }

  return pointStyleCache.get(pointCacheKey)
}

function ensureMapLayers() {
  const map = olMapRef.value
  if (!map) return

  layerConfigs.value.forEach(config => {
    if (!mapLayers[config.key]) {
      mapLayers[config.key] = createMapLayer(config.key)
      map.addLayer(mapLayers[config.key])
    }
  })

  if (!highlightLayer) {
    highlightLayer = new VectorLayer({
      source: new VectorSource(),
      zIndex: 400
    })
    highlightLayer.set('module', 'dashboard')
    highlightLayer.set('layerKey', 'highlight')
    map.addLayer(highlightLayer)
  }

  if (!drawSource) {
    drawSource = new VectorSource()
    drawSource.on('addfeature', syncDrawFeatureCount)
    drawSource.on('removefeature', syncDrawFeatureCount)
    drawSource.on('clear', syncDrawFeatureCount)
    drawLayer = new VectorLayer({
      source: drawSource,
      zIndex: 380,
      style: new Style({
        fill: new Fill({ color: 'rgba(255, 235, 59, 0.24)' }),
        stroke: new Stroke({ color: '#f9a825', width: 2 }),
        image: new CircleStyle({
          radius: 5,
          fill: new Fill({ color: '#f9a825' })
        })
      })
    })
    drawLayer.set('module', 'dashboard')
    drawLayer.set('layerKey', 'draw')
    map.addLayer(drawLayer)
    syncDrawFeatureCount()
  }

  applyLayerStyles()
}

function readFeatures(collection, layerKey) {
  if (!collection?.features || !Array.isArray(collection.features)) return []
  try {
    const features = geojsonFormat.readFeatures(collection, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857'
    })
    features.forEach(feature => {
      feature.set('layerKey', layerKey)
      const properties = feature.getProperties()
      if (properties?.layerKey !== layerKey) {
        feature.set('layerKey', layerKey)
      }
    })
    return features
  } catch (error) {
    console.warn('read features failed:', error)
    return []
  }
}

function renderMapLayers(shouldFit = false) {
  ensureMapLayers()
  const fitPool = []

  layerConfigs.value.forEach(config => {
    const layer = mapLayers[config.key]
    if (!layer) return
    const source = layer.getSource()
    source.clear()
    const collection = mapLayerCollections.value?.[config.key]
    console.log(`[DEBUG] Layer ${config.key} collection:`, collection)
    const features = readFeatures(collection, config.key)
    console.log(`[DEBUG] Layer ${config.key} features count:`, features.length)
    source.addFeatures(features)
    if (shouldFit && features.length && config.visible) {
      fitPool.push(...features)
    }
  })

  if (shouldFit && fitPool.length) {
    fitFeatures(fitPool)
  }
}

function applyLayerStyles() {
  layerConfigs.value.forEach((config, index) => {
    const layer = mapLayers[config.key]
    if (!layer) return
    layer.setVisible(config.visible)
    layer.setOpacity(config.opacity)
    layer.setZIndex(30 + index * 10)
  })
}

function fitFeatures(features) {
  const map = olMapRef.value
  if (!map || !features.length) return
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

function clearHighlight() {
  if (!highlightLayer) return
  highlightLayer.getSource().clear()
}

function highlightPoint(lng, lat, color = '#fb8c00') {
  const map = olMapRef.value
  if (!map || !highlightLayer || lng == null || lat == null) return
  const coordinate = olProj.fromLonLat([Number(lng), Number(lat)])
  map.getView().animate({ center: coordinate, zoom: 15, duration: 280 })
  const source = highlightLayer.getSource()
  source.clear()
  const marker = new Feature({
    geometry: new Point(coordinate)
  })
  marker.setStyle(new Style({
    image: new CircleStyle({
      radius: 10,
      fill: new Fill({ color }),
      stroke: new Stroke({ color: '#ffffff', width: 2 })
    })
  }))
  source.addFeature(marker)
}

function highlightGeometry(geometry) {
  const map = olMapRef.value
  if (!map || !highlightLayer || !geometry) return
  const source = highlightLayer.getSource()
  source.clear()
  const collection = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry, properties: {} }]
  }
  const features = readFeatures(collection, 'highlight')
  features.forEach(feature => {
    feature.setStyle(new Style({
      fill: new Fill({ color: 'rgba(255, 193, 7, 0.24)' }),
      stroke: new Stroke({ color: '#ff8f00', width: 3 })
    }))
  })
  source.addFeatures(features)
  fitFeatures(features)
}

function focusLayer(layerKey) {
  const config = getLayerConfig(layerKey)
  if (config && !config.visible) {
    config.visible = true
    applyLayerStyles()
  }
  const layer = mapLayers[layerKey]
  if (!layer) return
  const features = layer.getSource().getFeatures()
  if (!features.length) return
  fitFeatures(features)
}

function focusTopRiskRegion() {
  if (!riskRegions.value.length) return
  handleRiskRegionClick(riskRegions.value[0])
}

function handleAlarmRowClick(row) {
  if (row?.lng != null && row?.lat != null) {
    highlightPoint(row.lng, row.lat)
  } else if (row?.geometry?.coordinates) {
    const [lng, lat] = row.geometry.coordinates
    highlightPoint(lng, lat)
  }
}

function handleRiskRegionClick(row) {
  if (!row) return
  if (row.geometry) {
    highlightGeometry(row.geometry)
  }
}

function getCurrentBbox() {
  const map = olMapRef.value
  if (!map) return null
  const size = map.getSize()
  if (!size) return null
  const extent = map.getView().calculateExtent(size)
  const transformed = transformExtent(extent, 'EPSG:3857', 'EPSG:4326')
  const [minLng, minLat, maxLng, maxLat] = transformed
  return [minLng, minLat, maxLng, maxLat]
}

function buildVisibleLayerKeys() {
  const keys = layerConfigs.value
    .filter(item => item.visible)
    .map(item => item.key)
  if (!keys.includes('alarms')) {
    keys.push('alarms')
  }
  return Array.from(new Set(keys))
}

const debouncedFetchLayers = debounce(async () => {
  await fetchMapLayersByViewport()
}, 320)

async function fetchMapLayersByViewport() {
  const map = olMapRef.value
  if (!map) return
  const bbox = getCurrentBbox()
  if (!bbox) return

  const layerKeys = buildVisibleLayerKeys()
  if (!layerKeys.length) {
    mapLayerCollections.value = {}
    renderMapLayers(false)
    return
  }

  const requestId = ++lastLayerRequestId
  if (mapLayerAbortController) {
    mapLayerAbortController.abort()
  }
  mapLayerAbortController = new AbortController()
  try {
    const params = {
      bbox: bbox.join(','),
      zoom: Math.round(map.getView().getZoom() || 12),
      windowHours: timeWindowToHours(),
      layers: layerKeys.join(',')
    }
    if (spatialFilterGeometry.value) {
      params.geometry = JSON.stringify(spatialFilterGeometry.value)
    }
    const response = await dashboardApi.getMapLayers(params, {
      signal: mapLayerAbortController.signal
    })
    console.log('[DEBUG] API response:', response)
    console.log('[DEBUG] response.data:', response?.data)
    console.log('[DEBUG] response.data.layers:', response?.data?.layers)
    if (requestId !== lastLayerRequestId) return
    mapLayerCollections.value = response?.data?.layers || {}
    console.log('[DEBUG] mapLayerCollections:', mapLayerCollections.value)
    renderMapLayers(false)
  } catch (error) {
    if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError') return
    console.error('fetch map layers failed:', error)
    ElMessage.error('加载地图图层失败')
  } finally {
    if (requestId === lastLayerRequestId) {
      mapLayerAbortController = null
    }
  }
}

async function loadOverview() {
  const [overviewRes, statusRes] = await Promise.all([
    dashboardApi.getOverview(),
    dashboardApi.getRealtimeStatus()
  ])
  overview.value = overviewRes || {}
  realtimeStatus.value = statusRes || {}
}

async function loadRiskRegions() {
  try {
    const payload = {
      windowHours: timeWindowToHours()
    }
    if (spatialFilterGeometry.value) {
      payload.geometry = spatialFilterGeometry.value
    }
    const response = await dashboardApi.getRiskRegions(payload)
    riskRegions.value = response?.data || []
  } catch (error) {
    console.error('load risk regions failed:', error)
    riskRegions.value = []
  }
}

async function manualRefresh() {
  refreshing.value = true
  try {
    await Promise.all([
      loadOverview(),
      fetchMapLayersByViewport(),
      loadRiskRegions()
    ])
    if (spatialFilterGeometry.value) {
      await applySpatialFilter()
    }
  } finally {
    refreshing.value = false
  }
}

async function openPointDetail(layerKey, featureId) {
  if (!['elderly', 'facility', 'community', 'hospital', 'alarms'].includes(layerKey)) return
  if (featureId == null) return
  try {
    const response = await dashboardApi.getPointDetail({
      layer: layerKey,
      id: featureId,
      windowHours: timeWindowToHours()
    })
    pointDetailData.value = response?.data || null
    pointDetailVisible.value = true
  } catch (error) {
    console.error('open point detail failed:', error)
    ElMessage.error('加载点位详情失败')
  }
}

function bindMapEvents(map) {
  if (mapMoveHandler) map.un('moveend', mapMoveHandler)
  if (mapClickHandler) map.un('singleclick', mapClickHandler)
  if (mapHoverHandler) map.un('pointermove', mapHoverHandler)
  const viewport = map.getViewport?.()
  if (viewport && mapLeaveHandler) {
    viewport.removeEventListener('pointerleave', mapLeaveHandler)
  }

  mapMoveHandler = () => {
    debouncedFetchLayers()
  }

  mapHoverHandler = event => {
    if (event.dragging) return

    let hasFeature = false
    map.forEachFeatureAtPixel(event.pixel, (_feature, layer) => {
      if (!layer || layer.get('module') !== 'dashboard') return false
      const key = layer.get('layerKey')
      if (key === 'highlight' || key === 'draw') return false
      hasFeature = true
      return true
    })

    if (viewport) {
      viewport.style.cursor = hasFeature ? 'pointer' : ''
    }
  }

  mapClickHandler = event => {
    let targetFeature = null
    let targetLayer = null
    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      if (!layer || layer.get('module') !== 'dashboard') return false
      const key = layer.get('layerKey')
      if (key === 'highlight' || key === 'draw') return false
      targetFeature = feature
      targetLayer = layer
      return true
    })

    if (!targetFeature || !targetLayer) {
      mapBaseLayerRef.value?.clearHighlight?.()
      hoverInfoCard.value = null
      return
    }
    const layerKey = targetLayer.get('layerKey')
    const clusterCount = toNumber(targetFeature.get('clusterCount'), 0)
    if (targetFeature.get('isCluster') && clusterCount > 1) {
      const geometry = targetFeature.getGeometry()
      if (geometry) {
        map.getView().animate({
          center: geometry.getCoordinates(),
          zoom: Math.min(18, (map.getView().getZoom() || 12) + 2),
          duration: 300
        })
      }
      return
    }

    const highlightColor = layerKey === 'alarms'
      ? '#ef5350'
      : layerKey === 'blindAreas'
        ? '#d946ef'
        : layerKey === 'emergencyTracks'
          ? '#7b1fa2'
          : '#3b82f6'
    const highlightFillColor = layerKey === 'blindAreas'
      ? 'rgba(217, 70, 239, 0.14)'
      : layerKey === 'serviceAreas'
        ? 'rgba(59, 130, 246, 0.14)'
        : 'rgba(79, 145, 255, 0.14)'
    mapBaseLayerRef.value?.highlightFeature?.(targetFeature, {
      color: highlightColor,
      fillColor: highlightFillColor
    })

    const id = targetFeature.get('id')
    if (['elderly', 'facility', 'community', 'hospital', 'alarms'].includes(layerKey) && id != null) {
      clearHoverCard()
      openPointDetail(layerKey, id)
      return
    }

    pointDetailVisible.value = false
    pointDetailData.value = null
    currentHoverDetailKey = ''
    setHoverCardPosition(event.pixel)
    hoverInfoCard.value = buildDashboardFeatureHoverInfo(layerKey, targetFeature)
  }

  map.on('moveend', mapMoveHandler)
  map.on('pointermove', mapHoverHandler)
  map.on('singleclick', mapClickHandler)
  mapLeaveHandler = () => {
    if (viewport) viewport.style.cursor = ''
  }
  if (viewport) {
    viewport.addEventListener('pointerleave', mapLeaveHandler)
  }
}

function onMapReady(map) {
  olMapRef.value = map
  ensureMapLayers()
  bindMapEvents(map)
  fetchMapLayersByViewport()
}

function clearDrawingInteractions() {
  const map = olMapRef.value
  if (!map) return
  if (drawInteraction) map.removeInteraction(drawInteraction)
  if (modifyInteraction) map.removeInteraction(modifyInteraction)
  if (snapInteraction) map.removeInteraction(snapInteraction)
  drawInteraction = null
  modifyInteraction = null
  snapInteraction = null
}

function onDrawModeChange() {
  const map = olMapRef.value
  if (!map || !drawSource) return
  clearDrawingInteractions()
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
  drawInteraction.on('drawstart', () => {
    drawSource.clear()
    syncDrawFeatureCount()
  })
  drawInteraction.on('drawend', () => {
    syncDrawFeatureCount()
  })
  modifyInteraction = new Modify({ source: drawSource })
  snapInteraction = new Snap({ source: drawSource })
  map.addInteraction(drawInteraction)
  map.addInteraction(modifyInteraction)
  map.addInteraction(snapInteraction)
}

function syncDrawFeatureCount() {
  if (!drawSource) {
    drawFeatureCount.value = 0
    return
  }
  drawFeatureCount.value = drawSource.getFeatures().length
}

function getLatestDrawGeometry() {
  if (!drawSource) return null
  const features = drawSource.getFeatures()
  if (!features.length) return null
  const lastFeature = features[features.length - 1]
  const geometry = lastFeature.getGeometry()
  if (!geometry) return null
  return new GeoJSON({
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857'
  }).writeGeometryObject(geometry)
}

async function applySpatialFilter() {
  const geometry = getLatestDrawGeometry()
  if (!geometry) {
    ElMessage.warning('请先绘制空间范围')
    return
  }
  try {
    const response = await dashboardApi.getSelectionSummary({
      geometry,
      windowHours: timeWindowToHours()
    })
    spatialFilterGeometry.value = geometry
    selectionSummary.value = response?.data || null
    if (Array.isArray(response?.data?.recentAlarms)) {
      activeSideTab.value = 'alarms'
    }
    await Promise.all([
      loadRiskRegions(),
      fetchMapLayersByViewport()
    ])
    ElMessage.success('空间筛选已应用')
  } catch (error) {
    console.error('apply spatial filter failed:', error)
    ElMessage.error('空间筛选失败')
  }
}

async function clearSpatialFilter() {
  spatialFilterGeometry.value = null
  selectionSummary.value = null
  if (drawSource) {
    drawSource.clear()
  }
  syncDrawFeatureCount()
  await Promise.all([
    loadRiskRegions(),
    fetchMapLayersByViewport()
  ])
}

function moveLayerUp(index) {
  if (index <= 0) return
  const next = [...layerConfigs.value]
  ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
  layerConfigs.value = next
  applyLayerStyles()
}

function moveLayerDown(index) {
  if (index >= layerConfigs.value.length - 1) return
  const next = [...layerConfigs.value]
  ;[next[index + 1], next[index]] = [next[index], next[index + 1]]
  layerConfigs.value = next
  applyLayerStyles()
}

function onLayerVisibilityChanged() {
  applyLayerStyles()
  debouncedFetchLayers()
}

function stopPlayback() {
  playbackRunning.value = false
  playbackIndex.value = 0
  playbackScrubber.value = 0
  if (playbackTimer.value) {
    clearInterval(playbackTimer.value)
    playbackTimer.value = null
  }
}

function togglePlayback() {
  if (playbackRunning.value) {
    stopPlayback()
    return
  }
  if (!playbackRows.value.length) {
    ElMessage.warning('当前时间窗口没有可回放告警')
    return
  }
  playbackRunning.value = true
  playbackIndex.value = 0
  playbackScrubber.value = 0
  clearHighlight()
  playbackTimer.value = setInterval(() => {
    const row = playbackRows.value[playbackIndex.value]
    if (!row) {
      stopPlayback()
      return
    }
    handleAlarmRowClick(row)
    playbackScrubber.value = playbackIndex.value
    playbackIndex.value += 1
    if (playbackIndex.value >= playbackRows.value.length) {
      stopPlayback()
    }
  }, 700)
}

function handlePlaybackScrub(value) {
  if (playbackRunning.value) return
  const normalizedIndex = Math.max(0, Math.min(playbackMax.value, Number(value) || 0))
  playbackScrubber.value = normalizedIndex
  playbackIndex.value = normalizedIndex
  const row = playbackRows.value[normalizedIndex]
  if (row) {
    handleAlarmRowClick(row)
  }
}

const syncByTimeWindow = debounce(async () => {
  stopPlayback()
  await Promise.all([
    fetchMapLayersByViewport(),
    loadRiskRegions()
  ])
  if (spatialFilterGeometry.value) {
    const response = await dashboardApi.getSelectionSummary({
      geometry: spatialFilterGeometry.value,
      windowHours: timeWindowToHours()
    })
    selectionSummary.value = response?.data || null
  }
}, 250)

watch(timeWindow, () => {
  syncTimeWindowStepByValue()
  syncByTimeWindow()
})

watch(() => layerConfigs.value.map(item => `${item.key}:${item.opacity}:${item.visible}`).join('|'), () => {
  applyLayerStyles()
})

watch(playbackRows, (rows) => {
  if (!rows.length) {
    playbackScrubber.value = 0
    playbackIndex.value = 0
    return
  }
  const clampIndex = Math.max(0, Math.min(playbackMax.value, playbackScrubber.value))
  playbackScrubber.value = clampIndex
  playbackIndex.value = clampIndex
})

onMounted(async () => {
  syncTimeWindowStepByValue()
  updateClock()
  clockTimer = setInterval(updateClock, 1000)
  await Promise.all([
    loadOverview(),
    fetchMapLayersByViewport(),
    loadRiskRegions()
  ])
})

onUnmounted(() => {
  stopPlayback()
  if (mapLayerAbortController) {
    mapLayerAbortController.abort()
    mapLayerAbortController = null
  }
  if (clockTimer) clearInterval(clockTimer)
  clearDrawingInteractions()
  const map = olMapRef.value
  if (map) {
    if (mapMoveHandler) map.un('moveend', mapMoveHandler)
    if (mapClickHandler) map.un('singleclick', mapClickHandler)
    if (mapHoverHandler) map.un('pointermove', mapHoverHandler)
    const viewport = map.getViewport?.()
    if (viewport && mapLeaveHandler) {
      viewport.removeEventListener('pointerleave', mapLeaveHandler)
    }
    const dashboardLayers = map.getLayers().getArray().filter(layer => layer.get('module') === 'dashboard')
    dashboardLayers.forEach(layer => map.removeLayer(layer))
  }
})

function debounce(fn, wait = 300) {
  let timer = null
  return (...args) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn(...args), wait)
  }
}
</script>

<style scoped>
.dashboard-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background:
    radial-gradient(circle at 16% 6%, rgba(230, 199, 156, 0.24), transparent 24%),
    radial-gradient(circle at 88% 0%, rgba(255, 232, 201, 0.24), transparent 22%),
    linear-gradient(180deg, #fffdf8 0%, #fbf6ee 54%, #f6efe4 100%);
  gap: 12px;
  padding: 12px;
}

.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 68px;
  padding: 10px 18px;
  border: 1px solid rgba(219, 196, 162, 0.82);
  border-radius: 18px;
  background:
    linear-gradient(180deg, rgba(255, 252, 246, 0.98) 0%, rgba(250, 244, 236, 0.98) 100%);
  backdrop-filter: blur(8px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.65),
    0 14px 30px rgba(120, 95, 62, 0.08);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 18px;
  min-width: 0;
}

.header-left h1 {
  margin: 0;
  font-size: 30px;
  color: #684927;
  letter-spacing: 1px;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.6);
}

.main-nav {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.nav-item {
  padding: 10px 18px;
  border-radius: 12px;
  color: rgba(111, 81, 47, 0.78);
  border: 1px solid transparent;
  text-decoration: none;
  font-size: 15px;
  font-weight: 600;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
  background: linear-gradient(180deg, rgba(255, 249, 239, 0.92), rgba(246, 236, 222, 0.92));
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nav-item--primary {
  gap: 10px;
}

.nav-item__icon {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.nav-item__icon svg {
  width: 100%;
  height: 100%;
}

.nav-item:hover {
  color: #6f4f2c;
  border-color: rgba(194, 158, 108, 0.5);
  background: linear-gradient(180deg, rgba(255, 245, 229, 0.98), rgba(244, 229, 208, 0.96));
}

.nav-item.router-link-active {
  color: #fffdf8;
  border-color: rgba(188, 135, 73, 0.5);
  background: linear-gradient(180deg, rgba(215, 177, 125, 0.98), rgba(183, 129, 64, 0.96));
  box-shadow:
    inset 0 1px 0 rgba(255, 244, 221, 0.32),
    0 0 18px rgba(185, 134, 75, 0.18);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.clock {
  font-family: var(--font-number);
  font-size: 13px;
  color: rgba(122, 94, 60, 0.82);
}

.user-chip {
  padding: 8px 14px;
  border-radius: 999px;
  background: rgba(255, 248, 239, 0.96);
  color: #6c4d2b;
  cursor: pointer;
  border: 1px solid rgba(215, 194, 164, 0.7);
}

.dashboard-main {
  flex: 1;
  min-height: 0;
}

.map-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}

.map-view {
  width: 100%;
  height: 100%;
}

.map-topbar {
  position: absolute;
  top: 18px;
  left: 18px;
  right: 88px;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.map-title-group {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  border: 1px solid rgba(215, 194, 164, 0.74);
  background: rgba(255, 250, 243, 0.92);
  color: #6a4b2a;
  backdrop-filter: blur(8px);
}

.map-title-group strong {
  font-size: 15px;
  font-weight: 700;
}

.map-title-label {
  display: inline-flex;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(220, 194, 152, 0.28);
  color: rgba(122, 94, 60, 0.82);
  font-size: 12px;
}

.map-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.map-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 999px;
  border: 1px solid rgba(215, 194, 164, 0.7);
  background: rgba(255, 250, 243, 0.9);
  color: rgba(111, 81, 47, 0.82);
  cursor: pointer;
  font-size: 13px;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
}

.map-chip--active {
  color: #fffdf8;
  border-color: rgba(188, 135, 73, 0.5);
  background: linear-gradient(180deg, rgba(215, 177, 125, 0.98), rgba(183, 129, 64, 0.96));
  box-shadow: 0 0 16px rgba(185, 134, 75, 0.18);
}

.map-chip__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: 0 0 8px currentColor;
}

.map-badge {
  position: absolute;
  left: 18px;
  bottom: 152px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 250, 243, 0.94);
  color: rgba(103, 78, 49, 0.88);
  border: 1px solid rgba(215, 194, 164, 0.74);
  font-size: 12px;
  backdrop-filter: blur(8px);
}

.timeline-strip {
  position: absolute;
  left: 18px;
  right: 18px;
  bottom: 18px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid rgba(80, 178, 255, 0.18);
  background: rgba(8, 34, 63, 0.9);
  backdrop-filter: blur(6px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 14px 28px rgba(0, 0, 0, 0.26);
}

.timeline-row {
  display: grid;
  grid-template-columns: 68px 1fr auto;
  align-items: center;
  gap: 10px;
}

.timeline-label {
  color: rgba(196, 230, 255, 0.68);
  font-size: 12px;
  white-space: nowrap;
}

.timeline-indicator {
  min-width: 48px;
  text-align: right;
  color: rgba(228, 247, 255, 0.84);
  font-size: 12px;
  font-family: var(--font-number);
}

.side-wrap {
  padding: 14px;
}

.dashboard-column {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 100%;
}

.dashboard-column--left {
  padding-bottom: 6px;
}

.section-card {
  border-radius: 16px;
  border: 1px solid rgba(80, 178, 255, 0.18);
  background: linear-gradient(180deg, rgba(10, 35, 63, 0.84), rgba(6, 21, 42, 0.88));
  box-shadow: inset 0 1px 0 rgba(117, 219, 255, 0.04);
}

.ops-section-card {
  padding: 14px;
}

.ops-section-card--grow {
  flex: 1;
  min-height: 0;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.section-title {
  margin: 0;
  color: #ffffff;
  font-size: 18px;
  font-weight: 700;
}

.section-subtitle {
  color: rgba(197, 232, 255, 0.68);
  font-size: 12px;
}

.overview-grid,
.demand-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.overview-card,
.demand-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid rgba(80, 178, 255, 0.14);
  background: linear-gradient(180deg, rgba(12, 41, 74, 0.82), rgba(8, 26, 48, 0.84));
  transition: transform var(--gis-duration-fast) var(--gis-ease-standard);
  overflow: hidden;
}

.overview-card::before,
.demand-card::before,
.footer-stat::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 24%, transparent), transparent 62%);
  opacity: 0.7;
  pointer-events: none;
}

.overview-card:hover,
.demand-card:hover {
  transform: translateY(-1px);
}

.overview-card__icon,
.overview-card__content,
.demand-card__label,
.demand-card__value,
.demand-card__note {
  position: relative;
  z-index: 1;
}

.overview-card__icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  color: #ffffff;
  font-size: 18px;
  font-weight: 700;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent);
}

.overview-card__content {
  min-width: 0;
}

.overview-card__label,
.demand-card__label {
  font-size: 12px;
  color: rgba(198, 230, 255, 0.7);
}

.overview-card__value,
.demand-card__value {
  display: block;
  margin-top: 6px;
  font-size: 26px;
  font-weight: 700;
  color: #ffffff;
  font-family: var(--font-number);
}

.demand-card__note {
  display: block;
  margin-top: 8px;
  font-size: 11px;
  color: rgba(198, 230, 255, 0.58);
}

.service-breakdown,
.ranking-list,
.activity-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.service-breakdown__row,
.ranking-row,
.activity-row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(80, 178, 255, 0.14);
  background: rgba(10, 41, 74, 0.62);
  color: inherit;
}

.ranking-row,
.activity-row {
  cursor: pointer;
}

.service-breakdown__label,
.ranking-row__name,
.activity-row__content {
  color: rgba(224, 244, 255, 0.82);
  font-size: 13px;
  text-align: left;
}

.service-breakdown__track,
.ranking-row__bar {
  position: relative;
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(92, 164, 233, 0.14);
}

.service-breakdown__track i,
.ranking-row__bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
}

.ranking-row__bar i {
  background: linear-gradient(90deg, #37d7ff, #2a6dff);
}

.service-breakdown__value,
.ranking-row__value {
  color: #f2fbff;
  font-size: 16px;
  font-family: var(--font-number);
}

.health-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 8px 0 2px;
}

.health-card__inner strong {
  display: block;
  color: #ffffff;
  font-size: 24px;
  font-family: var(--font-number);
  text-align: center;
}

.health-card__inner span {
  display: block;
  margin-top: 6px;
  color: rgba(193, 231, 255, 0.7);
  font-size: 12px;
  text-align: center;
}

.health-card__stars {
  display: flex;
  gap: 6px;
  font-size: 20px;
  color: rgba(255, 190, 95, 0.24);
}

.health-card__stars .is-active {
  color: #ffbf5d;
  text-shadow: 0 0 10px rgba(255, 190, 95, 0.28);
}

.activity-row {
  grid-template-columns: auto 1fr auto;
  text-align: left;
}

.activity-row__time {
  color: rgba(192, 231, 255, 0.66);
  font-size: 12px;
  font-family: var(--font-number);
}

.activity-row__action {
  color: #48c7ff;
  font-size: 12px;
}

.footer-stats {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.footer-stat {
  position: relative;
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid rgba(80, 178, 255, 0.18);
  background: linear-gradient(180deg, rgba(10, 35, 63, 0.76), rgba(6, 21, 42, 0.8));
  overflow: hidden;
}

.footer-stat__label,
.footer-stat__value,
.footer-stat__meta {
  position: relative;
  z-index: 1;
}

.footer-stat__label {
  display: block;
  font-size: 12px;
  color: rgba(194, 230, 255, 0.7);
}

.footer-stat__value {
  display: block;
  margin-top: 10px;
  font-size: 28px;
  font-weight: 700;
  color: #ffffff;
  font-family: var(--font-number);
}

.footer-stat__meta {
  display: block;
  margin-top: 8px;
  font-size: 12px;
  color: rgba(194, 230, 255, 0.56);
}

.clickable {
  cursor: pointer;
}

.layer-toolbar {
  margin-bottom: 10px;
  font-size: 13px;
  color: rgba(190, 230, 255, 0.72);
}

.layer-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.layer-row {
  padding: 10px;
  border: 1px solid rgba(80, 178, 255, 0.18);
  border-radius: 12px;
  background: rgba(10, 35, 63, 0.72);
}

.layer-main {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.legend-swatch {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(190, 230, 255, 0.36);
}

.layer-name {
  font-weight: 600;
  color: #ffffff;
}

.layer-legend {
  font-size: 12px;
  color: rgba(190, 230, 255, 0.68);
}

.layer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-section {
  margin-top: 14px;
}

.detail-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #ffffff;
}

.empty-detail {
  color: rgba(190, 230, 255, 0.68);
  font-size: 13px;
}

@media (max-width: 1200px) {
  .overview-grid,
  .demand-card-grid,
  .footer-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .map-badge {
    bottom: 168px;
  }

  .map-topbar {
    right: 18px;
  }

}

@media (max-width: 900px) {
  .dashboard-page {
    padding: 8px;
  }

  .dashboard-header {
    flex-wrap: wrap;
    padding: 12px;
  }

  .header-left {
    flex-direction: column;
    align-items: flex-start;
  }

  .header-left h1 {
    font-size: 24px;
  }

  .timeline-row {
    grid-template-columns: 1fr;
    gap: 6px;
  }

  .timeline-indicator {
    text-align: left;
  }

  .map-badge {
    position: static;
    margin: 10px;
    width: fit-content;
  }

  .map-topbar {
    position: static;
    padding: 14px 14px 0;
  }

  .footer-stats {
    grid-template-columns: 1fr;
  }
}

/* Light Blue Visual Refresh */
.dashboard-page {
  background:
    radial-gradient(circle at 16% 6%, rgba(145, 205, 255, 0.16), transparent 24%),
    radial-gradient(circle at 88% 3%, rgba(220, 240, 255, 0.48), transparent 22%),
    linear-gradient(180deg, #f8fbff 0%, #f2f8ff 52%, #edf4ff 100%);
}

.dashboard-header,
.map-wrap,
.section-card,
.overview-card,
.demand-card,
.footer-stat,
.layer-row,
.health-card,
.ranking-row,
.activity-row,
.service-breakdown__row {
  border-color: rgba(188, 210, 242, 0.82);
  box-shadow: 0 14px 28px rgba(101, 154, 223, 0.08);
}

.dashboard-header,
.map-wrap,
.section-card,
.footer-stat,
.health-card,
.ranking-row,
.activity-row,
.service-breakdown__row,
.layer-row,
.clock,
.user-chip,
.map-badge,
.timeline-strip {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 248, 255, 0.94));
}

.header-left h1,
.section-title,
.map-title-group strong,
.footer-stat__value,
.overview-card__value,
.demand-card__value,
.health-card__inner strong,
.layer-name,
.detail-title,
.empty-detail {
  color: var(--gis-text-primary);
}

.nav-item,
.map-chip {
  color: var(--gis-text-secondary);
  border-color: rgba(188, 210, 242, 0.74);
  background: rgba(255, 255, 255, 0.84);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nav-item:hover,
.map-chip:hover {
  color: var(--gis-accent-strong);
  border-color: rgba(124, 172, 237, 0.86);
  background: rgba(244, 249, 255, 0.98);
}

.nav-item.router-link-active,
.map-chip--active {
  color: #fff;
  border-color: rgba(92, 161, 246, 0.6);
  background: linear-gradient(180deg, #7cc2ff 0%, #3b82f6 100%);
  box-shadow: 0 12px 22px rgba(59, 130, 246, 0.2);
}

.map-title-label,
.section-subtitle,
.overview-card__label,
.demand-card__label,
.demand-card__note,
.footer-stat__label,
.footer-stat__meta,
.service-breakdown__label,
.ranking-row__name,
.activity-row__time,
.activity-row__content,
.layer-legend,
.clock,
.user-chip,
.map-badge,
.timeline-label,
.timeline-indicator {
  color: var(--gis-text-muted);
}

.map-title-group,
.map-topbar {
  background: transparent;
}

.overview-card,
.demand-card,
.footer-stat,
.ranking-row,
.activity-row,
.service-breakdown__row,
.layer-row,
.health-card {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(244, 249, 255, 0.94));
}

.overview-card::before,
.demand-card::before,
.footer-stat::before {
  opacity: 0.5;
}

.overview-card__icon {
  color: var(--gis-accent-strong);
  background: rgba(90, 168, 255, 0.14);
  box-shadow: inset 0 0 0 1px rgba(90, 168, 255, 0.22);
}

.service-breakdown__track,
.ranking-row__bar {
  background: rgba(188, 210, 242, 0.34);
}

.side-wrap,
.dashboard-column {
  background: transparent;
}
</style>

