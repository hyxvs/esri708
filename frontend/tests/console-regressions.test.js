import test from 'node:test'
import assert from 'node:assert/strict'
import IntervalScale from 'echarts/lib/scale/Interval.js'
import { alignScaleTicks } from 'echarts/lib/coord/axisAlignTicks.js'

import { getRadarScaleOptions } from '../src/utils/chartScale.js'
import { getTileSourceOptions, getTianDiTuToken } from '../src/utils/mapTileSource.js'

test('radar scales with 0..1 values use readable ECharts ticks', () => {
  const options = getRadarScaleOptions([0, 0.25, 1])

  assert.deepEqual(options, {
    max: 1,
    splitNumber: 5
  })

  const scale = new IntervalScale()
  scale.setExtent(0, options.max)
  const alignToScale = new IntervalScale()
  alignToScale.setExtent(0, options.splitNumber)
  alignToScale.setInterval(1)
  const axisModel = {
    get(name) {
      return {
        min: 0,
        max: options.max
      }[name]
    }
  }
  const warnings = []
  const originalWarn = console.warn
  console.warn = message => warnings.push(message)

  try {
    alignScaleTicks(scale, axisModel, alignToScale)
  } finally {
    console.warn = originalWarn
  }

  assert.deepEqual(warnings, [])
})

test('TianDiTu tiles are requested without CORS readback mode', () => {
  const options = getTileSourceOptions(
    'https://t{0-7}.tianditu.gov.cn/vec_w/wmts?TILEMATRIX={z}&TILEROW={y}&TILECOL={x}'
  )

  assert.equal(options.crossOrigin, undefined)
})

test('CORS-capable tile providers keep canvas export support', () => {
  const options = getTileSourceOptions('https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png')

  assert.equal(options.crossOrigin, 'anonymous')
})

test('TianDiTu token is read from Vite environment configuration', () => {
  assert.equal(getTianDiTuToken({ VITE_TIANDITU_TOKEN: ' browser-token ' }), 'browser-token')
  assert.equal(getTianDiTuToken({}), '')
})
