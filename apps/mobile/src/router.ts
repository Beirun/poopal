import {
  createRouter,
  createWebHashHistory,
  type Router,
  type RouteRecordRaw,
  type RouterHistory,
} from 'vue-router'
// Bundled in the main chunk, so the policies open with no network, even where chunks load over the network.
import PolicyView from './features/settings/PolicyView.vue'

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
    path: '/settings/account/personal',
    name: 'personal-info',
    component: () => import('./features/settings/PersonalInfoView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/settings/account/password',
    name: 'change-password',
    component: () => import('./features/settings/ChangePasswordView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/settings/suggestions',
    name: 'suggestions',
    component: () => import('./features/settings/SuggestionHistoryView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/settings/privacy',
    name: 'privacy',
    component: PolicyView,
    meta: { policy: 'privacy' },
  },
  {
    path: '/settings/terms',
    name: 'terms',
    component: PolicyView,
    meta: { policy: 'terms' },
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

const previous = new WeakMap<Router, string | null>()

/** Where the current screen was opened from, or null when it was the first screen. */
export const previousPath = (router: Router) => previous.get(router) ?? null

/** Hash history avoids server routing in the Tauri webview. Tests pass a memory history. */
export function createAppRouter(history: RouterHistory = createWebHashHistory()) {
  const router = createRouter({ history, routes })
  router.afterEach((_to, from) => {
    previous.set(router, from.matched.length ? from.fullPath : null)
  })
  return router
}
