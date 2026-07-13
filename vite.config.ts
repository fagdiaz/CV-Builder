import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { atsPdfPlugin } from './scripts/atsPdfPlugin'
import { localPresetsPlugin } from './scripts/localPresetsPlugin'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), localPresetsPlugin(), atsPdfPlugin()],
  build: {
    target: 'es2022',
    sourcemap: false,
    emptyOutDir: true,
  }
})
