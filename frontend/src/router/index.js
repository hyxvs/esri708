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
    component: () => import('@/views/DashboardModule.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/spatial-governance',
    name: 'SpatialGovernance',
    component: () => import('@/views/SpatialGovernance.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/prediction-warning',
    name: 'PredictionWarning',
    component: () => import('@/views/PredictionWarning.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/emergency-response',
    name: 'EmergencyResponse',
    component: () => import('@/views/EmergencyResponse.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/service-coverage',
    name: 'ServiceCoverage',
    component: () => import('@/views/ServiceCoverageModule.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/management',
    redirect: '/spatial-governance',
    meta: { requiresAuth: true }
  },
  {
    path: '/prediction',
    redirect: '/prediction-warning',
    meta: { requiresAuth: true }
  },
  {
    path: '/smart-dispatch',
    redirect: '/emergency-response',
    meta: { requiresAuth: true }
  },
  {
    path: '/spatial-grading',
    redirect: '/spatial-governance',
    meta: { requiresAuth: true }
  },
  {
    path: '/admin',
    name: 'AdminManagement',
    component: () => import('@/views/AdminManagement.vue'),
    meta: { requiresAuth: true }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()
  
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    next('/login')
  } else if (to.path === '/login' && authStore.isAuthenticated) {
    next('/')
  } else {
    next()
  }
})

export default router
