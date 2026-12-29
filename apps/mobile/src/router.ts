import {
  createRouter,
  createWebHashHistory,
  type RouteRecordRaw,
  type RouterHistory,
} from 'vue-router'

export const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/dashboard' },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('./features/dashboard/DashboardView.vue'),
  },
  { path: '/map', name: 'map', component: () => import('./features/map/MapView.vue') },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('./features/settings/SettingsView.vue'),
  },
  {
    path: '/settings/account',
    name: 'account',
    component: () => import('./features/settings/AccountSettings.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/settings/suggestions',
    name: 'suggestions',
    component: () => import('./features/settings/SuggestionHistoryView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('./features/auth/ForgotPasswordView.vue'),
    meta: { hideTabBar: true },
  },
  {
    path: '/sign-in',
    name: 'sign-in',
    component: () => import('./features/auth/SignInView.vue'),
    meta: { hideTabBar: true },
  },
  {
    path: '/sign-up',
    name: 'sign-up',
    component: () => import('./features/auth/SignUpView.vue'),
    meta: { hideTabBar: true },
  },
]

/** Hash history avoids server routing in the Tauri webview. Tests pass a memory history. */
export const createAppRouter = (history: RouterHistory = createWebHashHistory()) =>
  createRouter({ history, routes })
