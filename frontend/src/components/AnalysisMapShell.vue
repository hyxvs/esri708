<template>
  <div class="analysis-shell" :class="{ 'analysis-shell--side-collapsed': sideCollapsed }">
    <header v-if="showHeader" class="analysis-shell__topbar">
      <div class="analysis-shell__brand">
        <span class="analysis-shell__brand-dot" />
        <span class="analysis-shell__title">{{ title }}</span>
      </div>

      <nav v-if="showModuleNav" class="analysis-shell__module-nav">
        <router-link
          v-for="(item, index) in moduleLinks"
          :key="item.path"
          class="analysis-shell__module-link"
          :class="{ 'analysis-shell__module-link--primary': index === 0 }"
          :to="item.path"
        >
          <span v-if="index === 0" class="analysis-shell__module-link-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="7" height="7" rx="1"/>
              <rect x="14" y="3" width="7" height="7" rx="1"/>
              <rect x="3" y="14" width="7" height="7" rx="1"/>
              <rect x="14" y="14" width="7" height="7" rx="1"/>
            </svg>
          </span>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="analysis-shell__extra">
        <slot name="subtitle" />
      </div>
    </header>

    <section class="analysis-shell__stage" :style="{ minHeight: minMapHeight }">
      <aside
        v-if="showLeftPanel"
        class="analysis-shell__left"
        :style="{ width: leftPanelWidth }"
      >
        <slot v-if="$slots.left" name="left" />
        <slot v-else-if="$slots.footer" name="footer" />
        <div v-else class="analysis-shell__left-placeholder">
          <h3>{{ title }}</h3>
          <p>暂无统计图表数据。</p>
        </div>
      </aside>

      <div ref="mapAreaRef" class="analysis-shell__map-area">
        <div ref="mapViewportRef" class="analysis-shell__map">
          <slot name="map" />
        </div>

        <div v-if="hasMapActionDock" class="analysis-shell__map-action-dock">
          <el-tooltip
            v-if="canOpenTools"
            effect="light"
            placement="left"
            popper-class="gis-tool-tooltip"
          >
            <template #content>
              <div class="gis-tool-tooltip__content">
                <strong>{{ toolsOpen ? '收起工具栏' : '打开工具栏' }}</strong>
                <span>集中使用底图切换、分析执行、导出和筛选操作。</span>
              </div>
            </template>
            <button
              class="analysis-shell__dock-btn"
              :class="{ 'analysis-shell__dock-btn--active': toolsOpen }"
              type="button"
              @click="toolsOpen = !toolsOpen"
            >
              <span class="analysis-shell__dock-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M5 7h14" />
                  <path d="M5 12h14" />
                  <path d="M5 17h10" />
                  <circle cx="17" cy="17" r="2" fill="currentColor" stroke="none" />
                </svg>
              </span>
            </button>
          </el-tooltip>

          <el-tooltip
            v-if="canToggleSidePanel"
            effect="light"
            placement="left"
            popper-class="gis-tool-tooltip"
          >
            <template #content>
              <div class="gis-tool-tooltip__content">
                <strong>{{ sideCollapsed ? '展开结果面板' : '收起结果面板' }}</strong>
                <span>查看或收起右侧分析表格、排行和结果统计。</span>
              </div>
            </template>
            <button
              class="analysis-shell__dock-btn"
              :class="{ 'analysis-shell__dock-btn--active': !sideCollapsed }"
              type="button"
              @click="toggleSidePanel"
            >
              <span class="analysis-shell__dock-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M6 6h4v12H6z" />
                  <path d="M14 8l4 4-4 4" :fill="sideCollapsed ? 'none' : 'currentColor'" />
                </svg>
              </span>
            </button>
          </el-tooltip>

          <el-tooltip
            v-if="enableMapExport"
            effect="light"
            placement="left"
            popper-class="gis-tool-tooltip"
          >
            <template #content>
              <div class="gis-tool-tooltip__content">
                <strong>导出 JPG 图层</strong>
                <span>输出当前分析结果的高清图层快照。</span>
              </div>
            </template>
            <button
              class="analysis-shell__dock-btn"
              type="button"
              :disabled="exportingMap"
              @click="exportMapAsJpg"
            >
              <span class="analysis-shell__dock-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 5v9" />
                  <path d="M8.5 10.5 12 14l3.5-3.5" />
                  <path d="M6 17h12" />
                </svg>
              </span>
            </button>
          </el-tooltip>
        </div>

        <transition name="tool-panel">
          <section v-if="toolsOpen && ($slots.toolbar || enableMapExport)" class="analysis-shell__tool-panel">
            <header class="analysis-shell__tool-panel-header">
              <span>工具栏</span>
              <el-button text size="small" @click="toolsOpen = false">收起</el-button>
            </header>
            <div class="analysis-shell__tool-panel-content">
              <slot name="toolbar" />
              <ToolbarActionButton
                v-if="enableMapExport"
                icon="export"
                size="small"
                :loading="exportingMap"
                @click="exportMapAsJpg"
              >
                导出分析图(JPG)
              </ToolbarActionButton>
            </div>
          </section>
        </transition>
      </div>

      <aside
        v-show="!sideCollapsed && $slots.side"
        class="analysis-shell__right"
        :style="{ width: rightPanelWidth }"
      >
        <slot name="side" />
      </aside>
    </section>

    <footer v-if="showBottomFooter && $slots.footer" class="analysis-shell__footer">
      <slot name="footer" />
    </footer>

    <slot name="extra" />
  </div>
