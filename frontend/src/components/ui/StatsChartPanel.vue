<template>
  <section class="stats-chart-panel">
    <header class="stats-chart-panel__header">
      <div>
        <h3>{{ title }}</h3>
        <p>{{ subtitle }}</p>
      </div>
      <span class="stats-chart-panel__badge">{{ chartTypeLabel }}</span>
    </header>

    <div class="stats-chart-panel__body">
      <div ref="chartRef" class="stats-chart-panel__chart" />

      <div class="stats-chart-panel__grid">
        <article
          v-for="item in normalizedItems"
          :key="item.label"
          class="stats-chart-panel__card"
          :style="{ '--accent': item.strokeColor, '--accent-soft': item.fillColor }"
        >
          <span class="stats-chart-panel__card-index">{{ String(item.index + 1).padStart(2, '0') }}</span>
          <span class="stats-chart-panel__card-label" :title="item.label">{{ item.label }}</span>
          <strong class="stats-chart-panel__card-value">{{ item.displayValue }}</strong>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

const props = defineProps({
  title: {
    type: String,
    default: '运行指标'
  },
  subtitle: {
    type: String,
    default: '联动数据态势'
  },
  items: {
    type: Array,
    default: () => []
  },
  chartType: {
    type: String,
    default: 'radar',
    validator: (value) => ['radar', 'bar', 'line', 'pie', 'bar-horizontal'].includes(value)
  }
})

const chartRef = ref(null)
let chartInstance = null
let resizeObserver = null

function toNumber(value) {
  if (value == null) return 0
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  const parsed = Number(String(value).replace(/[^\d.-]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeDisplayValue(value) {
  if (value == null || value === '') return '-'
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2)
  return String(value)
}

function paletteByIndex(index) {
  const palette = [
    { stroke: '#59adff', fill: 'rgba(89, 173, 255, 0.16)' },
    { stroke: '#3e8dff', fill: 'rgba(62, 141, 255, 0.14)' },
    { stroke: '#65d6ff', fill: 'rgba(101, 214, 255, 0.15)' },
    { stroke: '#69d0c1', fill: 'rgba(105, 208, 193, 0.16)' },
    { stroke: '#9d8cff', fill: 'rgba(157, 140, 255, 0.16)' },
    { stroke: '#ff9c78', fill: 'rgba(255, 156, 120, 0.16)' }
  ]
  return palette[index % palette.length]
}

const normalizedItems = computed(() => {
  return (Array.isArray(props.items) ? props.items : []).map((item, index) => {
    const palette = paletteByIndex(index)
    return {
      index,
      label: item?.label || `指标${index + 1}`,
      numeric: toNumber(item?.value),
      displayValue: item?.display ?? normalizeDisplayValue(item?.value),
      strokeColor: item?.color || palette.stroke,
      fillColor: palette.fill
    }
  })
})

const chartTypeLabel = computed(() => {
  const labels = {
    'radar': '雷达图',
    'bar': '柱状图',
    'line': '折线图',
    'pie': '饼图',
    'bar-horizontal': '横向条形图'
  }
  return labels[props.chartType] || '图表'
})

const chartColors = computed(() => {
  return normalizedItems.value.map(item => item.strokeColor)
})

function buildTooltipHtml(values) {
  if (!Array.isArray(values) || !values.length) return ''
  const rows = normalizedItems.value.map((item, index) => {
    const raw = values[index]
    const numeric = Number(raw)
    const display = Number.isFinite(numeric) ? numeric.toFixed(Number.isInteger(numeric) ? 0 : 2) : '-'
    return `<div style="display:flex;justify-content:space-between;gap:16px;margin:4px 0;">
      <span style="color:#6983aa;">${item.label}</span>
      <strong style="color:#1c2f4d;">${display}</strong>
    </div>`
  })
  return rows.join('')
}

function buildRadarOption() {
  if (!normalizedItems.value.length) return null
  
  const maxValue = Math.max(0, ...normalizedItems.value.map(item => item.numeric))
  let radarMax = 1
  if (maxValue > 1) {
    const exponent = Math.floor(Math.log10(maxValue))
    const base = Math.pow(10, exponent)
    const ratio = maxValue / base
    let niceRatio = 1
    if (ratio <= 1) niceRatio = 1
    else if (ratio <= 2) niceRatio = 2
    else if (ratio <= 5) niceRatio = 5
    else niceRatio = 10
    radarMax = niceRatio * base
  }

  const indicators = normalizedItems.value.map(item => ({
    name: item.label,
    max: radarMax
  }))

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: 'rgba(188, 210, 242, 0.92)',
      borderWidth: 1,
      textStyle: {
        color: '#1c2f4d',
        fontSize: 12
      },
      formatter(params) {
        return buildTooltipHtml(params?.value)
      }
    },
    radar: {
      center: ['50%', '53%'],
      radius: '70%',
      shape: 'polygon',
      splitNumber: 4,
      indicator: indicators,
      axisName: {
        color: '#6280a7',
        fontSize: 11
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(159, 191, 237, 0.48)'
        }
      },
      splitLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      },
      splitArea: {
        areaStyle: {
          color: [
            'rgba(255, 255, 255, 0.92)',
            'rgba(242, 248, 255, 0.9)'
          ]
        }
      }
    },
    series: [
      {
        type: 'radar',
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: {
          color: '#59adff',
          width: 2.6
        },
        itemStyle: {
          color: '#59adff'
        },
        areaStyle: {
          color: 'rgba(89, 173, 255, 0.24)'
        },
        data: [
          {
            value: normalizedItems.value.map(item => item.numeric),
            name: '指标值'
          }
        ]
      }
    ]
  }
}

