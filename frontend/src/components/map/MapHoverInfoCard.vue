<template>
  <transition name="hover-card-fade">
    <div
      v-if="info"
      class="amap-info-window"
      :class="{ 'amap-info-window--interactive': closable, 'amap-info-window--dragging': isDragging }"
      :style="positionStyle"
    >
      <div class="amap-info-window__arrow"></div>
      
      <div 
        class="amap-info-window__header" 
        @mousedown="handleMouseDown"
        :class="{ 'amap-info-window__header--draggable': !isDragging }"
      >
        <div class="amap-info-window__search-box">
          <span class="amap-info-window__search-icon">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.35-4.35"/>
            </svg>
          </span>
          <span class="amap-info-window__search-text">{{ info.title || '图层信息' }}</span>
          <span class="amap-info-window__close-icon" @click.stop="emit('close')">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </span>
        </div>
      </div>

      <div class="amap-info-window__body">
        <div class="amap-info-window__address">
          <span class="amap-info-window__address-icon">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
          </span>
          <span class="amap-info-window__address-text">{{ getAddressText() }}</span>
        </div>

        <div v-if="info.metrics?.length" class="amap-info-window__metrics">
          <div
            v-for="item in info.metrics.slice(0, 4)"
            :key="item.label"
            class="amap-info-window__metric"
          >
            <span class="amap-info-window__metric-label">{{ item.label }}</span>
            <span class="amap-info-window__metric-value">{{ item.value }}</span>
          </div>
        </div>

        <dl v-if="info.details?.length" class="amap-info-window__details">
          <div
            v-for="item in info.details.slice(0, 6)"
            :key="item.label"
            class="amap-info-window__detail-row"
          >
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}</dd>
          </div>
        </dl>

        <div v-if="info.detailRoute?.length" class="amap-info-window__route">
          <div class="amap-info-window__route-header">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 20V10"/>
              <path d="M18 20V4"/>
              <path d="M6 20v-6"/>
            </svg>
            <span>路线详情</span>
          </div>
          <div class="amap-info-window__route-list">
            <div
              v-for="item in info.detailRoute"
              :key="item.step"
              class="amap-info-window__route-item"
            >
              <span class="amap-info-window__route-step">{{ item.step }}</span>
              <div class="amap-info-window__route-content">
                <span :class="['amap-info-window__route-action', item.action]">{{ item.action }}</span>
                <span class="amap-info-window__route-desc">{{ item.description }}</span>
              </div>
              <span v-if="item.distance" class="amap-info-window__route-distance">{{ item.distance }}米</span>
            </div>
          </div>
        </div>
      </div>

      <div class="amap-info-window__side-btn" @click.stop="handleNavigate">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="white" stroke-width="2">
          <path d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
        </svg>
      </div>
    </div>
  </transition>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps({
  info: {
    type: Object,
    default: null
  },
  closable: {
    type: Boolean,
    default: false
  },
  position: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['close', 'position-update'])

const isDragging = ref(false)
const dragOffset = ref({ x: 0, y: 0 })
const dragPosition = ref({ x: 0, y: 0 })

const positionStyle = computed(() => {
  const x = isDragging.value ? dragPosition.value.x : Number(props.position?.x || 0)
  const y = isDragging.value ? dragPosition.value.y : Number(props.position?.y || 0)
  return {
    left: `${x}px`,
    top: `${y}px`
  }
})

function handleMouseDown(e) {
  e.stopPropagation()
  isDragging.value = true
  dragOffset.value = {
    x: e.clientX - (isDragging.value ? dragPosition.value.x : Number(props.position?.x || 0)),
    y: e.clientY - (isDragging.value ? dragPosition.value.y : Number(props.position?.y || 0))
  }
  dragPosition.value = {
    x: Number(props.position?.x || 0),
    y: Number(props.position?.y || 0)
  }
  
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', handleMouseUp)
}

function handleMouseMove(e) {
  if (!isDragging.value) return
  const container = document.querySelector('.map-view') || document.querySelector('.map-wrap')
  const maxX = container?.clientWidth - 340 || window.innerWidth - 340
  const maxY = container?.clientHeight - 280 || window.innerHeight - 280
  
  dragPosition.value = {
    x: Math.max(0, Math.min(e.clientX - dragOffset.value.x, maxX)),
    y: Math.max(0, Math.min(e.clientY - dragOffset.value.y, maxY))
  }
}

function handleMouseUp() {
  if (!isDragging.value) return
  isDragging.value = false
  emit('position-update', { ...dragPosition.value })
  
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', handleMouseUp)
}

function getAddressText() {
  const details = props.info?.details || []
  const addressItem = details.find(item => item.label === '地址')
  if (addressItem && addressItem.value && addressItem.value !== '-' && addressItem.value !== '') {
    return addressItem.value
  }
  const coordItem = details.find(item => item.label === '经纬度')
  if (coordItem && coordItem.value) {
    return coordItem.value
  }
  return ''
}

function handleNavigate() {
  const details = props.info?.details || []
  const coordItem = details.find(item => item.label === '经纬度')
  if (coordItem && coordItem.value) {
    const [lng, lat] = coordItem.value.split(',').map(s => s.trim())
    const url = `https://uri.amap.com/marker?position=${lng},${lat}&name=${encodeURIComponent(props.info.title || '')}`
    window.open(url, '_blank')
  } else {
    ElMessage.info('暂无导航信息')
  }
}

function handleFavorite() {
  ElMessage.success('已收藏')
}

function handleSearchAround() {
  const details = props.info?.details || []
  const coordItem = details.find(item => item.label === '经纬度')
  if (coordItem && coordItem.value) {
    const [lng, lat] = coordItem.value.split(',').map(s => s.trim())
    const url = `https://www.amap.com/search?query=&location=${lng},${lat}&radius=1000`
    window.open(url, '_blank')
  } else {
    ElMessage.info('暂无位置信息')
  }
}
</script>

<style scoped>
.amap-info-window {
  position: absolute;
  z-index: 48;
  width: 340px;
  background: #ffffff;
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
  overflow: hidden;
  pointer-events: none;
}

.amap-info-window--interactive {
  pointer-events: auto;
}

.amap-info-window__arrow {
  position: absolute;
  bottom: -10px;
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 10px solid transparent;
  border-right: 10px solid transparent;
  border-top: 10px solid #ffffff;
}

.amap-info-window--dragging {
  cursor: grabbing;
  opacity: 0.9;
  transition: none;
}

.amap-info-window__header--draggable {
  cursor: grab;
}

.amap-info-window__header--draggable:hover {
  cursor: grab;
  background: #f0f0f0;
}

.amap-info-window__header {
  padding: 12px 14px;
  background: #f8f8f8;
  border-bottom: 1px solid #e8e8e8;
}

.amap-info-window__search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: #ffffff;
  border-radius: 4px;
  border: 1px solid #e8e8e8;
}

