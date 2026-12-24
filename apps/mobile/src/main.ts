import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { installGuards } from './features/auth/guards'
import { useSessionStore } from './features/auth/session'
import { createQueryClient } from './lib/query'
import { createAppRouter } from './router'
import './styles/main.css'

const app = createApp(App)
const pinia = createPinia()
const router = createAppRouter()

app.use(pinia).use(router).use(VueQueryPlugin, { queryClient: createQueryClient() })
installGuards(router, useSessionStore(pinia))
if (import.meta.env.DEV) await import('./lib/test-hooks')

app.mount('#app')
