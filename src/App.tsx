import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useParams, useMatch, Navigate, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { useEffect, useLayoutEffect, useState } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { useViewStore } from "@/store/useViewStore";
import { useGoalsStore } from "@/store/useGoalsStore";
import { useBillingStore } from "@/store/useBillingStore";
import { useWishlistStore } from "@/store/useWishlistStore";
import { useTodoStore } from "@/store/useTodoStore";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { AccountDropdown } from "@/components/auth/AccountDropdown";
import { GoalDetailView } from "@/components/goals/GoalDetailView";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { UpgradeModal } from "@/components/billing/UpgradeModal";
import { Outlet } from "react-router-dom";
import Index from "./pages/Index";
import Workroom from "./pages/Workroom";
import Login from "./pages/Login";
import Callback from "./pages/Callback";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import { ApiClientError, apiClient } from "./services/apiClient";
import { goalsService } from "./services/goalsService";
import { ObjectFrame } from "./components/layout/ObjectFrame";
import { authService } from "./services/authService";
import { isBillingEnabled } from "@/services/billingService";
import { findGoalById, visibleGoalId } from "./lib/goalRouteSelection";

const queryClient = new QueryClient();

// Protected route wrapper - redirects to login if not authenticated
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const user = useAuthStore((state) => state.user);
  const isDemoMode = useAuthStore((state) => state.isDemoMode);
  const location = useLocation();

  // Wait for Zustand persist to rehydrate from localStorage before making auth
  // decisions. Without this, the first render sees user=null and flashes /login.
  const [hasHydrated, setHasHydrated] = useState(
    () => useAuthStore.persist.hasHydrated()
  );

  useEffect(() => {
    if (!hasHydrated) {
      return useAuthStore.persist.onFinishHydration(() => setHasHydrated(true));
    }
  }, [hasHydrated]);

  if (!hasHydrated) return null;

  // Allow access if user is logged in OR if demo mode is enabled
  if (!user && !isDemoMode) {
    // Redirect to login, preserving the intended destination
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

function useVisibleGoalId(routeGoalId: string | undefined) {
  const currentGoalId = useViewStore(state => state.currentGoalId);
  const drilldownRootId = useViewStore(state => state.goalNavigationStack[0]);
  return visibleGoalId(routeGoalId, currentGoalId, drilldownRootId);
}

// Main layout that persists across routes
const MainLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const goalRoute = useMatch('/goals/:goalId');
  const isGoalRoute = !!goalRoute;
  const displayedGoalId = useVisibleGoalId(goalRoute?.params.goalId);
  const isWorkroomRoute = location.pathname === "/workroom";
  const isSettingsRoute = location.pathname === '/settings';
  const isDemoMode = useAuthStore((state) => state.isDemoMode);
  const isChatMinimized = useViewStore((state) => state.isChatMinimized);
  const toggleChatMinimized = useViewStore((state) => state.toggleChatMinimized);
  const closeGoal = useViewStore((state) => state.closeGoal);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);

  const setSidebarOpen = useViewStore(state => state.setSidebarOpen);
  useLayoutEffect(() => {
    // Direct links may never mount Today. Only reset on breakpoint changes,
    // not when a mobile keyboard or address bar resizes the viewport.
    const desktop = window.matchMedia('(min-width: 1024px)');
    const sync = () => setSidebarOpen(desktop.matches);
    sync();
    desktop.addEventListener('change', sync);
    return () => desktop.removeEventListener('change', sync);
  }, [setSidebarOpen]);

  // Don't render layout for auth pages
  if (['/login', '/auth/callback'].includes(location.pathname)) {
    return <Outlet />;
  }

  const handleBackFromGoal = () => {
    closeGoal();
    navigate('/');
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-background grid-bg">
        {/* Only show Sidebar and ChatSidebar if NOT on settings page */}
        {!isSettingsRoute && <Sidebar isGoalView={isGoalRoute} />}
        {!isSettingsRoute && (
          <Header
            accountDropdownOpen={accountDropdownOpen}
            setAccountDropdownOpen={setAccountDropdownOpen}
          />
        )}
        {!isSettingsRoute && !isWorkroomRoute && (
          <ChatSidebar
            mode={isGoalRoute ? "goal" : "creation"}
            goalId={displayedGoalId}
            isMinimized={isChatMinimized}
            onToggleMinimize={toggleChatMinimized}
            onBackFromGoal={handleBackFromGoal}
          />
        )}
        <Outlet />

        {/* Account dropdown - rendered outside header for full viewport height */}
        {!isSettingsRoute && (
          <AccountDropdown
            isOpen={accountDropdownOpen}
            onClose={() => setAccountDropdownOpen(false)}
          />
        )}

        {/* Global UpgradeModal */}
        {!isDemoMode && isBillingEnabled() && <UpgradeModal />}
      </div>
    </ProtectedRoute>
  );
};

