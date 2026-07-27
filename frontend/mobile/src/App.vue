<template>
  <div class="app-container">
    <router-view v-slot="{ Component }">
      <transition name="fade" mode="out-in">
        <component :is="Component" />
      </transition>
    </router-view>
    <BottomNav v-if="showBottomNav" />
    <GlobalAIAssistant />
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BottomNav from '@/components/BottomNav.vue'
import GlobalAIAssistant from '@/components/GlobalAIAssistant.vue'

const authStore = useAuthStore()
const route = useRoute()

const showBottomNav = computed(() => {
  if (!authStore.isAuthenticated) return false
  if (route.path === '/login') return false
  if (route.path.startsWith('/alarm-detail')) return false
  return true
})

onMounted(() => {
  authStore.initAuth()
})
</script>

<style scoped>
.app-container {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
