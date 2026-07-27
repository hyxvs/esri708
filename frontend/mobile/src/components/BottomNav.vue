<template>
  <nav class="bottom-nav">
    <router-link
      v-for="item in navItems"
      :key="item.path"
      :to="item.path"
      class="nav-item"
      :class="{ 'nav-item--active': isActive(item.path) }"
    >
      <span class="nav-icon">
        <svg v-if="item.icon === 'home'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
          <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
        </svg>
        <svg v-else-if="item.icon === 'elderly'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
        </svg>
        <svg v-else-if="item.icon === 'map'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
          <circle cx="12" cy="10" r="3"/>
        </svg>
        <svg v-else-if="item.icon === 'facility'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
          <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21"/>
          <path d="M12 10v4"/>
          <path d="M17 10v4"/>
        </svg>
        <svg v-else-if="item.icon === 'profile'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
        </svg>
      </span>
      <span class="nav-label">{{ item.label }}</span>
    </router-link>
    <router-link
      to="/emergency"
      class="nav-item nav-item--emergency"
    >
      <span class="nav-icon emergency-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" width="24" height="24">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
        </svg>
      </span>
      <span class="nav-label">紧急呼救</span>
    </router-link>
  </nav>
</template>

<script setup>
import { useRoute } from 'vue-router'

const route = useRoute()

const navItems = [
  { path: '/dashboard', label: '首页', icon: 'home' },
  { path: '/elderly', label: '关怀', icon: 'elderly' },
  { path: '/map', label: '地图', icon: 'map' },
  { path: '/facilities', label: '设施', icon: 'facility' },
  { path: '/profile', label: '我的', icon: 'profile' }
]

function isActive(path) {
  return route.path === path
}
</script>

<style scoped>
.bottom-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  background: rgba(255, 255, 255, 0.98);
  border-top: 1px solid rgba(188, 210, 242, 0.72);
  padding: 8px 0;
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
  box-shadow: 0 -4px 16px rgba(103, 146, 209, 0.08);
  z-index: 1000;
}

.nav-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 0;
  text-decoration: none;
  color: var(--gis-text-muted);
  transition: all 0.2s ease;
  position: relative;
}

.nav-item--active {
  color: var(--gis-accent-strong);
}

.nav-item--emergency {
  flex: 0 0 72px;
  margin-top: -32px;
  padding-bottom: 24px;
}

.nav-item--emergency .nav-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--gis-risk-high) 0%, #d94855 100%);
  box-shadow: 0 6px 20px rgba(239, 91, 104, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}

.nav-item--emergency .nav-label {
  font-size: 10px;
  color: var(--gis-risk-high);
  font-weight: 600;
}

.nav-item--emergency:active {
  transform: scale(0.95);
}

.nav-item--emergency:active .nav-icon {
  transform: scale(0.95);
  box-shadow: 0 3px 10px rgba(239, 91, 104, 0.4);
}

.nav-icon {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.nav-icon svg {
  width: 22px;
  height: 22px;
}

.nav-label {
  font-size: 10px;
  font-weight: 500;
}

.nav-item--active .nav-label {
  font-weight: 600;
}

.nav-item:active {
  transform: scale(0.95);
}


</style>