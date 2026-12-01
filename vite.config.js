import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const API = process.env.VITE_API_TARGET || 'http://localhost:3001'

// Bibliothèques stables regroupées : elles restent en cache du navigateur d'une version de REVONE à l'autre.
const VENDOR_GROUPS = [
  ['vendor-react', ['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler']],
  ['vendor-motion', ['framer-motion', 'motion-dom', 'motion-utils']],
  ['vendor-query', ['@tanstack']],
  ['vendor-ui', ['sonner', 'next-themes', 'class-variance-authority', 'clsx', 'tailwind-merge']],
]

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  server: {
    port: 5173,
    proxy: { '/api': { target: API, changeOrigin: false } }, // l'API et le front partagent la même origine côté navigateur
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Les visionneuses lourdes (PowerPoint, tableurs, filigrane PDF) ne sont chargées qu'à l'ouverture d'un tel document
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          const pkg = id.split('node_modules/').pop()
          for (const [name, prefixes] of VENDOR_GROUPS) {
            if (prefixes.some((p) => pkg === p || pkg.startsWith(`${p}/`))) return name
          }
          return undefined
        },
      },
    },
  },
})
