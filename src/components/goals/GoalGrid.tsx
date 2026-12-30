import { goalDisplayTitle } from '@/lib/goalBrief';
import React, { useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useGoalsStore } from '@/store/useGoalsStore';
import { useViewStore } from '@/store/useViewStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useFinanceStore } from '@/store/useFinanceStore';
import { ItemGoalCard } from './ItemGoalCard';
import { StackedItemGoalCard } from './StackedItemGoalCard';
import { FinanceGoalCard } from './FinanceGoalCard';
import { ActionGoalCard } from './ActionGoalCard';
import { GroupGoalCard } from './GroupGoalCard';
import { GoalListCard } from './GoalListCard';
import type { Goal, ItemGoal, FinanceGoal, ActionGoal, GroupGoal } from '@/types/goals';
import { cn } from '@/lib/utils';

interface GoalGridProps {
  className?: string;
  sortBy?: string;
  showArchived?: boolean;
}

// Module-level flag to track if initial animation has played
let hasAnimatedOnce = false;

// Spring animation config for consistent bouncy feel
const springConfig = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 25,
};

export const GoalGrid: React.FC<GoalGridProps> = ({
  className,
  sortBy = 'createdAt',
  showArchived = false,
}) => {
  const navigate = useNavigate();
  // Always animate on mount - use ref to track if THIS instance has animated
  const hasAnimatedRef = React.useRef(false);
  const [shouldAnimate] = React.useState(() => !hasAnimatedRef.current);

  const {
    goals,
    deleteGoal,
    archiveGoal,
    searchAndUpdateGoal,
    fetchGoals,
  } = useGoalsStore();
  const { activeCategory, viewMode } = useViewStore();
  const isDemo = useAuthStore(state => state.isDemoMode);
  const { syncFinanceGoal } = useFinanceStore();
  // Finance goals do not expose a linked account ID for signed-in sync.
  const onDemoFinanceSync = isDemo ? (id: string) => syncFinanceGoal(id, goals) : undefined;

  // Mark as animated after initial animation completes
  useEffect(() => {
    if (shouldAnimate) {
      hasAnimatedRef.current = true;
      hasAnimatedOnce = true;
    }
  }, [shouldAnimate]);

  // Derived boolean — effect only re-runs when this flips, not on every goals update
  const hasActiveScrapes = goals.some(g =>
    'statusBadge' in g && (g.statusBadge === 'pending_search' || g.statusBadge === 'pending-search')
  );

  // Ref persists the start time across re-renders so the 2-min clock doesn't reset each poll
  const scrapeStartedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!hasActiveScrapes) {
      scrapeStartedAt.current = null;
      return;
    }

    const POLL_INTERVAL = 5000;
    const MAX_POLL_MS = 2 * 60 * 1000;

    if (scrapeStartedAt.current === null) {
      scrapeStartedAt.current = Date.now();
    }

    // Already timed out — don't start another interval
    if (Date.now() - scrapeStartedAt.current > MAX_POLL_MS) return;

    const interval = setInterval(async () => {
      if (scrapeStartedAt.current === null || Date.now() - scrapeStartedAt.current > MAX_POLL_MS) {
        clearInterval(interval);
        return;
      }
      await fetchGoals();
    }, POLL_INTERVAL);

    return () => clearInterval(interval);
  }, [hasActiveScrapes, fetchGoals]);

  const handleViewDetail = (goalId: string) => {
    navigate(`/goals/${goalId}`);
  };

  const categoryGoals = useMemo(() => goals.filter(goal => {
    if (goal.parentGoalId) return false;
    return activeCategory === 'all'
      || (activeCategory === 'items' && goal.type === 'item')
      || (activeCategory === 'finances' && goal.type === 'finance')
      || (activeCategory === 'actions' && goal.type === 'action');
  }), [goals, activeCategory]);

  const filteredGoals = useMemo(() => {
    const filtered = categoryGoals.filter(goal =>
      goal.status === 'active'
      || (viewMode === 'kanban' && (goal.status === 'completed' || goal.status === 'backlog'))
      || (showArchived && goal.status === 'archived')
    );

    // Sort
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'targetDate': {
          const aDate = a.targetDate ? new Date(a.targetDate).getTime() : Infinity;
          const bDate = b.targetDate ? new Date(b.targetDate).getTime() : Infinity;
          return aDate - bDate;
        }
        case 'price': {
          const aPrice = a.type === 'item' ? (a as ItemGoal).bestPrice || 0 : 0;
          const bPrice = b.type === 'item' ? (b as ItemGoal).bestPrice || 0 : 0;
          return bPrice - aPrice;
        }
        case 'amount': {
          const aAmt = a.type === 'finance' ? (a as FinanceGoal).targetBalance || 0 : 0;
          const bAmt = b.type === 'finance' ? (b as FinanceGoal).targetBalance || 0 : 0;
          return bAmt - aAmt;
        }
        case 'taskCount': {
          const aTasks = a.type === 'action' ? ((a as ActionGoal).tasks?.length || 0) : 0;
          const bTasks = b.type === 'action' ? ((b as ActionGoal).tasks?.length || 0) : 0;
          return bTasks - aTasks;
        }
        case 'createdAt':
        default: {
          const aTime = new Date(a.createdAt).getTime();
          const bTime = new Date(b.createdAt).getTime();
          return bTime - aTime;
        }
      }
    });
  }, [categoryGoals, showArchived, sortBy, viewMode]);

  // Group item goals by stackId
  const { stackedGoals, individualGoals } = useMemo(() => {
    const itemGoals = filteredGoals.filter(g => g.type === 'item') as ItemGoal[];
    const otherGoals = filteredGoals.filter(g => g.type !== 'item');
    
    const stacks = new Map<string, ItemGoal[]>();
    const individuals: ItemGoal[] = [];
    
    itemGoals.forEach(goal => {
      if (goal.stackId) {
        const existing = stacks.get(goal.stackId) || [];
        stacks.set(goal.stackId, [...existing, goal]);
      } else {
        individuals.push(goal);
      }
    });
    
    return {
      stackedGoals: Array.from(stacks.values()).filter(stack => stack.length > 1),
      individualGoals: [
        ...individuals,
        ...Array.from(stacks.values()).filter(stack => stack.length === 1).flat(),
        ...otherGoals,
      ] as Goal[],
    };
  }, [filteredGoals]);

  if (filteredGoals.length === 0) {
    const firstGoal = goals.length === 0;
    const hasBacklog = categoryGoals.some(goal => goal.status === 'backlog');
    const hasCompleted = categoryGoals.some(goal => goal.status === 'completed');
    const hasArchived = categoryGoals.some(goal => goal.status === 'archived');
    const hints = [
      hasBacklog && 'Open Kanban to see your backlog.',
      hasCompleted && 'Switch to Kanban to see completed goals.',
      hasArchived && 'Select “Show archived” to see archived goals.',
    ].filter(Boolean).join(' ');
    return (
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springConfig}
        className="flex flex-col items-center justify-center h-[400px] text-center"
      >
        <motion.div 
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ ...springConfig, delay: 0.1 }}
          className="w-20 h-20 rounded-full bg-muted/30 flex items-center justify-center mb-4"
        >
          <span className="text-4xl">🎯</span>
        </motion.div>
        <motion.h3 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="font-heading text-xl font-semibold text-foreground mb-2"
        >
          {firstGoal ? 'No goals yet' : hints ? 'No active goals' : 'No goals in this category'}
        </motion.h3>
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-muted-foreground max-w-sm"
        >
          {firstGoal ? 'Start a conversation with the AI assistant to create your first goal!'
            : hints || 'Choose All Goals to see your other goals.'}
        </motion.p>
      </motion.div>
    );
  }

  if (viewMode === 'kanban') {
    const lanes = ['Backlog', 'Active', 'Completed', ...(showArchived ? ['Archived'] : [])];
    return <div aria-label="Goal Kanban" role="region" className={cn('grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-start gap-4', className)}>
      {lanes.map(lane => {
        const cards = filteredGoals.filter(goal => goal.status === lane.toLowerCase());
        return <section key={lane} aria-label={lane} className="min-w-0 space-y-3 rounded-xl border bg-muted/30 p-3">
          <h3 className="font-heading font-semibold">{lane} · {cards.length}</h3>
          {!cards.length && <p className="text-sm text-muted-foreground">No goals here yet.</p>}
          {cards.map(goal => (
            <div key={goal.id} className="min-w-0">
              <GoalCardWrapper goal={goal} onViewDetail={handleViewDetail}
                onDelete={deleteGoal} onArchive={archiveGoal} onSync={onDemoFinanceSync}
                onSearch={searchAndUpdateGoal} animationIndex={-1} />
              {(goal.status === 'active' || goal.status === 'backlog') && <GoalLaneAction goal={goal} />}
            </div>
          ))}
        </section>;
      })}
    </div>;
  }

  // List View - wide horizontal cards
  if (viewMode === 'list') {
    return (
      <div className={cn("flex flex-col gap-3", className)}>
        <AnimatePresence mode="popLayout">
          {filteredGoals.map((goal, index) => (
            <GoalListCard
              key={goal.id}
              goal={goal}
              onViewDetail={handleViewDetail}
              onDelete={deleteGoal}
              onArchive={archiveGoal}
              onSync={onDemoFinanceSync}
              animationIndex={shouldAnimate ? index : -1}
            />
          ))}
        </AnimatePresence>
      </div>
    );
  }

  // Card View - masonry layout with stacking support
  let animationCounter = 0;

  return (
    <div
      className={cn(
        // Masonry layout using CSS columns
        "columns-1 md:columns-2 lg:columns-2 xl:columns-3 2xl:columns-4",
        // Gap between columns (horizontal only)
        "gap-4 md:gap-6",
        // Prevent container from collapsing
        "w-full",
        className
      )}
    >
      <AnimatePresence mode="popLayout">
        {/* Render stacked item goals */}
        {stackedGoals.map((stack) => {
          const idx = animationCounter++;
          return (
            <div key={`stack-${stack[0].stackId}`} className="mb-4 md:mb-6 break-inside-avoid">
              <StackedItemGoalCard
                goals={stack}
                onViewDetail={handleViewDetail}
                onDelete={deleteGoal}
                onArchive={archiveGoal}
                animationIndex={shouldAnimate ? idx : -1}
              />
            </div>
          );
        })}

        {/* Render individual goals */}
        {individualGoals.map((goal) => {
          const idx = animationCounter++;
          return (
            <div key={goal.id} className="mb-4 md:mb-6 break-inside-avoid">
              <GoalCardWrapper
                goal={goal}
                onViewDetail={handleViewDetail}
                onDelete={deleteGoal}
                onArchive={archiveGoal}
                onSync={onDemoFinanceSync}
                onSearch={searchAndUpdateGoal}
                animationIndex={shouldAnimate ? idx : -1}
              />
            </div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

interface GoalCardWrapperProps {
  goal: Goal;
  onViewDetail: (id: string) => void;
  onDelete: (id: string) => void;
  onArchive: (id: string) => void;
  onSync?: (id: string) => void;
  onSearch?: (id: string) => Promise<void>;
  animationIndex: number; // -1 = skip animation, >= 0 = animate with stagger
}

const GoalCardWrapper = React.forwardRef<
  HTMLDivElement,
  GoalCardWrapperProps
>(({
  goal,
  onViewDetail,
  onDelete,
  onArchive,
  onSync,
  onSearch,
  animationIndex,
}, ref) => {
  const allGoals = useGoalsStore(state => state.goals);
  switch (goal.type) {
    case 'item':
      return (
        <ItemGoalCard
          goal={goal as ItemGoal}
          onViewDetail={onViewDetail}
          onDelete={onDelete}
          onArchive={onArchive}
          onSearch={onSearch}
          animationIndex={animationIndex}
        />
      );
    case 'finance':
      return (
        <FinanceGoalCard
          goal={goal as FinanceGoal}
          allFinanceGoals={allGoals.filter(g => g.type === 'finance' && g.status === 'active' && !g.parentGoalId) as FinanceGoal[]}
          onViewDetail={onViewDetail}
          onSync={onSync}
          onDelete={onDelete}
          onArchive={onArchive}
          animationIndex={animationIndex}
        />
      );
    case 'action':
      return (
        <ActionGoalCard
          goal={goal as ActionGoal}
          onViewDetail={onViewDetail}
          onDelete={onDelete}
          onArchive={onArchive}
          animationIndex={animationIndex}
        />
      );
    case 'group':
      return (
        <GroupGoalCard
          goal={goal as GroupGoal}
          onViewDetail={onViewDetail}
          onDelete={onDelete}
          onArchive={onArchive}
          animationIndex={animationIndex}
        />
      );
    default:
      return null;
  }
});

GoalCardWrapper.displayName = 'GoalCardWrapper';

function GoalLaneAction({ goal }: { goal: Goal }) {
  const move = useGoalsStore(state => state.movePersonalGoal);
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const toActive = goal.status === 'backlog';
  const label = toActive ? 'Make active' : 'Move to Backlog';

  async function handleMove() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      await move(goal.id, toActive ? 'active' : 'backlog');
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="px-1">
      <button type="button" disabled={saving} onClick={handleMove} aria-label={`${label}: ${goalDisplayTitle(goal)}`}
        className="min-h-11 rounded-md px-2 text-sm font-medium text-primary hover:underline disabled:opacity-60">
        {saving ? 'Saving…' : label}
      </button>
      {failed && <p role="alert" className="pb-2 text-sm">Could not confirm the move. Refresh to check this goal.</p>}
    </div>
  );
}
