export function getTianDiTuToken(env = {}) {
  return String(env?.VITE_TIANDITU_TOKEN || '').trim()
}

export function getTileSourceOptions(url) {
  const sourceUrl = String(url || '')
  const isTianDiTu = sourceUrl.includes('tianditu.gov.cn')

  return isTianDiTu
    ? { url }
    : { url, crossOrigin: 'anonymous' }
}
