import axios from 'axios'

const ISERVER_HOST = import.meta.env.VITE_ISERVER_HOST || 'http://localhost:8090'

const smApi = axios.create({
  baseURL: `${ISERVER_HOST}/iserver/services`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

smApi.interceptors.response.use(
  response => response.data,
  error => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }
    const serverError = error.response?.data
    if (serverError) {
      console.error('SuperMap iServer error:', serverError)
    } else {
      console.error('SuperMap API error:', error.message)
    }
    return Promise.reject(error)
  }
)

const smSilentApi = axios.create({
  baseURL: `${ISERVER_HOST}/iserver/services`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

smSilentApi.interceptors.response.use(
  response => response.data,
  error => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }
    return Promise.resolve(null)
  }
)

export const DEFAULT_DATASOURCE_NAME = 'localhost_5432_elderly_care_public'

export const supermapApi = {
  getServiceInfo(serviceName = 'data-elderly_care') {
    return smApi.get(`/${serviceName}/rest`)
  },

  getDatasources(serviceName = 'data-elderly_care') {
    return smApi.get(`/${serviceName}/rest/data/datasources`)
  },

  getDatasets(serviceName = 'data-elderly_care', datasourceName = DEFAULT_DATASOURCE_NAME) {
    return smApi.get(`/${serviceName}/rest/data/datasources/name/${datasourceName}/datasets`)
  },

  async queryFeatures(serviceName, datasetName, params = {}, datasourceName = DEFAULT_DATASOURCE_NAME) {
    const queryParams = new URLSearchParams({
      returnContent: true,
      fromIndex: params.fromIndex || 0,
      toIndex: params.toIndex || 1000,
      ...params
    })
    const response = await smApi.get(
      `/${serviceName}/rest/data/datasources/name/${datasourceName}/datasets/name/${datasetName}/features.json`,
      { params: queryParams }
    )
    
    if (response.childUriList && response.childUriList.length > 0) {
      const features = await Promise.all(
        response.childUriList.map(async uri => {
          try {
            let featurePath = uri
            if (uri.startsWith(ISERVER_HOST)) {
              featurePath = uri.slice(ISERVER_HOST.length)
            }
            if (featurePath.startsWith('/iserver/services/')) {
              featurePath = featurePath.slice('/iserver/services/'.length)
            } else if (featurePath.startsWith('/')) {
              featurePath = featurePath.slice(1)
            }
            const fullUrl = featurePath.endsWith('.json') ? featurePath : `${featurePath}.json`
            const featureData = await smSilentApi.get(fullUrl)
            return featureData
          } catch {
            return null
          }
        })
      )
      return { ...response, features: features.filter(f => f !== null) }
    }
    
    return response
  },

  async listAvailableServices() {
    try {
      const response = await axios.get(`${ISERVER_HOST}/iserver/manager/services/names.json`)
      return response.data
    } catch {
      return null
    }
  }
}

function convertSmGeometryToGeoJSON(smGeometry) {
  if (!smGeometry) return null
  
  const { type, points, parts, center } = smGeometry
  
  switch (type) {
    case 'POINT':
      return {
        type: 'Point',
        coordinates: points ? [points[0].x, points[0].y] : [center.x, center.y]
      }
    case 'LINE':
    case 'LINEEPS':
      return {
        type: 'LineString',
        coordinates: points.map(p => [p.x, p.y])
      }
    case 'REGION':
    case 'REGIONEPS':
      return {
        type: 'Polygon',
        coordinates: [points.map(p => [p.x, p.y])]
      }
    default:
      return null
  }
}

export function convertSuperMapToGeoJSON(smResponse) {
  if (!smResponse || !smResponse.features || smResponse.features.length === 0) {
    return { type: 'FeatureCollection', features: [] }
  }

  return {
    type: 'FeatureCollection',
    features: smResponse.features.map(feature => {
      const properties = feature.fieldNames?.reduce((props, name, index) => {
        props[name] = feature.fieldValues[index]
        return props
      }, {}) || {}
      
      return {
        type: 'Feature',
        properties,
        geometry: convertSmGeometryToGeoJSON(feature.geometry)
      }
    })
  }
}