function buildBarOption() {
  if (!normalizedItems.value.length) return null

  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: 'rgba(188, 210, 242, 0.92)',
      borderWidth: 1,
      textStyle: {
        color: '#1c2f4d',
        fontSize: 12
      },
      axisPointer: {
        type: 'shadow'
      }
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      data: normalizedItems.value.map(item => item.label),
      axisLabel: {
        color: '#6280a7',
        fontSize: 11,
        rotate: normalizedItems.value.length > 4 ? 30 : 0
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      }
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#6280a7',
        fontSize: 11
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      },
      splitLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.48)'
        }
      }
    },
    series: [
      {
        name: '指标值',
        type: 'bar',
        barWidth: '55%',
        data: normalizedItems.value.map((item, index) => ({
          value: item.numeric,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: item.strokeColor },
              { offset: 1, color: item.strokeColor + '80' }
            ]),
            borderRadius: [6, 6, 0, 0]
          }
        })),
        emphasis: {
          itemStyle: {
            color: '#3e8dff'
          }
        }
      }
    ]
  }
}

function buildHorizontalBarOption() {
  if (!normalizedItems.value.length) return null

  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: 'rgba(188, 210, 242, 0.92)',
      borderWidth: 1,
      textStyle: {
        color: '#1c2f4d',
        fontSize: 12
      },
      axisPointer: {
        type: 'shadow'
      }
    },
    grid: {
      left: '15%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true
    },
    yAxis: {
      type: 'category',
      data: normalizedItems.value.map(item => item.label),
      axisLabel: {
        color: '#6280a7',
        fontSize: 11
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      }
    },
    xAxis: {
      type: 'value',
      axisLabel: {
        color: '#6280a7',
        fontSize: 11
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      },
      splitLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.48)'
        }
      }
    },
    series: [
      {
        name: '指标值',
        type: 'bar',
        barWidth: '55%',
        data: normalizedItems.value.map(item => ({
          value: item.numeric,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: item.strokeColor + '80' },
              { offset: 1, color: item.strokeColor }
            ]),
            borderRadius: [0, 6, 6, 0]
          }
        }))
      }
    ]
  }
}

function buildLineOption() {
  if (!normalizedItems.value.length) return null

  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: 'rgba(188, 210, 242, 0.92)',
      borderWidth: 1,
      textStyle: {
        color: '#1c2f4d',
        fontSize: 12
      }
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: normalizedItems.value.map(item => item.label),
      axisLabel: {
        color: '#6280a7',
        fontSize: 11,
        rotate: normalizedItems.value.length > 4 ? 30 : 0
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      }
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#6280a7',
        fontSize: 11
      },
      axisLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.82)'
        }
      },
      splitLine: {
        lineStyle: {
          color: 'rgba(198, 218, 246, 0.48)'
        }
      }
    },
    series: [
      {
        name: '指标值',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: {
          color: '#59adff',
          width: 3
        },
        itemStyle: {
          color: '#59adff',
          borderColor: '#ffffff',
          borderWidth: 2
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(89, 173, 255, 0.4)' },
            { offset: 1, color: 'rgba(89, 173, 255, 0.05)' }
          ])
        },
        data: normalizedItems.value.map(item => item.numeric)
      }
    ]
  }
}

