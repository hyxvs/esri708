<template>
  <header class="page-header" :class="{ 'page-header--transparent': transparent }">
    <div class="header-content">
      <div v-if="showBack" class="back-btn" @click="handleBack">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
          <path d="M15 18l-6-6 6-6"/>
        </svg>
      </div>
      <div class="title-area">
        <h1 class="page-title">{{ title }}</h1>
        <span v-if="subtitle" class="page-subtitle">{{ subtitle }}</span>
      </div>
    </div>
    <div class="header-actions">
      <slot name="actions"></slot>
    </div>
  </header>
</template>

<script setup>
import { useRouter } from 'vue-router'

const router = useRouter()

defineProps({
  title: {
    type: String,
    required: true
  },
  subtitle: {
    type: String,
    default: ''
  },
  showBack: {
    type: Boolean,
    default: false
  },
  transparent: {
    type: Boolean,
    default: false
  }
})

function handleBack() {
  router.back()
}
</script>

<style scoped>
.page-header {
  position: relative;
  background:
    radial-gradient(circle at 20% 0%, rgba(90, 168, 255, 0.4), transparent 40%),
    radial-gradient(circle at 80% 0%, rgba(55, 125, 245, 0.3), transparent 40%),
    linear-gradient(135deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  padding: calc(60px + env(safe-area-inset-top)) 24px 32px;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.page-header--transparent {
  background: transparent;
  padding: calc(48px + env(safe-area-inset-top)) 24px 16px;
}

.header-content {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.back-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--gis-radius-sm);
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  backdrop-filter: blur(10px);
  cursor: pointer;
  flex-shrink: 0;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
}

.back-btn:active {
  background: rgba(255, 255, 255, 0.3);
  transform: scale(0.95);
}

.page-header--transparent .back-btn {
  background: rgba(255, 255, 255, 0.9);
  color: var(--gis-text-primary);
  box-shadow: var(--gis-shadow-sm);
}

.title-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-title {
  font-size: 28px;
  font-weight: 700;
  color: #fff;
  margin: 0;
  letter-spacing: -0.5px;
}

.page-header--transparent .page-title {
  color: var(--gis-text-primary);
  font-size: 24px;
}

.page-subtitle {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.85);
}

.page-header--transparent .page-subtitle {
  color: var(--gis-text-muted);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>