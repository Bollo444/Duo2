import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    // Allow the Cloudflare Zero Trust tunnel hostname (and its subdomains) so
    // requests proxied through duo2.decouvertquatrieme.online aren't 403'd by
    // Vite's default localhost-only allowedHosts check. "localhost" stays
    // allowed for plain local development.
    allowedHosts: [".decouvertquatrieme.online", "localhost"],
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  define: {
    global: "window",
    "process.env.GOOGLE_MAPS_PLATFORM_KEY": JSON.stringify(process.env.GOOGLE_MAPS_PLATFORM_KEY || ""),
  },
  build: {
    rollupOptions: {
      output: {
        // Split heavy vendor libraries into separate chunks to avoid the
        // single 1.7MB bundle and improve caching. Vite 8/rolldown requires a
        // function here (object form is no longer supported).
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) {
            return 'vendor-react';
          }
          if (id.includes('framer-motion')) return 'vendor-motion';
          if (id.includes('socket.io-client') || id.includes('engine.io-client')) return 'vendor-socket';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
          if (id.includes('leaflet') || id.includes('react-leaflet') || id.includes('react-google-maps')) {
            return 'vendor-maps';
          }
          if (id.includes('@radix-ui')) return 'vendor-radix';
          if (/lucide-react|sonner|cmdk|vaul|embla-carousel|date-fns|react-day-picker/.test(id)) {
            return 'vendor-ui';
          }
          return 'vendor';
        },
      },
    },
  },
}));
