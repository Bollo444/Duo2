import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { useMilestoneCelebration } from "@/hooks/useMilestoneCelebration";
import { ThemeProvider } from "@/hooks/useTheme";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { useServiceWorker } from "@/hooks/useServiceWorker";
import { AppLockGate } from "@/components/app-lock/AppLockGate";
import { FloatingHearts } from "@/components/widgets/FloatingHearts";
import { QuickPopUpOverlay } from "@/components/notifications/QuickPopUpOverlay";
import { CosmicBackground } from "@/components/ui/CosmicBackground";
import { CelebrationLayer } from "@/components/ui/CelebrationLayer";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import Index from "./pages/Index";
import Todos from "./pages/Todos";
import StoryViewPage from "./pages/StoryViewPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <div className="perspective-1600 w-full h-full min-h-screen">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.985, rotateX: 6 }}
        animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
        exit={{ opacity: 0, y: -16, scale: 0.99, rotateX: -4, filter: "blur(6px)" }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="w-full h-full min-h-screen"
      >
        {children}
      </motion.div>
    </div>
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

  // Anniversary milestone confetti (30 / 100 / 365 days) on app launch
  const { couple } = useAuth();
  useMilestoneCelebration(couple);

  return (
    <AppLockGate>
      {/* Cinematic 3D cosmic background layer (behind everything, z-0) */}
      <CosmicBackground />
      {/* Global confetti layer - survives navigation between flows */}
      <CelebrationLayer />
      <div className="relative z-10">
        <Toaster />
        <Sonner />
        <InstallPrompt />
        <FloatingHearts />
        <QuickPopUpOverlay />
        <BrowserRouter>
          <AnimatedRoutes />
        </BrowserRouter>
      </div>
    </AppLockGate>
  );
}

const App = () => (
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <ThemeProvider>
            <AppContent />
          </ThemeProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </MotionConfig>
);

export default App;