</template>

<script setup>
import { computed, nextTick, ref, useSlots, watch } from 'vue'
import { ElMessage } from 'element-plus'
import ToolbarActionButton from '@/components/ToolbarActionButton.vue'

const props = defineProps({
  title: {
    type: String,
    default: ''
  },
  showHeader: {
    type: Boolean,
    default: true
  },
  showModuleNav: {
    type: Boolean,
    default: true
  },
  showBottomFooter: {
    type: Boolean,
    default: false
  },
  hideLeftPanel: {
    type: Boolean,
    default: false
  },
  leftPanelWidth: {
    type: String,
    default: '320px'
  },
  allowSideCollapse: {
    type: Boolean,
    default: true
  },
  rightPanelWidth: {
    type: String,
    default: '420px'
  },
  minMapHeight: {
    type: String,
    default: '520px'
  },
  defaultSideCollapsed: {
    type: Boolean,
    default: false
  },
  defaultToolsOpen: {
    type: Boolean,
    default: false
  },
  enableMapExport: {
    type: Boolean,
    default: true
  },
  exportFilePrefix: {
    type: String,
    default: ''
  },
  exportScale: {
    type: Number,
    default: 2
  },
  exportJpegQuality: {
    type: Number,
    default: 0.95
  }
})

const slots = useSlots()
const sideCollapsed = ref(props.defaultSideCollapsed)
const toolsOpen = ref(props.defaultToolsOpen)
const exportingMap = ref(false)
const mapAreaRef = ref(null)
const mapViewportRef = ref(null)

watch(() => props.defaultToolsOpen, (value) => {
  toolsOpen.value = value
})

const showLeftPanel = computed(() => {
  if (props.hideLeftPanel) return false
  return Boolean(slots.left || slots.footer)
})

const canOpenTools = computed(() => Boolean(slots.toolbar || props.enableMapExport))
const canToggleSidePanel = computed(() => Boolean(props.allowSideCollapse && slots.side))
const hasMapActionDock = computed(() => canOpenTools.value || canToggleSidePanel.value)

const moduleLinks = [
  { path: '/dashboard', label: '综合驾驶舱' },
  { path: '/spatial-governance', label: '空间治理' },
  { path: '/prediction-warning', label: '预测预警' },
  { path: '/emergency-response', label: '应急响应' },
  { path: '/service-coverage', label: '服务覆盖' }
]

