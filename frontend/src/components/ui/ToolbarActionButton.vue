<template>
  <el-button v-bind="$attrs" class="toolbar-action-btn">
    <span class="toolbar-action-btn__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <template v-for="(segment, index) in iconSegments" :key="`${icon}-${index}`">
          <path
            v-if="segment.type === 'path'"
            :d="segment.d"
            :fill="segment.fill || 'none'"
          />
          <circle
            v-else-if="segment.type === 'circle'"
            :cx="segment.cx"
            :cy="segment.cy"
            :r="segment.r"
            :fill="segment.fill || 'none'"
          />
          <rect
            v-else-if="segment.type === 'rect'"
            :x="segment.x"
            :y="segment.y"
            :width="segment.width"
            :height="segment.height"
            :rx="segment.rx || 0"
            :ry="segment.ry || 0"
            :fill="segment.fill || 'none'"
          />
        </template>
      </svg>
    </span>
    <span class="toolbar-action-btn__label">
      <slot>{{ label }}</slot>
    </span>
  </el-button>
</template>

<script setup>
import { computed } from 'vue'

defineOptions({
  inheritAttrs: false
})

const props = defineProps({
  icon: {
    type: String,
    default: 'action'
  },
  label: {
    type: String,
    default: ''
  }
})

const iconMap = {
  action: [
    { type: 'path', d: 'M5 12h14' },
    { type: 'path', d: 'M12 5v14' }
  ],
  filter: [
    { type: 'path', d: 'M4 6h16l-6 7v5l-4 2v-7z' }
  ],
  clear: [
    { type: 'path', d: 'M6 6l12 12' },
    { type: 'path', d: 'M18 6L6 18' }
  ],
  playback: [
    { type: 'path', d: 'M8 7l9 5-9 5z', fill: 'currentColor' }
  ],
  stop: [
    { type: 'rect', x: 7, y: 7, width: 10, height: 10, rx: 1.5, fill: 'currentColor' }
  ],
  refresh: [
    { type: 'path', d: 'M19 7v5h-5' },
    { type: 'path', d: 'M5 17v-5h5' },
    { type: 'path', d: 'M7.5 9A6 6 0 0 1 19 12' },
    { type: 'path', d: 'M16.5 15A6 6 0 0 1 5 12' }
  ],
  layer: [
    { type: 'path', d: 'M12 4l8 4-8 4-8-4z' },
    { type: 'path', d: 'M4 12l8 4 8-4' },
    { type: 'path', d: 'M4 16l8 4 8-4' }
  ],
  export: [
    { type: 'path', d: 'M12 4v10' },
    { type: 'path', d: 'M8.5 10.5L12 14l3.5-3.5' },
    { type: 'path', d: 'M5 18h14' }
  ],
  search: [
    { type: 'circle', cx: 11, cy: 11, r: 5.5 },
    { type: 'path', d: 'M16 16l4 4' }
  ],
  grid: [
    { type: 'rect', x: 4, y: 4, width: 6, height: 6, rx: 1.2 },
    { type: 'rect', x: 14, y: 4, width: 6, height: 6, rx: 1.2 },
    { type: 'rect', x: 4, y: 14, width: 6, height: 6, rx: 1.2 },
    { type: 'rect', x: 14, y: 14, width: 6, height: 6, rx: 1.2 }
  ],
  draw: [
    { type: 'path', d: 'M5 17l9-9 4 4-9 9H5z' },
    { type: 'path', d: 'M13 7l2-2 4 4-2 2' }
  ],
  analysis: [
    { type: 'path', d: 'M5 18h14' },
    { type: 'path', d: 'M7 16V10' },
    { type: 'path', d: 'M12 16V7' },
    { type: 'path', d: 'M17 16v-4' }
  ],
  save: [
    { type: 'path', d: 'M6 4h10l2 2v14H6z' },
    { type: 'path', d: 'M9 4v5h6V4' },
    { type: 'path', d: 'M9 18h6' }
  ],
  compare: [
    { type: 'path', d: 'M8 7h11' },
    { type: 'path', d: 'M8 12h8' },
    { type: 'path', d: 'M8 17h11' },
    { type: 'path', d: 'M5 8l-2 4 2 4' }
  ],
  coverage: [
    { type: 'circle', cx: 12, cy: 12, r: 3.2 },
    { type: 'path', d: 'M12 4v3' },
    { type: 'path', d: 'M12 17v3' },
    { type: 'path', d: 'M4 12h3' },
    { type: 'path', d: 'M17 12h3' }
  ],
  route: [
    { type: 'circle', cx: 7, cy: 17, r: 2, fill: 'currentColor' },
    { type: 'circle', cx: 17, cy: 7, r: 2, fill: 'currentColor' },
    { type: 'path', d: 'M9 17c2-5 4-6 8-8' }
  ],
  dispatch: [
    { type: 'path', d: 'M4 12h10' },
    { type: 'path', d: 'M11 7l5 5-5 5' },
    { type: 'path', d: 'M16 12h4' }
  ],
  pulse: [
    { type: 'path', d: 'M3 12h4l2-4 4 8 2-4h6' }
  ],
  hospital: [
    { type: 'path', d: 'M12 6v12' },
    { type: 'path', d: 'M6 12h12' },
    { type: 'rect', x: 5, y: 5, width: 14, height: 14, rx: 2.2 }
  ],
  park: [
    { type: 'path', d: 'M12 4l4 5h-2l3 4h-3l2 3H8l2-3H7l3-4H8z' },
    { type: 'path', d: 'M12 16v4' }
  ],
  status: [
    { type: 'circle', cx: 12, cy: 12, r: 8 },
    { type: 'path', d: 'M12 10v5' },
    { type: 'circle', cx: 12, cy: 7.2, r: 0.8, fill: 'currentColor' }
  ],
  weight: [
    { type: 'path', d: 'M6 6v12' },
    { type: 'path', d: 'M12 4v16' },
    { type: 'path', d: 'M18 7v10' },
    { type: 'circle', cx: 6, cy: 10, r: 1.8, fill: 'currentColor' },
    { type: 'circle', cx: 12, cy: 14, r: 1.8, fill: 'currentColor' },
    { type: 'circle', cx: 18, cy: 11, r: 1.8, fill: 'currentColor' }
  ],
  data: [
    { type: 'rect', x: 5, y: 5, width: 14, height: 4, rx: 1.2 },
    { type: 'rect', x: 5, y: 10, width: 14, height: 4, rx: 1.2 },
    { type: 'rect', x: 5, y: 15, width: 14, height: 4, rx: 1.2 }
  ],
  history: [
    { type: 'path', d: 'M12 20v-6' },
    { type: 'path', d: 'M12 4v6' },
    { type: 'path', d: 'M20 10H4' },
    { type: 'path', d: 'M16 18H8' },
    { type: 'path', d: 'M16 6H8' }
  ],
  sliders: [
    { type: 'path', d: 'M4 6h4' },
    { type: 'path', d: 'M4 12h8' },
    { type: 'path', d: 'M4 18h6' },
    { type: 'circle', cx: 6, cy: 6, r: 1.8, fill: 'currentColor' },
    { type: 'circle', cx: 10, cy: 12, r: 1.8, fill: 'currentColor' },
    { type: 'circle', cx: 8, cy: 18, r: 1.8, fill: 'currentColor' }
  ]
}

const iconSegments = computed(() => iconMap[props.icon] || iconMap.action)
</script>

<style scoped>
.toolbar-action-btn {
  justify-content: flex-start;
  gap: 8px;
  font-size: 14px;
}

.toolbar-action-btn__icon {
  width: 16px;
  height: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: currentColor;
  flex-shrink: 0;
}

.toolbar-action-btn__icon svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.toolbar-action-btn__label {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  line-height: 1.2;
  font-size: 13px;
  font-weight: 500;
}
</style>