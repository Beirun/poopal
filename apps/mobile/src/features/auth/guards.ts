import type { Router } from 'vue-router'
import type { useSessionStore } from './session'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresAdmin?: boolean
    hideTabBar?: boolean
  }
}

/**
 * Hides screens the visitor should not see. This is only a convenience. The server decides what an
 * account may do (FR-029), so every protected route also checks the role there.
 */
export function installGuards(router: Router, session: ReturnType<typeof useSessionStore>) {
  router.beforeEach(async (to) => {
    if (!session.ready) await session.restore()
    if (to.meta.requiresAdmin && !session.isAdmin) {
      return session.isSignedIn
        ? { path: '/dashboard' }
        : { path: '/sign-in', query: { redirect: to.fullPath } }
    }
    if (to.meta.requiresAuth && !session.isSignedIn)
      return { path: '/sign-in', query: { redirect: to.fullPath } }
    return true
  })
}
