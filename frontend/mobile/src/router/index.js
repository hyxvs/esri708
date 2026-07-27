import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { requiresAuth: false }
  },
  {
    path: '/',
    name: 'Root',
    redirect: '/dashboard',
    meta: { requiresAuth: true }
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('@/views/Dashboard.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/elderly',
    name: 'ElderlyCare',
    component: () => import('@/views/ElderlyCare.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/emergency',
    name: 'Emergency',
    component: () => import('@/views/EmergencyCall.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/facilities',
    name: 'Facilities',
    component: () => import('@/views/Facilities.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/map',
    name: 'MapLayers',
    component: () => import('@/views/MapLayers.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/alarms',
    name: 'Alarms',
    component: () => import('@/views/Alarms.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/alarm-detail/:id',
    name: 'AlarmDetail',
    component: () => import('@/views/AlarmDetail.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('@/views/Profile.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/fence',
    name: 'FenceMonitor',
    component: () => import('@/views/FenceMonitor.vue'),
    meta: { requiresAuth: true }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()
  authStore.initAuth()

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    next('/login')
  } else if (to.path === '/login' && authStore.isAuthenticated) {
    next('/')
  } else {
    next()
  }
})

export default router