// Inner app component that initializes the store
const AppContent = () => {
  const theme = useAuthStore((state) =>
    state.isDemoMode ? state.demoTheme : state.user ? state.settings.theme : 'miami-vice'
  );
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);

  // A saved session can arrive before a cached profile. Keep the original
  // protected URL until the profile check settles; login and OAuth stay public.
  const [checkingSession, setCheckingSession] = useState(() => authService.isAuthenticated());
  const initializeApp = useAuthStore((state) => state.initializeApp);
  const logout = useAuthStore((state) => state.logout);
  const userId = useAuthStore((state) => state.user?.id);
  const isDemoMode = useAuthStore((state) => state.isDemoMode);
  const fetchGoals = useGoalsStore((state) => state.fetchGoals);
  const fetchBilling = useBillingStore((state) => state.fetchBilling);
  const fetchWishlist = useWishlistStore((state) => state.fetchItems);
  const fetchTodos = useTodoStore((state) => state.fetchItems);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  useKeyboardShortcuts(); // Initialize keyboard shortcuts

  // Register 401 callback to properly log out (clear user state + redirect)
  useEffect(() => {
    apiClient.setUnauthorizedCallback(() => {
      logout();
      navigate('/login', { state: { from: location }, replace: true });
    });
    return () => {
      apiClient.setUnauthorizedCallback(null);
    };
  }, [logout, navigate, location]);

  useEffect(() => {
    initializeApp().finally(() => setCheckingSession(false)).then(() => {
      const { user, isDemoMode } = useAuthStore.getState();
      if (user) {
        fetchGoals();
        if (!isDemoMode) fetchBilling();
      }
    });
  }, [initializeApp, fetchGoals, fetchBilling]);

  // AppContent stays mounted while the login route navigates into the app, so
  // wait for session startup and follow identity, not cached profile object replacements.
  useEffect(() => {
    if (!checkingSession && (userId || isDemoMode)) {
      void fetchWishlist();
      void fetchTodos();
    }
  }, [checkingSession, userId, isDemoMode, fetchWishlist, fetchTodos]);

  // Checkout returns via a full navigation. Bootstrap fetches the actual plan;
  // the return URL alone cannot confirm a subscription change.
  useEffect(() => {
    if (searchParams.get('checkout') === 'success') {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('checkout');
        return next;
      });
    }
  }, [searchParams, setSearchParams]);

  // Re-validate auth when app returns to foreground (e.g. mobile tab switch)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && authService.isAuthenticated()) {
        authService.getProfile().catch(() => {
          // 401 will be handled by apiClient's unauthorized callback
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  return (
    <Routes>
      <Route element={checkingSession ? <p role="status">Checking session…</p> : <MainLayout />}>
        <Route path="/" element={<Index />} />
        <Route path="/workroom" element={<Workroom />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/goals/:goalId" element={<GoalDetailPageWrapper />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<Callback />} />
    </Routes>
  );
};

// Wrapper component for goal detail page that loads goal from URL parameter
const GoalDetailPageWrapper = () => {
  const { goalId } = useParams<{ goalId: string }>();
  const navigate = useNavigate();
  const goals = useGoalsStore((state) => state.goals);
  const userId = useAuthStore((state) => state.user?.id);
  const isDemoMode = useAuthStore((state) => state.isDemoMode);
  const selectGoal = useViewStore((state) => state.selectGoal);
  const closeGoal = useViewStore((state) => state.closeGoal);
  const displayedGoalId = useVisibleGoalId(goalId);
  const cachedGoal = displayedGoalId ? findGoalById(goals, displayedGoalId) : null;
  const detail = useQuery({
    queryKey: ["goal-link", userId, goalId],
    queryFn: ({ signal }) => goalsService.getOne(goalId!, signal),
    enabled: !!goalId && !!userId && !isDemoMode && !cachedGoal,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const goal = cachedGoal ?? (displayedGoalId && detail.data
    ? findGoalById([detail.data], displayedGoalId)
    : null);

  // Only URL changes reset drilldown; the stack can navigate within this URL.
  useEffect(() => {
    if (goalId) selectGoal(goalId);
    return closeGoal;
  }, [goalId, selectGoal, closeGoal]);

  const handleClose = () => {
    closeGoal();
    navigate('/');
  };

  if (goal) return <GoalDetailView goal={goal} onClose={handleClose} />;

  const loading = !isDemoMode && detail.isFetching;
  const unavailable = isDemoMode || !detail.error || (
    detail.error instanceof ApiClientError && [403, 404].includes(detail.error.status)
  );
  return (
    <ObjectFrame>
      <main className="mx-auto w-full max-w-lg space-y-4 p-6 sm:pt-12">
        {loading ? <p role="status">Loading goal…</p> : (
          <>
            <h1 className="text-xl font-semibold">{unavailable ? "Goal unavailable" : "Couldn’t load goal"}</h1>
            <p className="text-muted-foreground">{unavailable
              ? "This goal may not exist or may not be available to your account."
              : "Something went wrong loading this goal. Please try again."}</p>
            <div className="flex flex-wrap gap-3">
              {!unavailable && <button type="button" className="rounded-md border px-4 py-2" onClick={() => void detail.refetch()}>Try again</button>}
              <button type="button" className="rounded-md border px-4 py-2" onClick={handleClose}>Back to dashboard</button>
            </div>
          </>
        )}
      </main>
    </ObjectFrame>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AppContent />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
