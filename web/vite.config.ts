import react from '@vitejs/plugin-react'
import { defineConfig, searchForWorkspaceRoot } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      // The puzzle JSON lives in ../data (shared with the Python pipeline).
      allow: [searchForWorkspaceRoot(process.cwd()), '../data'],
    },
  },
})
