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
]

/** Hash history avoids server routing in the Tauri webview. Tests pass a memory history. */
export const createAppRouter = (history: RouterHistory = createWebHashHistory()) =>
  createRouter({ history, routes })