function timestampString() {
  const now = new Date()
  const pad = value => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

function sanitizeFileName(name) {
  return String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
}

function toggleSidePanel() {
  if (!canToggleSidePanel.value) return
  sideCollapsed.value = !sideCollapsed.value
}

function parseCanvasTransform(transform) {
  if (!transform || transform === 'none') return null
  const matrixMatch = transform.match(/^matrix\(([^)]+)\)$/)
  if (matrixMatch) {
    const values = matrixMatch[1].split(',').map(value => Number(value.trim()))
    if (values.length === 6 && values.every(value => Number.isFinite(value))) {
      return values
    }
  }
  const matrix3dMatch = transform.match(/^matrix3d\(([^)]+)\)$/)
  if (matrix3dMatch) {
    const values = matrix3dMatch[1].split(',').map(value => Number(value.trim()))
    if (values.length === 16 && values.every(value => Number.isFinite(value))) {
      return [values[0], values[1], values[4], values[5], values[12], values[13]]
    }
  }
  return null
}

function drawCanvasToContext(ctx, canvas, style, scale = 1) {
  const matrix = parseCanvasTransform(style.transform)
  if (matrix) {
    ctx.setTransform(
      matrix[0] * scale,
      matrix[1] * scale,
      matrix[2] * scale,
      matrix[3] * scale,
      matrix[4] * scale,
      matrix[5] * scale
    )
    ctx.drawImage(canvas, 0, 0)
    return
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const left = Number.parseFloat(style.left || '0')
  const top = Number.parseFloat(style.top || '0')
  const width = Number.parseFloat(style.width || String(canvas.width))
  const height = Number.parseFloat(style.height || String(canvas.height))
  const targetX = Number.isFinite(left) ? left : 0
  const targetY = Number.isFinite(top) ? top : 0
  const targetW = Number.isFinite(width) && width > 0 ? width : canvas.width
  const targetH = Number.isFinite(height) && height > 0 ? height : canvas.height
  ctx.drawImage(canvas, targetX * scale, targetY * scale, targetW * scale, targetH * scale)
}

async function exportMapAsJpg() {
  if (exportingMap.value) return

  const mapViewport = mapViewportRef.value
  if (!mapViewport) {
    ElMessage.warning('当前页面未找到地图容器，无法导出')
    return
  }

  exportingMap.value = true
  try {
    await nextTick()
    await new Promise(resolve => requestAnimationFrame(() => resolve()))

    const width = Math.round(mapViewport.clientWidth)
    const height = Math.round(mapViewport.clientHeight)
    if (!width || !height) {
      ElMessage.warning('地图未完成渲染，请稍后重试')
      return
    }
    const scale = Math.min(4, Math.max(1, Number(props.exportScale) || 2))
    const jpegQuality = Math.min(1, Math.max(0.7, Number(props.exportJpegQuality) || 0.95))

    const canvases = Array.from(mapViewport.querySelectorAll('canvas'))
      .filter(canvas => canvas.width > 0 && canvas.height > 0)

    if (!canvases.length) {
      ElMessage.warning('未检测到可导出的图层')
      return
    }

    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = Math.max(1, Math.round(width * scale))
    exportCanvas.height = Math.max(1, Math.round(height * scale))
    const ctx = exportCanvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      ElMessage.error('导出失败：无法创建绘图上下文')
      return
    }

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height)

    canvases.forEach(canvas => {
      const style = window.getComputedStyle(canvas)
      if (style.display === 'none' || style.visibility === 'hidden') return
      const opacity = Number.parseFloat(style.opacity || '1')
      const parentOpacity = canvas.parentElement
        ? Number.parseFloat(window.getComputedStyle(canvas.parentElement).opacity || '1')
        : 1
      const globalAlpha = (Number.isFinite(opacity) ? opacity : 1) * (Number.isFinite(parentOpacity) ? parentOpacity : 1)
      if (globalAlpha <= 0) return

      ctx.save()
      ctx.globalAlpha = Math.min(1, Math.max(0, globalAlpha))

      const backgroundColor = canvas.parentElement
        ? window.getComputedStyle(canvas.parentElement).backgroundColor
        : ''
      if (backgroundColor && backgroundColor !== 'rgba(0, 0, 0, 0)' && backgroundColor !== 'transparent') {
        const matrix = parseCanvasTransform(style.transform)
        if (matrix) {
          ctx.setTransform(
            matrix[0] * scale,
            matrix[1] * scale,
            matrix[2] * scale,
            matrix[3] * scale,
            matrix[4] * scale,
            matrix[5] * scale
          )
          ctx.fillStyle = backgroundColor
          ctx.fillRect(0, 0, canvas.width, canvas.height)
        }
      }

      drawCanvasToContext(ctx, canvas, style, scale)
      ctx.restore()
    })

    const dataUrl = exportCanvas.toDataURL('image/jpeg', jpegQuality)
    const anchor = document.createElement('a')
    const baseName = sanitizeFileName(props.exportFilePrefix || props.title || 'analysis-map')
    anchor.download = `${baseName || 'analysis-map'}-${timestampString()}.jpg`
    anchor.href = dataUrl
    anchor.click()
    ElMessage.success('分析图层已导出为 JPG')
  } catch (error) {
    console.error('export map as jpg failed:', error)
    ElMessage.error('导出失败，请检查底图跨域配置后重试')
  } finally {
    exportingMap.value = false
  }
}
</script>

