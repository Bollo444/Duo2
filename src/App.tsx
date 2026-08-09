import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "@/hooks/useTheme";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { useServiceWorker } from "@/hooks/useServiceWorker";
import { AppLockGate } from "@/components/app-lock/AppLockGate";
import { FloatingHearts } from "@/components/widgets/FloatingHearts";
import { QuickPopUpOverlay } from "@/components/notifications/QuickPopUpOverlay";
import { AnimatePresence, motion } from "framer-motion";
import Index from "./pages/Index";
import Todos from "./pages/Todos";
import StoryViewPage from "./pages/StoryViewPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="w-full h-full min-h-screen"
    >
      {children}
    </motion.div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><Index /></PageTransition>} />
        <Route path="/todos" element={<PageTransition><Todos /></PageTransition>} />
        <Route path="/stories/:storyId" element={<PageTransition><StoryViewPage /></PageTransition>} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
}

function AppContent() {
  // Register service worker for PWA
  useServiceWorker();

  return (
    <AppLockGate>
      <Toaster />
      <Sonner />
      <InstallPrompt />
      <FloatingHearts />
      <QuickPopUpOverlay />
      <BrowserRouter>
        <AnimatedRoutes />
      </BrowserRouter>
    </AppLockGate>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <ThemeProvider>
          <AppContent />
        </ThemeProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
