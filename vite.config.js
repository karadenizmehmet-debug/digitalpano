import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// GitHub Pages'te site /digitalpano/ altında yayınlanır.
// İki sayfa: pano/panel (index.html) ve öğretmen sayfası (ac.html → /ac).
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/digitalpano/' : '/',
  plugins: [react()],
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), ac: resolve(__dirname, 'ac.html') } } },
})
