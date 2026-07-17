import { defineStore } from 'pinia'
import { ref } from 'vue'
import { dashboardApi } from '@/api/dashboard'

export const useDashboardStore = defineStore('dashboard', () => {
  const overview = ref(null)
  const alarmTrend = ref([])
  const elderlyDistribution = ref([])
  const facilityCoverage = ref([])
  const realtimeStatus = ref(null)

  async function fetchOverview() {
    try {
      overview.value = await dashboardApi.getOverview()
    } catch (error) {
      console.error('Failed to fetch overview:', error)
    }
  }

  async function fetchAlarmTrend(days = 7) {
    try {
      alarmTrend.value = await dashboardApi.getAlarmTrend(days)
    } catch (error) {
      console.error('Failed to fetch alarm trend:', error)
    }
  }

  async function fetchElderlyDistribution() {
    try {
      elderlyDistribution.value = await dashboardApi.getElderlyDistribution()
    } catch (error) {
      console.error('Failed to fetch elderly distribution:', error)
    }
  }

  async function fetchFacilityCoverage() {
    try {
      facilityCoverage.value = await dashboardApi.getFacilityCoverage()
    } catch (error) {
      console.error('Failed to fetch facility coverage:', error)
    }
  }

  async function fetchRealtimeStatus() {
    try {
      realtimeStatus.value = await dashboardApi.getRealtimeStatus()
    } catch (error) {
      console.error('Failed to fetch realtime status:', error)
    }
  }

  async function fetchAll() {
    await Promise.all([
      fetchOverview(),
      fetchAlarmTrend(),
      fetchElderlyDistribution(),
      fetchFacilityCoverage(),
      fetchRealtimeStatus()
    ])
  }

  return {
    overview,
    alarmTrend,
    elderlyDistribution,
    facilityCoverage,
    realtimeStatus,
    fetchOverview,
    fetchAlarmTrend,
    fetchElderlyDistribution,
    fetchFacilityCoverage,
    fetchRealtimeStatus,
    fetchAll
  }
})
