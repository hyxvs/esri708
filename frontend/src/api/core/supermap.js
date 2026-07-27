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
    console.error('SuperMap API error:', error)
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
        response.childUriList.map(uri => smSilentApi.get(uri.replace(`${ISERVER_HOST}/iserver/services`, '') + '.json'))
      )
      return { ...response, features: features.filter(f => f !== null) }
    }
    
    return response
  },

  sqlQuery(serviceName, datasetName, sqlFilter, datasourceName = DEFAULT_DATASOURCE_NAME) {
    return smApi.post(
      `/${serviceName}/rest/data/datasources/name/${datasourceName}/datasets/name/${datasetName}/query`,
      {
        queryParameter: {
          attributeFilter: sqlFilter,
          returnContent: true,
          maxFeatures: 1000
        }
      }
    )
  },

  spatialQuery(serviceName, datasetName, geometry, spatialRelation = 'CONTAIN', datasourceName = DEFAULT_DATASOURCE_NAME) {
    return smApi.post(
      `/${serviceName}/rest/data/datasources/name/${datasourceName}/datasets/name/${datasetName}/query`,
      {
        queryParameter: {
          spatialQueryMode: spatialRelation,
          geometry: geometry,
          returnContent: true,
          maxFeatures: 1000
        }
      }
    )
  },

  getMapTileUrl(serviceName, mapName) {
    return `${ISERVER_HOST}/iserver/services/${serviceName}/rest/maps/${mapName}/tiles/{z}/{x}/{y}`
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