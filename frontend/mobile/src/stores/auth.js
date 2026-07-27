import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi } from '@/api'

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('mobile_token') || '')
  const user = ref(JSON.parse(localStorage.getItem('mobile_user') || 'null'))

  const isAuthenticated = computed(() => !!token.value)

  async function login(username, password) {
    try {
      const response = await authApi.login(username, password)
      token.value = response.token
      user.value = response.user
      localStorage.setItem('mobile_token', response.token)
      localStorage.setItem('mobile_user', JSON.stringify(response.user))
      return response
    } catch (error) {
      throw error
    }
  }

  function logout() {
    token.value = ''
    user.value = null
    localStorage.removeItem('mobile_token')
    localStorage.removeItem('mobile_user')
  }

  function initAuth() {
    const savedToken = localStorage.getItem('mobile_token')
    const savedUser = localStorage.getItem('mobile_user')
    if (savedToken && savedUser) {
      token.value = savedToken
      user.value = JSON.parse(savedUser)
    }
  }

  return {
    token,
    user,
    isAuthenticated,
    login,
    logout,
    initAuth
  }
})
