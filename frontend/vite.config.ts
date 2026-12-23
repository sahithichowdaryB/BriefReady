import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// In development, /api is forwarded to the FastAPI server.
// In Docker, nginx does the same job (see nginx.conf).
export default defineConfig(({ mode }) => {
  // The project's .env sits one level up. Only the two public Supabase values are
  // handed to the browser, picked by name: nothing else in that file (the service
  // role key, the Anthropic key) can ever end up in the bundle. The support contact
  // details are public too.
  const env = loadEnv(mode, '..', '')
  const pick = (name: string) => env[name] ?? process.env[name] ?? ''

  return {
    plugins: [react(), tailwindcss()],
    define: {
      __SUPABASE_URL__: JSON.stringify(pick('SUPABASE_URL')),
      __SUPABASE_KEY__: JSON.stringify(pick('SUPABASE_PUBLISHABLE_KEY')),
      // How to reach support: contact details, public by nature.
      __SUPPORT_EMAIL__: JSON.stringify(pick('SUPPORT_EMAIL')),
      __SUPPORT_PHONE__: JSON.stringify(pick('SUPPORT_PHONE')),
      __SUPPORT_HOURS__: JSON.stringify(pick('SUPPORT_HOURS')),
      __SUPPORT_URL__: JSON.stringify(pick('SUPPORT_URL')),
    },
    server: {
      proxy: {
        '/api': process.env.VITE_API_PROXY ?? 'http://localhost:8000',
      },
    },
  }
})
