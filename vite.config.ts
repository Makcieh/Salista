import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Record the API base in the same build that Capacitor copies into the APK.
// Gradle checks the copied assets, even for releases built inside Android Studio.
function androidBuildInfo(): Plugin {
  let apiBase = ''
  return {
    name: 'salista-android-build-info',
    apply: 'build',
    configResolved(config) {
      if (config.mode !== 'android') return
      apiBase = config.env.VITE_API_BASE_URL || ''
      if (apiBase) {
        const url = new URL(apiBase)
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
          throw new Error('VITE_API_BASE_URL must be an HTTPS API base URL')
        }
      }
    },
    generateBundle() {
      if (apiBase) this.emitFile({
        type: 'asset', fileName: 'salista-api.json', source: JSON.stringify({ apiBase }),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), androidBuildInfo()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
})
