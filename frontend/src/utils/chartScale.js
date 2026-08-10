function isNiceInterval(value) {
  if (!Number.isFinite(value) || value <= 0) return false

  const exponent = Math.floor(Math.log10(value))
  const factor = value / Math.pow(10, exponent)
  return [1, 2, 3, 5].includes(factor)
}

export function getRadarScaleOptions(values) {
  const numericValues = (Array.isArray(values) ? values : [])
    .map(value => Number(value))
    .filter(Number.isFinite)
  const maxValue = Math.max(0, ...numericValues)

  let max = 1
  if (maxValue > 1) {
    const exponent = Math.floor(Math.log10(maxValue))
    const base = Math.pow(10, exponent)
    const ratio = maxValue / base
    const niceRatio = ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10
    max = niceRatio * base
  }

  const splitNumber = [5, 4, 3, 2].find(candidate => isNiceInterval(max / candidate)) || 5
  return { max, splitNumber }
}
