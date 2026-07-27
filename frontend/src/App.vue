<template>
  <div class="app-container">
    <router-view />
    <GlobalAIAssistant v-if="showAssistant" />
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import GlobalAIAssistant from '@/components/ai/GlobalAIAssistant.vue'

const authStore = useAuthStore()
const route = useRoute()

const showAssistant = computed(() => {
  if (!authStore.isAuthenticated) return false
  return route.path !== '/login'
})

onMounted(() => {
  authStore.initAuth()
})
</script>

<style lang="scss">
.app-container {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}
</style>
