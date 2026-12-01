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
  server: { port: 5173 },
  environments: {
    rsc: {
      resolve: {
        // серверні бібліотеки з нативними/CommonJS-залежностями лишаємо зовнішніми
        external: ['pg', 'pdfmake', 'exceljs', 'nodemailer'],
      },
    },
  },
})
