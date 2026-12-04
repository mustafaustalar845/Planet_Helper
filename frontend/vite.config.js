import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Docker Desktop on Windows: file changes in a bind mount are not always
    // reported to the container, so polling keeps hot reload working.
    watch: { usePolling: true, interval: 300 },
  },
})
