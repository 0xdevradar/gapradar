import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A relative base keeps the build portable: it works at a domain root (Vercel)
// and under a repository sub-path (GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react()],
})
