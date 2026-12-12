import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readDotEnv } from './server/dotenv.js'

// Vite reads .env by itself only for keys with a VITE_ prefix. This one is a
// plain key, so it is read here. The same key, set in the host's environment,
// wins over the file.
export default defineConfig(() => {
  const localEnv = readDotEnv(new URL('.env', import.meta.url))
  const builderCode = (process.env.BUILDER_CODE ?? localEnv.BUILDER_CODE ?? '').trim()
  // The page shows the code the paid endpoint carries. Without it there is
  // nothing true to show, so the build stops here.
  if (builderCode === '') {
    throw new Error('BUILDER_CODE is not set. Put it in .env (see .env.example) or in the environment.')
  }

  return {
    base: './',
    plugins: [react()],
    // Local Vite does not host Vercel functions. Forward only the free public
    // data proxy, so development and preview use the same real data as the site.
    server: {
      proxy: {
        '/api/proxy': { target: 'https://gapradar-pi.vercel.app', changeOrigin: true },
      },
    },
    preview: {
      proxy: {
        '/api/proxy': { target: 'https://gapradar-pi.vercel.app', changeOrigin: true },
      },
    },
    define: {
      // The commit a bundle was built from, so a check can tell which build is
      // live. Vercel sets the variable; elsewhere the bundle carries an empty id.
      __BUILD_ID__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA ?? ''),
      __BUILDER_CODE__: JSON.stringify(builderCode),
    },
  }
})
