import { ObjectFrame } from "@/components/layout/ObjectFrame";
import React, { useEffect, useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useViewStore } from '@/store/useViewStore';
import { useGoalsStore } from '@/store/useGoalsStore';
import { SIDEBAR_HANDLE_WIDTH } from '@/components/layout/Sidebar';
import { goalsService } from '@/services/goalsService';
import { GoalBreadcrumb } from './GoalBreadcrumb';
import { GroupGoalDetail, ActionGoalDetail, FinanceGoalDetail, ItemGoalDetail, containerVariants, springConfig } from './detail';
import type { Goal, ItemGoal, FinanceGoal, ActionGoal, GroupGoal } from '@/types/goals';

interface GoalDetailViewProps {
  goal: Goal;
  onClose: () => void;
}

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

export const GoalDetailView: React.FC<GoalDetailViewProps> = ({ goal, onClose }) => {
  const [isDesktop, setIsDesktop] = useState(false);
  const [hasDockedChat, setHasDockedChat] = useState(false);
  const {
    isChatMinimized,
    goalNavigationStack,
    navigationDirection,
    navigateToGoal,
    navigateBack,
  } = useViewStore();
  const { goals } = useGoalsStore();

  const { id, title, description, briefPending, briefSourceVersion } = goal;
  useEffect(() => {
    if (!briefPending) return;
    let active = true;
    let remaining = 4;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        if (!document.hidden) {
          const current = await goalsService.getOne(id);
          if (!active) return;
          if (!current.briefPending && current.briefSourceVersion === briefSourceVersion && current.title === title && current.description === description) {
            const replace = (rows: Goal[]): Goal[] => rows.map(row =>
              row.id === id && row.title === title && row.description === description && row.briefPending && row.briefSourceVersion === briefSourceVersion
                ? { ...row, briefPending: false, generatedBrief: current.generatedBrief }
                : row.subgoals?.length ? { ...row, subgoals: replace(row.subgoals) } : row
            );
            useGoalsStore.setState(state => ({ goals: replace(state.goals) }));
            return;
          }
        }
      } catch {
        // Keep the excerpt when the API or the generator is unavailable.
      }
      if (active && --remaining > 0) timer = setTimeout(refresh, 15_000);
    };
    timer = setTimeout(refresh, 15_000);
    return () => { active = false; clearTimeout(timer); };
  }, [id, title, description, briefPending, briefSourceVersion]);

  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  // Build navigation stack as Goal objects for breadcrumb (search recursively)
  const navigationStackGoals = useMemo(() => {
    return goalNavigationStack
      .map(id => findGoalById(goals, id))
      .filter((g): g is Goal => g !== null);
  }, [goalNavigationStack, goals]);

  // Handle breadcrumb navigation
  const handleBreadcrumbNavigate = (goalId: string | null) => {
    if (goalId === null) {
      onCloseRef.current(); // Navigate to root (close goal view)
    } else {
      navigateToGoal(goalId);
    }
  };

  // Close handler that closes scanner first if open, or navigates back if in stack
  const handleClose = () => {
    const scannerOpen = document.querySelector('[data-scanner-open="true"]');
    if (scannerOpen) {
      window.dispatchEvent(new CustomEvent('close-scanner'));
    } else if (goalNavigationStack.length > 0) {
      navigateBack();
    } else {
      onCloseRef.current();
    }
  };

  // ESC key to close goal view or scanner
  useEffect(() => {
    console.log('[GoalDetailView] ESC handler effect mounted');
    const handleEsc = (e: KeyboardEvent) => {
      console.log('[GoalDetailView] Key pressed:', e.key);
      if (e.key === 'Escape') {
        const scannerOpen = document.querySelector('[data-scanner-open="true"]');
        if (scannerOpen) {
          window.dispatchEvent(new CustomEvent('close-scanner'));
        } else if (goalNavigationStack.length > 0) {
          navigateBack();
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', handleEsc);
    console.log('[GoalDetailView] ESC handler cleanup');
    return () => {
      console.log('[GoalDetailView] Removing ESC handler');
      window.removeEventListener('keydown', handleEsc);
    };
  }, [goalNavigationStack.length, navigateBack]);

  // Track desktop breakpoint for sidebar handle margin
  useEffect(() => {
    const checkDesktop = () => {
      setIsDesktop(window.innerWidth >= 1024);
      setHasDockedChat(window.innerWidth >= 1536);
    };
    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

  // Animation variants based on navigation direction
  const slideVariants = {
    initial: (direction: 'forward' | 'back' | null) => ({
      opacity: 0,
      x: direction === 'forward' ? 100 : direction === 'back' ? -100 : 0,
    }),
    animate: {
      opacity: 1,
      x: 0,
    },
    exit: (direction: 'forward' | 'back' | null) => ({
      opacity: 0,
      x: direction === 'forward' ? -100 : direction === 'back' ? 100 : 0,
    }),
  };

  return (
    <ObjectFrame>
      {/* Breadcrumb Navigation */}
      <div
        className="relative z-30 shrink-0"
        style={{
          marginLeft: isDesktop ? SIDEBAR_HANDLE_WIDTH : 0,
          marginRight: isChatMinimized || !hasDockedChat ? 0 : 416,
        }}
      >
        <GoalBreadcrumb
          navigationStack={navigationStackGoals}
          currentGoal={goal}
          onNavigate={handleBreadcrumbNavigate}
        />
      </div>


      {/* Goal Details Content - respects sidebar handle on desktop */}
      <AnimatePresence mode="wait" custom={navigationDirection}>
        <motion.div
          key={goal.id}
          custom={navigationDirection}
          variants={slideVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={springConfig}
          style={{
            marginLeft: isDesktop ? SIDEBAR_HANDLE_WIDTH : 0,
          }}
          className="min-h-0 flex-1 overflow-y-auto p-6 lg:p-8 scrollbar-neon"
        >
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {goal.type === 'item' && <ItemGoalDetail goal={goal as ItemGoal} />}
            {goal.type === 'finance' && <FinanceGoalDetail goal={goal as FinanceGoal} />}
            {goal.type === 'action' && <ActionGoalDetail goal={goal as ActionGoal} />}
            {goal.type === 'group' && <GroupGoalDetail goal={goal as GroupGoal} />}
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {/* Keep scrolling content above the fixed 56px Back and Chat buttons, inset 24px. */}
      <div aria-hidden="true" className="h-24 shrink-0 border-t border-border/30 bg-background lg:hidden" />
    </ObjectFrame>
  );
};
