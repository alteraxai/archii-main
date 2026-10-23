import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { importApi } from './server/viteImportPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), importApi()],
})
