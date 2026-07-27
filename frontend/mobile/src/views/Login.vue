<template>
  <div class="login-container">
    <div class="login-bg"></div>
    
    <div class="login-box">
      <div class="login-header">
        <div class="login-logo">
          <svg viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="22" fill="url(#logoGrad)" />
            <path d="M18 22h12v4H18zM18 30h8v4h-8z" fill="white" />
            <defs>
              <linearGradient id="logoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="var(--gis-accent)" />
              <stop offset="100%" stop-color="var(--gis-accent-strong)" />
            </linearGradient>
            </defs>
          </svg>
        </div>
        <h1>养老服务治理</h1>
        <p>智慧养老 · 关爱相伴</p>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" class="login-form">
        <el-form-item prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入用户名"
            prefix-icon="User"
            size="large"
          />
        </el-form-item>
        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            prefix-icon="Lock"
            size="large"
            show-password
            @keyup.enter="handleLogin"
          />
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            size="large"
            class="login-btn"
            :loading="loading"
            @click="handleLogin"
          >
            登录
          </el-button>
        </el-form-item>
      </el-form>

      <div class="login-footer">
        <p>默认账号：admin / admin</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const formRef = ref()
const loading = ref(false)

const form = reactive({
  username: '',
  password: ''
})

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const handleLogin = async () => {
  if (!formRef.value) return

  await formRef.value.validate(async (valid) => {
    if (!valid) return

    loading.value = true
    try {
      await authStore.login(form.username, form.password)
      ElMessage.success('登录成功')
      router.push('/')
    } catch (error) {
      ElMessage.error(error.response?.data?.error || '登录失败')
    } finally {
      loading.value = false
    }
  })
}
</script>

<style scoped>
.login-container {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.login-bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 14% 10%, rgba(140, 198, 255, 0.18), transparent 28%),
    radial-gradient(circle at 86% 2%, rgba(214, 237, 255, 0.5), transparent 24%),
    linear-gradient(180deg, #f8fbff 0%, #f1f7ff 48%, #edf4ff 100%);
}

.login-box {
  width: calc(100% - 48px);
  max-width: 380px;
  padding: 40px 32px;
  position: relative;
  z-index: 1;
  border-radius: var(--gis-radius-lg);
  border: 1px solid var(--gis-border);
  background: var(--gis-surface);
  box-shadow: var(--gis-shadow-lg);
  backdrop-filter: blur(10px);
}

.login-header {
  text-align: center;
  margin-bottom: 32px;
}

.login-logo {
  width: 64px;
  height: 64px;
  margin: 0 auto 16px;
}

.login-logo svg {
  width: 100%;
  height: 100%;
}

.login-header h1 {
  font-size: 24px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin-bottom: 8px;
  letter-spacing: 0.5px;
}

.login-header p {
  font-size: 13px;
  color: var(--gis-text-muted);
}

.login-form :deep(.el-form-item) {
  margin-bottom: 20px;
}

.login-form :deep(.el-input__wrapper) {
  min-height: 48px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 0 0 1px rgba(188, 210, 242, 0.86) inset;
  border-radius: var(--gis-radius-sm);
}

.login-form :deep(.el-input__inner) {
  font-size: 15px;
}

.login-btn {
  width: 100%;
  height: 48px;
  font-size: 16px;
  border: none;
  border-radius: var(--gis-radius-sm);
  letter-spacing: 2px;
  background: linear-gradient(180deg, var(--gis-accent) 0%, var(--gis-accent-strong) 100%);
  box-shadow: 0 10px 18px rgba(61, 125, 245, 0.2);
}

.login-footer {
  text-align: center;
  margin-top: 8px;
}

.login-footer p {
  font-size: 12px;
  color: var(--gis-text-muted);
}
</style>