<style scoped>
.analysis-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  gap: 12px;
  padding: 12px;
  background:
    radial-gradient(circle at 14% 10%, rgba(145, 205, 255, 0.16), transparent 26%),
    radial-gradient(circle at 88% 2%, rgba(221, 241, 255, 0.42), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f2f8ff 52%, #edf4ff 100%);
  border-radius: 24px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.62),
    0 20px 42px rgba(88, 140, 210, 0.12);
  overflow: hidden;
}

.analysis-shell__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 58px;
  padding: 10px 18px;
  border: 1px solid rgba(196, 216, 245, 0.86);
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(244, 249, 255, 0.96) 100%);
  backdrop-filter: blur(10px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.8),
    0 12px 28px rgba(103, 146, 209, 0.1);
}

.analysis-shell__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-shrink: 0;
}

.analysis-shell__brand-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: linear-gradient(180deg, #8dd2ff 0%, #4f91ff 100%);
  box-shadow: 0 0 14px rgba(79, 145, 255, 0.28);
}

.analysis-shell__title {
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.6px;
  color: var(--gis-text-primary);
  white-space: nowrap;
}

.analysis-shell__module-nav {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 8px;
  overflow-x: auto;
}

.analysis-shell__module-link {
  padding: 10px 16px;
  border-radius: 14px;
  text-decoration: none;
  color: var(--gis-text-secondary);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  border: 1px solid transparent;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
  background: rgba(255, 255, 255, 0.78);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.analysis-shell__module-link--primary {
  gap: 10px;
}

.analysis-shell__module-link-icon {
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.analysis-shell__module-link-icon svg {
  width: 100%;
  height: 100%;
}

.analysis-shell__module-link:hover {
  color: var(--gis-accent-strong);
  border-color: rgba(180, 208, 244, 0.86);
  background: rgba(244, 249, 255, 0.98);
  box-shadow: 0 8px 18px rgba(101, 154, 223, 0.1);
}

.analysis-shell__module-link.router-link-active {
  color: #fff;
  border-color: rgba(92, 161, 246, 0.52);
  background: linear-gradient(180deg, #7cc2ff 0%, #3b82f6 100%);
  box-shadow:
    inset 0 1px 0 rgba(240, 248, 255, 0.35),
    0 10px 22px rgba(59, 130, 246, 0.22);
}

.analysis-shell__extra {
  flex-shrink: 0;
  min-height: 30px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--gis-text-muted);
}

.analysis-shell__stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: stretch;
  gap: 12px;
}

.analysis-shell__left,
.analysis-shell__right {
  min-height: 0;
  overflow: auto;
  border-radius: 20px;
  border: 1px solid rgba(196, 216, 245, 0.86);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(243, 248, 255, 0.96) 100%);
  backdrop-filter: blur(12px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.8),
    0 14px 28px rgba(103, 146, 209, 0.08);
}

.analysis-shell__left {
  padding: 14px;
}

.analysis-shell__left-placeholder {
  border-radius: 16px;
  border: 1px solid rgba(198, 218, 246, 0.84);
  background: rgba(247, 251, 255, 0.92);
  padding: 16px;
}

