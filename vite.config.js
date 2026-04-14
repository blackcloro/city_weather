import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/weather': {
        target: 'https://api.weather.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/weather/, '/v2/pws/observations/current'),
      },
    },
  },
})
