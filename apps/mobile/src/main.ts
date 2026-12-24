import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { installGuards } from './features/auth/guards'
import { useSessionStore } from './features/auth/session'
import { useTrackerStore } from './features/dashboard/tracker-store'
import { createQueryClient } from './lib/query'
import { useThemeStore } from './lib/theme'
import { startSyncRuntime } from './lib/sync/runtime'
import { createAppRouter } from './router'
import './styles/main.css'

const app = createApp(App)
const queryClient = createQueryClient()
const pinia = createPinia()
const router = createAppRouter()

app.use(pinia).use(router).use(VueQueryPlugin, { queryClient })
const session = useSessionStore(pinia)
installGuards(router, session)
startSyncRuntime({
  session,
  queryClient,
  onEntriesChanged: () => void useTrackerStore(pinia).refresh(),
})
void useThemeStore(pinia).init()
if (import.meta.env.DEV) await import('./lib/test-hooks')

app.mount('#app')