.analysis-shell__left-placeholder h3 {
  margin: 0;
  font-size: 17px;
  color: var(--gis-text-primary);
}

.analysis-shell__left-placeholder p {
  margin: 10px 0 0;
  line-height: 1.6;
  color: var(--gis-text-secondary);
  font-size: 13px;
}

.analysis-shell__map-area {
  position: relative;
  min-height: inherit;
}

.analysis-shell__map {
  height: 100%;
  min-height: inherit;
  overflow: hidden;
  border-radius: 22px;
  border: 1px solid rgba(196, 216, 245, 0.9);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(241, 247, 255, 0.96));
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.72),
    0 16px 32px rgba(103, 146, 209, 0.1);
}

.analysis-shell__map-action-dock {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.analysis-shell__dock-btn {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  border: 1px solid rgba(192, 214, 244, 0.88);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(242, 248, 255, 0.94));
  color: var(--gis-text-primary);
  box-shadow: 0 12px 24px rgba(86, 135, 207, 0.16);
  cursor: pointer;
  transition:
    transform var(--gis-duration-fast) var(--gis-ease-standard),
    border-color var(--gis-duration-fast) var(--gis-ease-standard),
    box-shadow var(--gis-duration-fast) var(--gis-ease-standard),
    background var(--gis-duration-fast) var(--gis-ease-standard);
}

.analysis-shell__dock-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(94, 154, 238, 0.84);
  background: linear-gradient(180deg, rgba(246, 251, 255, 1), rgba(234, 244, 255, 0.98));
  box-shadow: 0 14px 28px rgba(72, 127, 206, 0.2);
}

.analysis-shell__dock-btn:disabled {
  cursor: wait;
  opacity: 0.68;
}

.analysis-shell__dock-btn--active {
  border-color: rgba(92, 161, 246, 0.42);
  background: linear-gradient(180deg, rgba(129, 200, 255, 0.98), rgba(59, 130, 246, 0.96));
  color: #fff;
  box-shadow: 0 12px 24px rgba(59, 130, 246, 0.24);
}

.analysis-shell__dock-icon {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.analysis-shell__dock-icon svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.analysis-shell__tool-panel {
  position: absolute;
  top: 14px;
  right: 68px;
  z-index: 31;
  width: 260px;
  max-height: calc(100% - 28px);
  overflow: auto;
  border-radius: 18px;
  border: 1px solid rgba(196, 216, 245, 0.86);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(243, 248, 255, 0.98) 100%);
  box-shadow: 0 18px 34px rgba(103, 146, 209, 0.14);
  padding: 12px;
}

.analysis-shell__tool-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(202, 220, 246, 0.82);
  color: var(--gis-text-primary);
  font-size: 13px;
  font-weight: 600;
}

.analysis-shell__tool-panel-content {
  display: grid;
  gap: 10px;
}

.analysis-shell__tool-panel-content :deep(.el-select),
.analysis-shell__tool-panel-content :deep(.el-input),
.analysis-shell__tool-panel-content :deep(.el-input-number),
.analysis-shell__tool-panel-content :deep(.el-date-editor),
.analysis-shell__tool-panel-content :deep(.el-radio-group),
.analysis-shell__tool-panel-content :deep(.el-checkbox-group),
.analysis-shell__tool-panel-content :deep(.el-switch) {
  width: 100% !important;
}

.analysis-shell__tool-panel-content :deep(.el-button) {
  width: auto;
  max-width: 100%;
  justify-content: flex-start;
}

.analysis-shell__tool-panel-content :deep(.toolbar-action-btn) {
  width: calc(100% - 16px);
  margin: 0 auto;
  min-height: 38px;
  padding: 7px 12px;
  border-radius: 10px;
  justify-content: flex-start;
}

