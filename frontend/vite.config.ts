import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { localDevelopmentLogin } from './dev-login'

const apiTarget = 'http://127.0.0.1:8080'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localDevelopmentLogin(apiTarget)],
  // Keep the browser-facing Host for the API's same-origin checks.
  server: { proxy: { '/api': { target: apiTarget, changeOrigin: false } } },
})
