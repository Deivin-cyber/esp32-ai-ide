import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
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
  server: {
    // HMR stability
    hmr: {
      protocol: 'ws',
      host: 'localhost',
      port: 5173,
    },
  },
})

