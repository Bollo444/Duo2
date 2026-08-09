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
        // single 1.7MB bundle and improve caching (Codex advisor hardening)
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-motion": ["framer-motion"],
          "vendor-socket": ["socket.io-client"],
          "vendor-supabase": ["@supabase/supabase-js"],
          "vendor-charts": ["recharts"],
          "vendor-maps": ["leaflet", "react-leaflet", "@vis.gl/react-google-maps"],
          "vendor-ui": [
            "lucide-react",
            "sonner",
            "cmdk",
            "vaul",
            "embla-carousel-react",
            "date-fns",
            "react-day-picker",
          ],
          "vendor-radix": [
            "@radix-ui/react-accordion",
            "@radix-ui/react-alert-dialog",
            "@radix-ui/react-aspect-ratio",
            "@radix-ui/react-avatar",
            "@radix-ui/react-checkbox",
            "@radix-ui/react-collapsible",
            "@radix-ui/react-context-menu",
            "@radix-ui/react-dialog",
            "@radix-ui/react-dropdown-menu",
            "@radix-ui/react-hover-card",
            "@radix-ui/react-label",
            "@radix-ui/react-menubar",
            "@radix-ui/react-navigation-menu",
            "@radix-ui/react-popover",
            "@radix-ui/react-progress",
            "@radix-ui/react-radio-group",
            "@radix-ui/react-scroll-area",
            "@radix-ui/react-select",
            "@radix-ui/react-separator",
            "@radix-ui/react-slider",
            "@radix-ui/react-slot",
            "@radix-ui/react-switch",
            "@radix-ui/react-tabs",
            "@radix-ui/react-toast",
            "@radix-ui/react-toggle",
            "@radix-ui/react-toggle-group",
            "@radix-ui/react-tooltip",
          ],
        },
      },
    },
  },
}));
