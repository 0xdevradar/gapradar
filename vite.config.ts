import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A relative base keeps the build portable: it works at a domain root (Vercel)
// and under a repository sub-path (GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react()],
  // The commit a bundle was built from, so a check can tell which build is
  // live. Vercel sets the variable; elsewhere the bundle carries an empty id.
  define: {
    __BUILD_ID__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA ?? ''),
  },
})
