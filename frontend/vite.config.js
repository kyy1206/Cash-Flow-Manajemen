import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (mode === 'production') {
    const apiUrl = env.VITE_API_URL?.trim()
    let isSecureApiUrl = apiUrl === '/api'

    if (apiUrl && !isSecureApiUrl) {
      try {
        const url = new URL(apiUrl)
        const path = url.pathname.replace(/\/+$/, '')
        isSecureApiUrl = url.protocol === 'https:'
          && !['localhost', '127.0.0.1', '::1'].includes(url.hostname)
          && path.endsWith('/api')
          && !url.search
          && !url.hash
          && !url.username
          && !url.password
      } catch {
        isSecureApiUrl = false
      }
    }

    if (!isSecureApiUrl) {
      throw new Error('Production build requires VITE_API_URL to be /api or an HTTPS backend URL ending in /api.')
    }
  }

  return {
    plugins: [react()],
  }
})
