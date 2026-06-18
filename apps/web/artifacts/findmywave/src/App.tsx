import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { SessionExpiredDialog } from "@/components/SessionExpiredDialog";
import { useEffect } from "react";
import NotFound from "@/pages/not-found";

import { Navbar } from "@/components/layout/Navbar";
import { ThemeProvider } from "@/components/theme-provider";
import { Home } from "@/pages/home";
import { Search } from "@/pages/search";
import { OrderPage } from "@/pages/order";
import { Login } from "@/pages/auth/login";
import { Register } from "@/pages/auth/register";
import { PhotographerDashboard } from "@/pages/photographer/dashboard";
import { PhotographerSessions } from "@/pages/photographer/sessions";
import { PhotographerSessionDetail } from "@/pages/photographer/session-detail";
import { PhotographerUploadSession } from "@/pages/photographer/upload-session";
import { ProfileSettings } from "@/pages/photographer/profile/account";
import { AdminDashboard } from "@/pages/admin/dashboard";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});


function RootRoute() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    // Do not redirect anonymous users to the photographer dashboard
    if (!isLoading && isAuthenticated && !user?.is_anonymous) {
      navigate("/photographer");
    }
  }, [isAuthenticated, isLoading, navigate, user]);

  if (isLoading) return null;
  return <Home />;
}

function StripeMobileRefreshRedirect() {
  useEffect(() => {
    window.location.href = "findmywave://onboarding/refresh";
  }, []);
  return null;
}

function StripeMobileReturnRedirect() {
  useEffect(() => {
    window.location.href = "findmywave://onboarding/return";
  }, []);
  return null;
}

function StripeWebRefreshRedirect() {
  const [, navigate] = useLocation();
  useEffect(() => {
    navigate("/account?refresh=true");
  }, [navigate]);
  return null;
}

function StripeWebReturnRedirect() {
  const [, navigate] = useLocation();
  useEffect(() => {
    navigate("/account?return=true");
  }, [navigate]);
  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={RootRoute} />
      <Route path="/search/:searchId" component={Search} />
      <Route path="/orders/:id" component={OrderPage} />
      
      <Route path="/auth/login" component={Login} />
      <Route path="/auth/register" component={Register} />
      
      <Route path="/photographer" component={PhotographerDashboard} />
      <Route path="/photographer/upload-session" component={PhotographerUploadSession} />
      <Route path="/photographer/sessions" component={PhotographerSessions} />
      <Route path="/photographer/sessions/:id" component={PhotographerSessionDetail} />
      
      {/* Stripe Connect Onboarding redirects */}
      <Route path="/photographer/onboarding/refresh" component={StripeWebRefreshRedirect} />
      <Route path="/photographer/onboarding/return" component={StripeWebReturnRedirect} />
      <Route path="/photographer/onboarding/refresh/mobile" component={StripeMobileRefreshRedirect} />
      <Route path="/photographer/onboarding/return/mobile" component={StripeMobileReturnRedirect} />
      
      <Route path="/account" component={ProfileSettings} />
      
      <Route path="/admin" component={AdminDashboard} />
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="findmywave-theme" attribute="class">
        <AuthProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <AppLayout />
            </WouterRouter>
            <Toaster />
            <SessionExpiredDialog />
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function AppLayout() {
  const [location] = useLocation();
  const hideNavbarRoutes = ['/account', '/photographer/upload-session'];
  
  return (
    <>
      {!hideNavbarRoutes.includes(location) && <Navbar />}
      <Router />
    </>
  );
}

export default App;
