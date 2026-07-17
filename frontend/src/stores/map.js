import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/utils/api'

export const useMapStore = defineStore('map', () => {
  const mapInstance = ref(null)
  const currentCenter = ref([114.935, 25.85])
  const currentZoom = ref(13)
  const layers = ref({
    boundaries: { visible: true, data: null },
    communities: { visible: true, data: null },
    roads: { visible: false, data: null },
    hospitals: { visible: true, data: null },
    parks: { visible: false, data: null },
    elderly: { visible: true, data: null },
    facilities: { visible: true, data: null },
    staff: { visible: true, data: null },
    emergencies: { visible: true, data: null },
    fences: { visible: false, data: null }
  })

  function setMapInstance(map) {
    mapInstance.value = map
  }

  function setCenter(center) {
    currentCenter.value = center
    if (mapInstance.value) {
      mapInstance.value.setView(center, currentZoom.value)
    }
  }

  function setZoom(zoom) {
    currentZoom.value = zoom
  }

  function toggleLayer(layerName) {
    if (layers.value[layerName]) {
      layers.value[layerName].visible = !layers.value[layerName].visible
    }
  }

  function setLayerData(layerName, data) {
    if (layers.value[layerName]) {
      layers.value[layerName].data = data
    }
  }

  async function loadBaseLayers() {
    try {
      const response = await api.get('/map/all-layers')
      Object.keys(response.data).forEach(key => {
        setLayerData(key, response.data[key])
      })
      return response.data
    } catch (error) {
      console.error('Failed to load base layers:', error)
      return null
    }
  }

  async function searchLocation(query) {
    try {
      const response = await api.get('/map/search', { params: { q: query } })
      return response.data
    } catch (error) {
      console.error('Search failed:', error)
      return null
    }
  }

  return {
    mapInstance,
    currentCenter,
    currentZoom,
    layers,
    setMapInstance,
    setCenter,
    setZoom,
    toggleLayer,
    setLayerData,
    loadBaseLayers,
    searchLocation
  }
})