.amap-info-window__search-icon {
  color: #999999;
  flex-shrink: 0;
}

.amap-info-window__search-text {
  flex: 1;
  font-size: 14px;
  color: #333333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.amap-info-window__close-icon {
  color: #999999;
  cursor: pointer;
  padding: 4px;
  flex-shrink: 0;
}

.amap-info-window__close-icon:hover {
  color: #666666;
}

.amap-info-window__body {
  padding: 12px 14px;
}

.amap-info-window__address {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px dashed #e8e8e8;
}

.amap-info-window__address-icon {
  color: #3478f6;
  flex-shrink: 0;
  margin-top: 1px;
}

.amap-info-window__address-text {
  font-size: 13px;
  color: #666666;
  line-height: 1.5;
}

.amap-info-window__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.amap-info-window__metric {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  background: #fafafa;
  border-radius: 4px;
}

.amap-info-window__metric-label {
  font-size: 12px;
  color: #999999;
}

.amap-info-window__metric-value {
  font-size: 14px;
  color: #333333;
  font-weight: 500;
}

.amap-info-window__details {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 8px;
}

.amap-info-window__detail-row {
  display: grid;
  grid-template-columns: 70px 1fr;
  gap: 8px;
  align-items: center;
}

.amap-info-window__detail-row dt {
  font-size: 12px;
  color: #999999;
  margin: 0;
}

.amap-info-window__detail-row dd {
  margin: 0;
  font-size: 12px;
  color: #666666;
  word-break: break-word;
}

.amap-info-window__footer {
  background: #f8f8f8;
}

.amap-info-window__footer-divider {
  height: 1px;
  background: #e8e8e8;
}

.amap-info-window__footer-actions {
  display: flex;
  justify-content: space-around;
  padding: 10px 0;
}

.amap-info-window__footer-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  background: transparent;
  border: none;
  padding: 6px 16px;
  cursor: pointer;
  color: #666666;
  font-size: 12px;
  transition: color 0.18s ease;
}

.amap-info-window__footer-btn:hover {
  color: #3478f6;
}

.amap-info-window__footer-btn-icon {
  color: #3478f6;
}

.amap-info-window__side-btn {
  position: absolute;
  right: -44px;
  top: 50%;
  transform: translateY(-50%);
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: linear-gradient(135deg, #3478f6, #2563eb);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(52, 120, 246, 0.4);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.amap-info-window__side-btn:hover {
  transform: translateY(-50%) scale(1.1);
  box-shadow: 0 4px 12px rgba(52, 120, 246, 0.5);
}

.amap-info-window__route {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed #e8e8e8;
}

.amap-info-window__route-header {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: #333333;
  margin-bottom: 8px;
}

.amap-info-window__route-header svg {
  color: #3478f6;
}

.amap-info-window__route-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.amap-info-window__route-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 4px 0;
}

.amap-info-window__route-step {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #f0f0f0;
  color: #999999;
  font-size: 11px;
  font-weight: 500;
  flex-shrink: 0;
}

.amap-info-window__route-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.amap-info-window__route-action {
  font-size: 12px;
  font-weight: 500;
  padding: 1px 6px;
  border-radius: 3px;
  display: inline-block;
  width: fit-content;
}

.amap-info-window__route-action.出发 {
  background: #dbeafe;
  color: #1d4ed8;
}

.amap-info-window__route-action.直行 {
  background: #dcfce7;
  color: #166534;
}

.amap-info-window__route-action.左转 {
  background: #fef3c7;
  color: #92400e;
}

.amap-info-window__route-action.右转 {
  background: #fce7f3;
  color: #9d174d;
}

.amap-info-window__route-action.掉头 {
  background: #fecaca;
  color: #991b1b;
}

.amap-info-window__route-action.到达 {
  background: #e0e7ff;
  color: #3730a3;
}

.amap-info-window__route-desc {
  font-size: 12px;
  color: #666666;
}

.amap-info-window__route-distance {
  font-size: 11px;
  color: #999999;
  flex-shrink: 0;
  margin-top: 4px;
}

.hover-card-fade-enter-active,
.hover-card-fade-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.hover-card-fade-enter-from,
.hover-card-fade-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
</style>