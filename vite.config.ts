import 'dotenv/config'
import react from '@vitejs/plugin-react'
import rsc from '@vitejs/plugin-rsc'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    rsc({
      entries: {
        rsc: './src/framework/entry.rsc.tsx',
        ssr: './src/framework/entry.ssr.tsx',
        client: './src/framework/entry.browser.tsx',
      },
    }),
    react(),
    tailwindcss(),
  ],
  // port 3000; if taken, Vite automatically picks the next free one (3001, …)
  server: { port: 3000, strictPort: false },
  preview: { port: 3000, strictPort: false },
  environments: {
    rsc: {
      resolve: {
        // keep server libraries with native/CommonJS dependencies external
        external: ['pg', 'pdfmake', 'exceljs', 'nodemailer'],
      },
    },
  },
})
