import { ConnectedDecisions } from "@/features/decisions/ConnectedDecisions";
import { useSearchParams } from 'react-router-dom';
import { useEffect, useLayoutEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SIDEBAR_WIDTH, SIDEBAR_HANDLE_WIDTH } from '@/components/layout/Sidebar';
import { GoalGrid } from '@/components/goals/GoalGrid';
import { GoalDetailView } from '@/components/goals/GoalDetailView';
import { FinancialSummary } from '@/components/goals/FinancialSummary';
import { OverviewProjectionCard } from '@/components/goals/OverviewProjectionCard';
import { GoalSortBar } from '@/components/goals/GoalSortBar';
import { TodayDashboard } from '@/components/today/TodayDashboard';
import { WishlistView } from '@/components/wishlist/WishlistView';
import { TodoView } from '@/components/todos/TodoView';
import { useViewStore } from '@/store/useViewStore';
import { useGoalsStore } from '@/store/useGoalsStore';
import { useAuthStore } from '@/store/useAuthStore';
import { cn } from '@/lib/utils';
import type { Goal } from '@/types/goals';

// Recursively find a goal by ID in the goals array (including nested subgoals)
const findGoalById = (goals: Goal[], id: string): Goal | null => {
  for (const goal of goals) {
    if (goal.id === id) return goal;
    if (goal.subgoals && goal.subgoals.length > 0) {
      const found = findGoalById(goal.subgoals, id);
      if (found) return found;
    }
  }
  return null;
};

const Index = () => {
  const [isDesktop, setIsDesktop] = useState(() => window.innerWidth >= 1024);
  const [sortBy, setSortBy] = useState('createdAt');
  const [showArchived, setShowArchived] = useState(false);
  const [params] = useSearchParams();
  const viewMode = useViewStore(state => state.viewMode);
  const setActiveCategory = useViewStore(state => state.setActiveCategory);
  useEffect(() => {
    if (params.has("decision") || params.has("today")) setActiveCategory("today");
  }, [params, setActiveCategory]);

  const { sidebarOpen, currentGoalId, closeGoal, activeCategory, isChatMinimized } = useViewStore();
  const { goals, isLoading, error, fetchGoals } = useGoalsStore();
  const demo = useAuthStore(state => state.isDemoMode);

  // Track desktop breakpoint for responsive sidebar margin
  useEffect(() => {
    const checkDesktop = () => setIsDesktop(window.innerWidth >= 1024);
    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

  // Clear selection left by the previous route on entry, not on the first
  // selection made from this page.
  useLayoutEffect(() => {
    if (useViewStore.getState().currentGoalId) closeGoal();
  }, [closeGoal]);

  // Find current goal - search recursively through subgoals
  const currentGoal = useMemo(() => {
    if (!currentGoalId) return null;
    return findGoalById(goals, currentGoalId);
  }, [currentGoalId, goals]);

  const getCategoryTitle = () => {
    switch (activeCategory) {
      case 'today': return 'Today';
      case 'todos': return 'Todos';
      case 'wishlist': return 'Wishlist';
      case 'items': return 'Item Goals';
      case 'finances': return 'Financial Goals';
      case 'actions': return 'Action Goals';
      default: return 'All Goals';
    }
  };

  const isFocusView = activeCategory === 'today' || activeCategory === 'todos' || activeCategory === 'wishlist';

  return (
    <>
      {/* Main Content Area - animates with sidebar push/pull */}
      <motion.div
        initial={false}
        layout="position"
        style={{
          marginLeft: isDesktop
            ? currentGoalId
              ? SIDEBAR_HANDLE_WIDTH
              : sidebarOpen
                ? SIDEBAR_WIDTH
                : 0
            : 0
        }}
        transition={{
          type: 'spring',
          stiffness: 80,
          damping: 18,
          mass: 0.6
        }}
        className="h-screen flex flex-col pt-16"
      >
        {/* Goals Content */}
        <main
          className={cn(
            "flex-1 min-w-0 p-4 lg:p-6 overflow-y-auto scrollbar-neon",
            !isChatMinimized && "2xl:pr-[416px]"
          )}
        >
          {/* Page Title */}
          <div className="mb-6">
            <h1 className="font-heading text-2xl lg:text-3xl font-bold text-foreground mb-1">
              {getCategoryTitle()}
            </h1>
            <p className="text-muted-foreground">
              {activeCategory === 'today'
                ? 'Move what matters without losing the horizon.'
                : activeCategory === 'todos'
                  ? 'Quick actions. Zero ceremony.'
                : activeCategory === 'wishlist'
                  ? 'Keep the want. Delay the commitment.'
                  : 'Build your reality 🌴'}
            </p>
          </div>

          {(!isFocusView || activeCategory === 'today') && (
            <>
              {isLoading && !goals.length && <p role="status">Loading goals…</p>}
              {error && (
                <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-card p-4">
                  <span>
                    {goals.length ? 'Could not refresh goals. Showing the last loaded goals.' : 'Could not load goals.'}
                    {error === 'rate-limited' && ' Too many requests. Wait a moment before retrying.'}
                  </span>
                  <button type="button" className="rounded-lg border px-4 py-2 text-primary" onClick={() => void fetchGoals()}>
                    Retry
                  </button>
                </div>
              )}
            </>
          )}
          {activeCategory === 'today' && <TodayDashboard decisions={<ConnectedDecisions key="decisions" />} />}
          {activeCategory === 'todos' && <TodoView />}
          {activeCategory === 'wishlist' && <WishlistView />}

          {/* Projection Card on overview (motivation-first, lightweight) */}
          {!demo && activeCategory === 'all' && viewMode !== 'kanban' && (
            <OverviewProjectionCard className="mb-6" />
          )}

          {/* Full Financial Summary on finance category (detailed, analytical) */}
          {activeCategory === 'finances' && (demo ? (
            <p className="mb-6 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
              Demo shows sample financial goals. Sign in to your own account to link accounts and see projections.
            </p>
          ) : <FinancialSummary className="mb-6" />)}

          {/* Sort Bar */}
          {!isFocusView && (
            <GoalSortBar
              sortBy={sortBy}
              onSortChange={setSortBy}
              showArchived={showArchived}
              onShowArchivedChange={setShowArchived}
              className="mb-4"
            />
          )}

          {/* Goal Cards Grid */}
          {!isFocusView && (
            <>
              {(goals.length > 0 || (!isLoading && !error)) && <GoalGrid sortBy={sortBy} showArchived={showArchived} />}
            </>
          )}
        </main>
      </motion.div>

      {/* Goal Detail Modal */}
      <AnimatePresence>
        {currentGoal && (
          <GoalDetailView goal={currentGoal} onClose={closeGoal} />
        )}
      </AnimatePresence>
    </>
  );
};

export default Index;
