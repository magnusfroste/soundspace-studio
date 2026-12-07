import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { StudioLayout } from "@/components/StudioLayout";
import AuthPage from "@/pages/Auth";
import NotFound from "@/pages/NotFound";

const StudioPage = lazy(() => import("@/pages/Studio"));
const IntegrationsPage = lazy(() => import("@/pages/Integrations"));

function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="animate-pulse text-muted-foreground text-sm">Loading…</div>
    </div>
  );
}

function LazyFallback() {
  return (
    <div className="flex items-center justify-center py-24">
      <div className="animate-pulse text-muted-foreground text-sm">Loading…</div>
    </div>
  );
}

const queryClient = new QueryClient();

/** `/` leads to the studio when signed in, else to sign-in. */
function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return <Navigate to={user ? "/studio" : "/auth"} replace />;
}

function AuthGuard() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (user) return <Navigate to="/studio" replace />;
  return <AuthPage />;
}

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/auth" replace />;
  return <StudioLayout />;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="dark" storageKey="soundspace-theme">
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/auth" element={<AuthGuard />} />
              <Route element={<ProtectedRoutes />}>
                <Route path="/studio" element={<Suspense fallback={<LazyFallback />}><StudioPage /></Suspense>} />
                <Route path="/integrations" element={<Suspense fallback={<LazyFallback />}><IntegrationsPage /></Suspense>} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
