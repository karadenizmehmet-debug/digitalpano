import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { copyFileSync } from 'node:fs'

// GitHub Pages'te site /digitalpano/ altında yayınlanır.
// İki sayfa: pano/panel (index.html) ve öğretmen sayfası (ac.html → /ac).
// GitHub Pages'te yönlendirme kuralı yok: okul adresleri (/digitalpano/okul) 404 verir. Pages bilinmeyen adreste
// 404.html'i gösterdiği için ana sayfanın kopyası konur; okul adresten okunur. Firebase'de bunu firebase.json yapar.
const pagesOkulAdresi = () => ({ name: 'pages-okul-adresi', apply: 'build', closeBundle() { copyFileSync(resolve(__dirname, 'dist/index.html'), resolve(__dirname, 'dist/404.html')) } })

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/digitalpano/' : '/',
  plugins: [react(), ...(process.env.GITHUB_PAGES ? [pagesOkulAdresi()] : [])],
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), ac: resolve(__dirname, 'ac.html') } } },
})
