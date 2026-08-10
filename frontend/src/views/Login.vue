<template>
  <div class="login-container">
    <div class="login-orb login-orb--left" />
    <div class="login-orb login-orb--right" />

    <section class="login-box">
      <div class="login-header">
        <span class="login-badge">智慧养老</span>
        <h1>养老服务治理平台</h1>
        <p>轻量、清爽、现代化的业务入口</p>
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
            登录系统
          </el-button>
        </el-form-item>
      </el-form>

      <div class="login-footer">
        <p>默认账号：admin / admin</p>
      </div>
    </section>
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

  try {
    await formRef.value.validate()
  } catch {
    return
  }

  loading.value = true
  try {
    await authStore.login(form.username, form.password)
    ElMessage.success('登录成功')
    router.push('/')
  } catch (error) {
    console.error('登录失败:', error)
    ElMessage.error(error.response?.data?.error || '登录失败')
  } finally {
    loading.value = false
  }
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
  background:
    radial-gradient(circle at 18% 18%, rgba(126, 199, 255, 0.28), transparent 26%),
    radial-gradient(circle at 82% 12%, rgba(216, 240, 255, 0.7), transparent 24%),
    linear-gradient(180deg, #f9fbff 0%, #f2f7ff 52%, #edf4ff 100%);
}

.login-orb {
  position: absolute;
  border-radius: 999px;
  filter: blur(20px);
  opacity: 0.8;
  pointer-events: none;
}

.login-orb--left {
  width: 260px;
  height: 260px;
  left: -40px;
  top: 60px;
  background: rgba(126, 199, 255, 0.22);
}

.login-orb--right {
  width: 320px;
  height: 320px;
  right: -80px;
  bottom: 40px;
  background: rgba(191, 225, 255, 0.36);
}

.login-box {
  width: min(420px, calc(100% - 32px));
  padding: 34px;
  position: relative;
  z-index: 1;
  border-radius: 28px;
  border: 1px solid rgba(188, 210, 242, 0.86);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(244, 249, 255, 0.96));
  box-shadow: 0 26px 52px rgba(98, 143, 210, 0.16);
  backdrop-filter: blur(12px);
}

.login-header {
  text-align: center;
  margin-bottom: 28px;
}

.login-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px 12px;
  margin-bottom: 14px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--gis-accent-strong);
  background: rgba(90, 168, 255, 0.12);
  border: 1px solid rgba(188, 210, 242, 0.82);
}

.login-header h1 {
  font-size: 28px;
  font-weight: 700;
  color: var(--gis-text-primary);
  margin-bottom: 10px;
  letter-spacing: 1px;
}

.login-header p {
  font-size: 14px;
  color: var(--gis-text-muted);
}

.login-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.login-form :deep(.el-input__wrapper) {
  min-height: 48px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 0 0 1px rgba(188, 210, 242, 0.86) inset;
  border-radius: 14px;
}

.login-form :deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px rgba(124, 172, 237, 0.92) inset;
}

.login-form :deep(.el-input__wrapper.is-focus) {
  box-shadow:
    0 0 0 1px rgba(90, 168, 255, 0.98) inset,
    0 0 0 4px rgba(90, 168, 255, 0.12);
}

.login-form :deep(.el-input__inner) {
  color: var(--gis-text-primary);
}

.login-form :deep(.el-input__inner)::placeholder {
  color: var(--gis-text-muted);
}

.login-form :deep(.el-input__prefix) {
  color: #89a1c8;
}

.login-btn {
  width: 100%;
  height: 48px;
  font-size: 16px;
  border: none;
  border-radius: 14px;
  letter-spacing: 2px;
  background: linear-gradient(180deg, #82c7ff 0%, #3b82f6 100%);
  box-shadow: 0 14px 24px rgba(59, 130, 246, 0.24);
}

.login-footer {
  text-align: center;
  margin-top: 6px;
}

.login-footer p {
  font-size: 12px;
  color: var(--gis-text-muted);
}
</style>
