import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { defineConfig, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'

const require = createRequire(import.meta.url)
const apiTarget = process.env.WORKBENCH_API_TARGET

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    proxy: apiTarget ? {
      '/api': {
        target: apiTarget,
        configure(proxy) {
          proxy.on('error', (_error, _request, response) => {
            if (typeof response?.writeHead !== 'function' || response.headersSent || response.writableEnded) return
            response.writeHead(503, { 'Content-Type': 'application/json' })
            response.end(JSON.stringify({ error: 'Could not reach the firmware backend. Start the backend server, then try again.' }))
          })
        },
      },
    } : undefined,
    fs: {
      allow: [
        searchForWorkspaceRoot(fileURLToPath(new URL('.', import.meta.url))),
        fileURLToPath(new URL('../backend/db/boardProfiles.json', import.meta.url)),
        fileURLToPath(new URL('../backend/db/components.json', import.meta.url)),
        fileURLToPath(new URL('../firmware/components/', import.meta.url)),
        fileURLToPath(new URL('../firmware/passive components/resistor.svg', import.meta.url)),
        fileURLToPath(new URL('../firmware/microcontoller/esp32s3.svg', import.meta.url)),
      ],
    },
  },
  plugins: [
    {
      name: 'workbench-local-api',
      apply: 'serve',
      configureServer(server) {
        if (apiTarget || server.config.env.VITE_API_BASE) return
        const app = require('../backend/server.js')
        server.middlewares.use((request, response, next) => {
          if (!/^\/api(?:\/|\?|$)/.test(request.url || '')) return next()
          app(request, response)
        })
      },
    },
    react({
      // Disable Babel as Vite handles JSX transformation
      babel: false,
      // Fast Refresh for HMR reliability
      fastRefresh: true,
    }),
  ],
  // Explicit browser compatibility
  build: {
    target: 'ES2020',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
    rollupOptions: {
      output: {
        format: 'es',
      },
    },
  },
  // Optimize dependencies
  optimizeDeps: {
    include: ['react', 'react-dom', 'lucide-react', 'framer-motion'],
  },
})

