import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  // Chuyển /api sang máy chủ Zenith (server/) khi chạy dev
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: false,
        headers: {
          'x-forwarded-host': 'localhost:5173',
        },
      },
    },
  },

  // Khi chạy npm run preview
  preview: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: false,
        headers: {
          'x-forwarded-host': 'localhost:4173',
        },
      },
    },
  },
})