function buildPieOption() {
  if (!normalizedItems.value.length) return null

  const total = normalizedItems.value.reduce((sum, item) => sum + item.numeric, 0)

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: 'rgba(188, 210, 242, 0.92)',
      borderWidth: 1,
      textStyle: {
        color: '#1c2f4d',
        fontSize: 12
      },
      formatter(params) {
        const percent = total > 0 ? ((params.value / total) * 100).toFixed(1) : 0
        return `${params.name}<br/>值: ${params.value}<br/>占比: ${percent}%`
      }
    },
    legend: {
      orient: 'horizontal',
      bottom: '5%',
      left: 'center',
      itemGap: 10,
      itemWidth: 10,
      itemHeight: 10,
      padding: [0, 0, 15, 0],
      textStyle: {
        color: '#6280a7',
        fontSize: 11,
        padding: [0, 0, 0, 5]
      }
    },
    series: [
      {
        name: '指标分布',
        type: 'pie',
        radius: ['35%', '65%'],
        center: ['50%', '40%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#ffffff',
          borderWidth: 2
        },
        label: {
          show: false
        },
        emphasis: {
          label: {
            show: false
          }
        },
        labelLine: {
          show: false
        },
        data: normalizedItems.value.map(item => ({
          value: item.numeric,
          name: item.label,
          itemStyle: {
            color: item.strokeColor
          }
        }))
      }
    ]
  }
}

function renderChart() {
  const target = chartRef.value
  if (!target) return
  if (!chartInstance) {
    chartInstance = echarts.init(target)
  }

  const hasData = normalizedItems.value.length > 0
  let option = null

  switch (props.chartType) {
    case 'bar':
      option = hasData ? buildBarOption() : null
      break
    case 'bar-horizontal':
      option = hasData ? buildHorizontalBarOption() : null
      break
    case 'line':
      option = hasData ? buildLineOption() : null
      break
    case 'pie':
      option = hasData ? buildPieOption() : null
      break
    case 'radar':
    default:
      option = hasData ? buildRadarOption() : null
      break
  }

  if (!option) {
    option = {
      graphic: {
        type: 'text',
        left: 'center',
        top: 'middle',
        style: {
          text: '暂无指标数据',
          fill: '#86a0c5',
          fontSize: 13
        }
      }
    }
  }

  chartInstance.setOption(option, true)
  chartInstance.resize()
}

function disposeChart() {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }
}

watch(
  [normalizedItems, () => props.chartType],
  async () => {
    await nextTick()
    renderChart()
  },
  { deep: true }
)

onMounted(async () => {
  await nextTick()
  renderChart()
  if (typeof ResizeObserver !== 'undefined' && chartRef.value) {
    resizeObserver = new ResizeObserver(() => {
      if (chartInstance) {
        chartInstance.resize()
      }
    })
    resizeObserver.observe(chartRef.value)
  }
})

onBeforeUnmount(() => {
  disposeChart()
})
</script>

<style scoped>
.stats-chart-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stats-chart-panel__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.stats-chart-panel__header h3 {
  margin: 0;
  font-size: 18px;
  color: var(--gis-text-primary);
  font-weight: 700;
  letter-spacing: 0.3px;
}

.stats-chart-panel__header p {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--gis-text-muted);
}

.stats-chart-panel__badge {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border-radius: 999px;
  color: var(--gis-accent-strong);
  border: 1px solid rgba(188, 210, 242, 0.82);
  background: rgba(244, 249, 255, 0.92);
  font-size: 12px;
  box-shadow: 0 8px 18px rgba(89, 143, 219, 0.08);
}

.stats-chart-panel__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 18px;
  border: 1px solid rgba(188, 210, 242, 0.82);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(244, 249, 255, 0.96) 100%);
  box-shadow: 0 14px 30px rgba(89, 143, 219, 0.12);
}

.stats-chart-panel__chart {
  width: 100%;
  height: 420px;
  border-radius: 16px;
  border: 1px solid rgba(198, 218, 246, 0.84);
  background:
    radial-gradient(circle at 50% 50%, rgba(89, 173, 255, 0.12), transparent 50%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(242, 248, 255, 0.96) 100%);
}

.stats-chart-panel__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.stats-chart-panel__card {
  position: relative;
  border: 1px solid rgba(198, 218, 246, 0.82);
  border-left: 3px solid var(--accent);
  border-radius: 14px;
  padding: 10px 10px 10px 14px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(244, 249, 255, 0.95));
  min-width: 0;
  overflow: hidden;
  box-shadow: 0 10px 20px rgba(98, 144, 214, 0.08);
}

.stats-chart-panel__card::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, var(--accent-soft), transparent 55%);
  opacity: 0.7;
  pointer-events: none;
}

.stats-chart-panel__card-index,
.stats-chart-panel__card-label,
.stats-chart-panel__card-value {
  position: relative;
  z-index: 1;
}

.stats-chart-panel__card-index {
  display: inline-flex;
  font-size: 11px;
  color: var(--gis-text-muted);
  font-family: var(--font-number);
}

.stats-chart-panel__card-label {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--gis-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stats-chart-panel__card-value {
  display: block;
  margin-top: 6px;
  font-size: 20px;
  font-weight: 700;
  color: var(--gis-text-primary);
  font-family: var(--font-number);
}
</style>