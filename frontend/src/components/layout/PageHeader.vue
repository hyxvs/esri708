<template>
  <header class="dashboard-header">
    <div class="header-left">
      <h1>养老服务治理平台</h1>
      <nav class="main-nav">
        <router-link to="/dashboard" class="nav-item nav-item--primary">
          <span class="nav-item__icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="7" height="7" rx="1"/>
              <rect x="14" y="3" width="7" height="7" rx="1"/>
              <rect x="3" y="14" width="7" height="7" rx="1"/>
              <rect x="14" y="14" width="7" height="7" rx="1"/>
            </svg>
          </span>
          <span class="nav-item__text">综合驾驶舱</span>
        </router-link>
        <router-link to="/spatial-governance" class="nav-item">空间治理</router-link>
        <router-link to="/prediction-warning" class="nav-item">预测预警</router-link>
        <router-link to="/emergency-response" class="nav-item">应急响应</router-link>
        <router-link to="/service-coverage" class="nav-item">服务覆盖</router-link>
        <router-link to="/admin" class="nav-item">后台管理</router-link>
      </nav>
    </div>
    <div class="header-right">
      <span class="clock">{{ currentTime }}</span>
      <el-dropdown @command="handleCommand">
        <span class="user-chip">{{ authStore.user && authStore.user.name ? authStore.user.name : '管理员' }}</span>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="logout">退出登录</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </header>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const currentTime = ref('')
let timer = null

function updateTime() {
  const now = new Date()
  const pad = value => String(value).padStart(2, '0')
  currentTime.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

function handleCommand(command) {
  if (command === 'logout') {
    authStore.logout()
    router.push('/login')
  }
}

onMounted(() => {
  updateTime()
  timer = setInterval(updateTime, 1000)
})

onUnmounted(() => {
  if (timer) {
    clearInterval(timer)
  }
})
</script>

<style scoped>
.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 68px;
  padding: 10px 18px;
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 248, 255, 0.94));
  backdrop-filter: blur(8px);
  border-color: rgba(188, 210, 242, 0.82);
  box-shadow: 0 14px 28px rgba(101, 154, 223, 0.08);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 18px;
  min-width: 0;
}

.header-left h1 {
  margin: 0;
  font-size: 30px;
  color: var(--gis-text-primary);
  letter-spacing: 1px;
  white-space: nowrap;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.6);
}

.main-nav {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.nav-item {
  padding: 10px 18px;
  border-radius: 12px;
  border: 1px solid rgba(188, 210, 242, 0.74);
  text-decoration: none;
  font-size: 15px;
  font-weight: 600;
  transition: all var(--gis-duration-fast) var(--gis-ease-standard);
  color: var(--gis-text-secondary);
  background: rgba(255, 255, 255, 0.84);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.nav-item--primary {
  gap: 10px;
}

.nav-item__icon {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.nav-item__icon svg {
  width: 100%;
  height: 100%;
}

.nav-item:hover {
  color: var(--gis-accent-strong);
  border-color: rgba(124, 172, 237, 0.86);
  background: rgba(244, 249, 255, 0.98);
}

.nav-item.router-link-active {
  color: #fff;
  border-color: rgba(92, 161, 246, 0.6);
  background: linear-gradient(180deg, #7cc2ff 0%, #3b82f6 100%);
  box-shadow: 0 12px 22px rgba(59, 130, 246, 0.2);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.clock {
  font-family: var(--font-number);
  font-size: 13px;
  color: var(--gis-text-muted);
}

.user-chip {
  padding: 8px 14px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(243, 248, 255, 0.94));
  color: var(--gis-text-muted);
  cursor: pointer;
  border: 1px solid rgba(188, 210, 242, 0.74);
}

@media (max-width: 1279px) {
  .dashboard-header {
    flex-wrap: wrap;
    padding: 12px;
  }

  .header-left {
    flex-direction: column;
    align-items: flex-start;
  }

  .header-left h1 {
    font-size: 24px;
  }
}
</style>