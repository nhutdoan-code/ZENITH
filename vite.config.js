import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxy = {
  target: 'http://localhost:3001',
  changeOrigin: true,
  configure: (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      proxyReq.setHeader('origin', 'http://localhost:3001')
    })
  },
}

export default defineConfig({
  plugins: [react()],

  server: {
    proxy: {
      '/api': apiProxy,
    },
  },

  preview: {
    proxy: {
      '/api': apiProxy,
    },
  },
})