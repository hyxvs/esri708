<template>
  <div class="profile-page">
    <PageHeader title="个人中心" :transparent="true" />
    
    <div class="profile-header">
      <div class="user-avatar">
        <svg viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="20" fill="url(#avatarGrad)" />
          <path d="M16 20v16" stroke="white" stroke-width="2" stroke-linecap="round" />
          <path d="M32 20v16" stroke="white" stroke-width="2" stroke-linecap="round" />
          <circle cx="24" cy="32" r="4" fill="white" />
          <defs>
            <linearGradient id="avatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="var(--gis-accent)" />
              <stop offset="100%" stop-color="var(--gis-accent-strong)" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div class="user-info">
        <h2>{{ authStore.user?.name || '家属用户' }}</h2>
        <p>{{ authStore.user?.role || '家属' }}</p>
      </div>
    </div>

    <div class="settings-section">
      <div class="section-title">显示设置</div>
      <div class="settings-card">
        <div class="setting-item">
          <div class="setting-info">
            <span class="setting-label">默认地图图层</span>
            <span class="setting-desc">打开地图时默认显示</span>
          </div>
          <el-select
            :model-value="displaySettings.defaultLayer"
            size="small"
            style="width: 110px"
            @change="val => updateDisplay('defaultLayer', val)"
          >
            <el-option label="老人" value="elderly" />
            <el-option label="养老设施" value="facility" />
            <el-option label="医院" value="hospital" />
            <el-option label="告警" value="alarms" />
          </el-select>
        </div>
      </div>
    </div>

    <div class="settings-section">
      <div class="section-title">其他</div>
      <div class="settings-card">
        <div class="setting-item" @click="clearCache">
          <div class="setting-info">
            <span class="setting-label">清除缓存</span>
            <span class="setting-desc">{{ cacheSize }}</span>
          </div>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </div>
        <div class="setting-item" @click="goToMap">
          <div class="setting-info">
            <span class="setting-label">图层地图</span>
            <span class="setting-desc">查看老人位置分布</span>
          </div>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </div>
        <div class="setting-item" @click="goToAlarms">
          <div class="setting-info">
            <span class="setting-label">告警记录</span>
            <span class="setting-desc">查看历史告警信息</span>
          </div>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </div>
        <div class="setting-item" @click="goToFence">
          <div class="setting-info">
            <span class="setting-label">电子围栏</span>
            <span class="setting-desc">老人活动范围监控</span>
          </div>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </div>
        <div class="setting-item" @click="showAbout">
          <div class="setting-info">
            <span class="setting-label">关于我们</span>
            <span class="setting-desc">版本信息</span>
          </div>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </div>
        <div class="setting-item setting-item--danger" @click="handleLogout">
          <div class="setting-info">
            <span class="setting-label">退出登录</span>
          </div>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </div>
      </div>
    </div>

    <div class="version-info">
      <p>养老服务治理平台 · 家属端</p>
      <p>版本 v1.0.0</p>
    </div>

    <div class="bottom-space"></div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import PageHeader from '@/components/PageHeader.vue'

const router = useRouter()
const authStore = useAuthStore()

const displaySettings = ref({
  defaultLayer: 'elderly'
})
const cacheSize = ref('0 KB')

function updateDisplay(key, value) {
  displaySettings.value[key] = value
  localStorage.setItem('mobile_display_settings', JSON.stringify(displaySettings.value))
}

function clearCache() {
  ElMessageBox.confirm('确定清除本地缓存？登录状态将保留。', '清除缓存', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    const token = localStorage.getItem('mobile_token')
    const user = localStorage.getItem('mobile_user')
    localStorage.clear()
    if (token) localStorage.setItem('mobile_token', token)
    if (user) localStorage.setItem('mobile_user', user)
    cacheSize.value = '0 KB'
    ElMessage.success('缓存已清除')
  }).catch(() => {})
}

function goToFence() {
  router.push('/fence')
}

function goToMap() {
  router.push('/map')
}

function goToAlarms() {
  router.push('/alarms')
}

function showAbout() {
  ElMessage.info('养老服务治理平台 · 家属端 v1.0.0')
}

async function handleLogout() {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    authStore.logout()
    router.push('/login')
    ElMessage.success('退出成功')
  } catch {
    // cancelled
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem('mobile_display_settings')
    if (saved) {
      displaySettings.value = { ...displaySettings.value, ...JSON.parse(saved) }
    }
  } catch (e) {}
  cacheSize.value = '2.4 KB'
})
</script>

<style scoped>
.profile-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 16px 110px;
  background:
    radial-gradient(circle at 14% 10%, rgba(140, 198, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(214, 237, 255, 0.5), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.profile-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 24px;
  background: linear-gradient(180deg, var(--gis-accent-soft), rgba(90, 168, 255, 0.08));
  border-radius: var(--gis-radius-lg);
  margin-bottom: 16px;
  border: 1px solid rgba(90, 168, 255, 0.3);
}

.user-avatar {
  width: 64px;
  height: 64px;
}

.user-avatar svg {
  width: 100%;
  height: 100%;
}

.user-info h2 {
  font-size: 18px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin-bottom: 4px;
}

.user-info p {
  font-size: 13px;
  color: var(--gis-text-muted);
}

.settings-section {
  margin-bottom: 16px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--gis-text-secondary);
  margin-bottom: 10px;
  padding-left: 4px;
}

.settings-card {
  background: rgba(255, 255, 255, 0.95);
  border-radius: var(--gis-radius-md);
  border: 1px solid rgba(196, 216, 245, 0.7);
  overflow: hidden;
  box-shadow: var(--gis-shadow-sm);
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid rgba(196, 216, 245, 0.5);
  cursor: pointer;
}

.setting-item--column {
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}

.setting-item:last-child {
  border-bottom: none;
}

.setting-item:active {
  background: rgba(244, 249, 255, 0.9);
}

.setting-item--danger .setting-label {
  color: var(--gis-risk-high);
}

.setting-info {
  flex: 1;
  min-width: 0;
}

.setting-label {
  font-size: 15px;
  color: var(--gis-text-primary);
  display: block;
}

.setting-desc {
  font-size: 12px;
  color: var(--gis-text-muted);
  margin-top: 2px;
  display: block;
}

.setting-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.setting-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.reminder-time {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: rgba(244, 249, 255, 0.8);
  border-radius: var(--gis-radius-sm);
  font-size: 13px;
  color: var(--gis-text-secondary);
}

.section-hint {
  margin-top: 8px;
  padding-left: 4px;
  font-size: 11px;
  color: var(--gis-text-muted);
}

.version-info {
  text-align: center;
  padding: 32px 20px;
}

.version-info p {
  font-size: 12px;
  color: var(--gis-text-muted);
  margin-bottom: 4px;
}

.bottom-space {
  height: 20px;
}
</style>
