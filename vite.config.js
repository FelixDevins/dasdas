import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Sandbox/preview only: the preview proxy reaches the dev server through a
// rotating sandbox hostname, so Vite's host allowlist must be relaxed there.
// With the flag unset the original strict behaviour is preserved.
const previewMode = process.env.BASE44_PREVIEW_MODE === '1'

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: previewMode ? true : undefined,
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:4000',
        changeOrigin: false,
      },
    },
  },
})
