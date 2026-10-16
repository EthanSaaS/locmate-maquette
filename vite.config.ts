import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  optimizeDeps: { entries: ['index.html', 'video.html'] },
  // Film de présentation : VIDEO_BUILD=1 ajoute la page video.html au build
  build: process.env.VIDEO_BUILD ? { rollupOptions: { input: { main: 'index.html', video: 'video.html' } } } : {},
})
