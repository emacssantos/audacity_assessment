import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/docs': 'http://127.0.0.1:3001',
      '/openapi.json': 'http://127.0.0.1:3001'
    }
  }
})