.analysis-shell__tool-panel-content :deep(.el-checkbox-group),
.analysis-shell__tool-panel-content :deep(.el-radio-group) {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.analysis-shell__tool-panel-content :deep(.el-checkbox-button),
.analysis-shell__tool-panel-content :deep(.el-radio-button) {
  width: 100%;
}

.analysis-shell__tool-panel-content :deep(.el-checkbox-button__inner),
.analysis-shell__tool-panel-content :deep(.el-radio-button__inner) {
  width: 100%;
  padding: 8px 4px;
  font-size: 12px;
  text-align: center;
}

.analysis-shell__right {
  position: relative;
  transition: transform var(--gis-duration-normal) var(--gis-ease-standard);
}

.analysis-shell__footer {
  border-radius: 18px;
  border: 1px solid rgba(196, 216, 245, 0.86);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(243, 248, 255, 0.96));
  box-shadow: 0 12px 24px rgba(103, 146, 209, 0.08);
  padding: 12px;
}

.analysis-shell :deep(.el-button:not(.is-text)) {
  border-color: rgba(188, 210, 242, 0.9);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(240, 247, 255, 0.98));
  color: var(--gis-text-secondary);
}

.analysis-shell :deep(.el-button--primary) {
  border-color: rgba(92, 161, 246, 0.64);
  background: linear-gradient(180deg, #7cc2ff 0%, #3b82f6 100%);
  color: #fff;
}

.analysis-shell :deep(.el-button--warning) {
  border-color: rgba(92, 161, 246, 0.64);
  background: linear-gradient(180deg, #89ccff 0%, #58a7ff 100%);
  color: #fff;
}

.analysis-shell :deep(.el-button.is-text) {
  color: var(--gis-text-secondary);
}

.analysis-shell :deep(.el-button.is-text:hover) {
  color: var(--gis-accent-strong);
}

.analysis-shell :deep(.el-input__wrapper),
.analysis-shell :deep(.el-select__wrapper),
.analysis-shell :deep(.el-textarea__inner) {
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 0 0 1px rgba(198, 218, 246, 0.84) inset;
  color: var(--gis-text-primary);
}

.analysis-shell :deep(.el-slider__runway) {
  background: rgba(188, 210, 242, 0.42);
}

.analysis-shell :deep(.el-slider__bar) {
  background: linear-gradient(90deg, #9fd6ff 0%, #4f91ff 100%);
}

.analysis-shell :deep(.el-select__placeholder),
.analysis-shell :deep(.el-input__inner),
.analysis-shell :deep(.el-range-input),
.analysis-shell :deep(.el-textarea__inner),
.analysis-shell :deep(.el-select__selected-item),
.analysis-shell :deep(.el-radio-button__inner),
.analysis-shell :deep(.el-checkbox-button__inner) {
  color: var(--gis-text-primary);
}

.analysis-shell :deep(.el-select__caret),
.analysis-shell :deep(.el-input__suffix),
.analysis-shell :deep(.el-input-number__decrease),
.analysis-shell :deep(.el-input-number__increase) {
  color: var(--gis-text-secondary);
}

.tool-panel-enter-active,
.tool-panel-leave-active {
  transition: all 0.2s ease;
}

.tool-panel-enter-from,
.tool-panel-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 1279px) {
  .analysis-shell__stage {
    grid-template-columns: minmax(280px, 32vw) minmax(0, 1fr);
  }

  .analysis-shell__right {
    position: absolute;
    right: 8px;
    top: 8px;
    bottom: 8px;
    width: min(38vw, 460px) !important;
    z-index: 12;
  }
}

@media (max-width: 1024px) {
  .analysis-shell__stage {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .analysis-shell__left,
  .analysis-shell__right,
  .analysis-shell__map-area {
    width: 100% !important;
    min-height: 260px;
    position: static;
  }
}

@media (max-width: 767px) {
  .analysis-shell {
    border-radius: 0;
    border: none;
    box-shadow: none;
    padding: 6px;
    gap: 8px;
  }

  .analysis-shell__topbar {
    flex-wrap: wrap;
    align-items: stretch;
    gap: 6px;
  }

  .analysis-shell__title {
    font-size: 18px;
  }

  .analysis-shell__module-nav {
    width: 100%;
    order: 3;
    justify-content: flex-start;
    padding: 0;
  }

  .analysis-shell__map-action-dock {
    top: 8px;
    right: 8px;
  }

  .analysis-shell__tool-panel {
    top: 8px;
    right: 62px;
    left: 8px;
    width: auto;
    max-height: 50vh;
  }
}
</style>
