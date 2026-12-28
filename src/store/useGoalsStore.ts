import { create } from 'zustand';
import type { Goal, ActionGoal, GoalType, ItemGoal } from '@/types/goals';
import { ApiClientError } from '@/services/apiClient';
import { goalsService } from '@/services/goalsService';
import { useAuthStore } from './useAuthStore';
import { getDemoGoals } from '@/data/demoGoals';

const isPersistedDemoMode = () => {
  try {
    const storedAuth = localStorage.getItem('goals-auth-storage');
    if (!storedAuth) return false;

    const parsedAuth = JSON.parse(storedAuth);
    return parsedAuth?.state?.isDemoMode === true;
  } catch (e) {
    console.error('Failed to parse stored auth state:', e);
    return false;
  }
};

// Read initial state from useAppStore's localStorage
// This keeps the slice in sync with the main store during the migration
const getInitialState = () => {
  if (isPersistedDemoMode()) {
    return {
      goals: getDemoGoals(),
      goalsVersion: 1,
      isLoading: false,
      error: null,
    };
  }

  try {
    const stored = localStorage.getItem('goals-af-storage');
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        goals: parsed?.state?.goals ?? [],
        goalsVersion: parsed?.state?.goalsVersion ?? 0,
        isLoading: parsed?.state?.isLoading ?? false,
        error: parsed?.state?.error ?? null,
      };
    }
  } catch (e) {
    console.error('Failed to parse stored goals state:', e);
  }
  return {
    goals: [],
    goalsVersion: 0,
    isLoading: false,
    error: null,
  };
};

function updateDemoGoal(goals: Goal[], id: string, updates: Partial<Goal>): Goal[] {
  return goals.map(goal => {
    if (goal.id === id) return { ...goal, ...updates, updatedAt: new Date() };
    return goal.subgoals?.length ? { ...goal, subgoals: updateDemoGoal(goal.subgoals, id, updates) } : goal;
  });
}

function deleteDemoGoal(goals: Goal[], id: string): Goal[] {
  return goals.filter(goal => goal.id !== id).map(goal =>
    goal.subgoals?.length ? { ...goal, subgoals: deleteDemoGoal(goal.subgoals, id) } : goal
  );
}

interface GoalsState {
  goals: Goal[];
  goalsVersion: number;
  isLoading: boolean;
  error: string | null;
  resetStore: () => void;

  // Goal CRUD actions
  fetchGoals: () => Promise<void>;
  addGoal: (goal: Goal) => void;
  updateGoal: (id: string, updates: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => void;
  archiveGoal: (id: string) => void;
  movePersonalGoal: (id: string, status: 'active' | 'backlog') => Promise<void>;

  // Subgoal actions
  createSubgoal: (data: { type: GoalType; [key: string]: unknown }, parentGoalId: string) => Promise<void>;

  // Task actions (for ActionGoals)
  toggleTask: (goalId: string, taskId: string) => Promise<void>;
  addTask: (goalId: string, title: string) => void;
  scheduleTask: (goalId: string, title: string, scheduledFor: string) => Promise<void>;

  // Item search/update
  searchAndUpdateGoal: (goalId: string, query?: string) => Promise<void>;

  // Progress update
  updateGoalProgress: (goalId: string, data: Record<string, unknown>) => Promise<void>;
}

export const useGoalsStore = create<GoalsState>()((set, get) => ({
  // Initial state from localStorage (synced with useAppStore)
  ...getInitialState(),
  resetStore: () => set({
    goals: [],
    goalsVersion: 0,
    isLoading: false,
    error: null,
  }),

  // Goal CRUD actions
  fetchGoals: async () => {
    if (useAuthStore.getState().isDemoMode) {
      set({
        goals: getDemoGoals(),
        isLoading: false,
        error: null,
        goalsVersion: get().goalsVersion + 1,
      });
      return;
    }

    try {
      set({ isLoading: true, error: null });
      const goals = await goalsService.getAll();
      set({ goals, isLoading: false, goalsVersion: get().goalsVersion + 1 });
    } catch (error: unknown) {
      console.error('Failed to fetch goals:', error);
      const limited = error instanceof ApiClientError && error.status === 429;
      set({ error: limited ? 'rate-limited' : 'Failed to fetch goals', isLoading: false });
    }
  },

  addGoal: (goal) => set((state) => ({
    goals: [...state.goals, goal]
  })),

  updateGoal: async (id, updates) => {
    if (useAuthStore.getState().isDemoMode) {
      set(state => ({ goals: updateDemoGoal(state.goals, id, updates) }));
      return;
    }
    // Update local state immediately for optimistic UI
    set((state) => ({
      goals: state.goals.map((goal) =>
        goal.id === id ? { ...goal, ...updates, updatedAt: new Date() } : goal
      ),
    }));

    // Persist to backend
    try {
      const goal = get().goals.find(g => g.id === id);
      if (!goal) return;

      // Use the appropriate update method based on goal type
      if (goal.type === 'item') {
        await goalsService.updateItemGoal(id, updates);
      } else if (goal.type === 'finance') {
        await goalsService.updateFinanceGoal(id, updates);
      } else if (goal.type === 'action') {
        await goalsService.updateActionGoal(id, updates);
      } else {
        await goalsService.update(id, updates);
      }
    } catch (error) {
      console.error('Failed to update goal:', error);
      // Optionally: revert optimistic update on error
      // For now, we keep the optimistic update
    }
  },

  deleteGoal: async (id) => {
    if (useAuthStore.getState().isDemoMode) {
      set(state => ({ goals: deleteDemoGoal(state.goals, id) }));
      return;
    }
    // Call the backend API to delete the goal
    try {
      await goalsService.delete(id);
    } catch (error) {
      console.error('Failed to delete goal:', error);
      // Only remove from local state if backend delete succeeded
      return;
    }
    // Remove from local state after successful backend delete
    set((state) => ({
      goals: state.goals.filter((goal) => goal.id !== id),
    }));
  },

  movePersonalGoal: async (id, status) => {
    const goal = get().goals.find(item => item.id === id);
    if (!goal || goal.parentGoalId || (goal.status !== 'active' && goal.status !== 'backlog')) {
      throw new Error('This goal cannot be moved.');
    }
    if (goal.status === status) return;
    const { user, isDemoMode } = useAuthStore.getState();
    if (!isDemoMode && !user) throw new Error('Sign in to change goals.');
    const saved = isDemoMode
      ? { id, status, updatedAt: new Date() }
      : await goalsService.update(id, { status });
    const current = useAuthStore.getState();
    if (saved.id !== id || saved.status !== status || user?.id !== current.user?.id || isDemoMode !== current.isDemoMode) {
      throw new Error('The change was not confirmed.');
    }
    // Keep tasks and nested goals intact; this operation only changes status.
    set(state => ({
      goals: state.goals.map(item => item.id === id && item.status === goal.status
        ? { ...item, status, updatedAt: new Date(saved.updatedAt) } : item),
    }));
  },

  archiveGoal: async (id) => {
    if (useAuthStore.getState().isDemoMode) {
      set(state => ({ goals: updateDemoGoal(state.goals, id, { status: 'archived' }) }));
      return;
    }
    // Call the backend API to archive the goal
    try {
      await goalsService.archive(id);
      // Update local state with archived status
      set((state) => ({
        goals: state.goals.map((goal) =>
          goal.id === id ? { ...goal, status: 'archived', updatedAt: new Date() } : goal
        ),
      }));
    } catch (error) {
      console.error('Failed to archive goal:', error);
    }
  },

  // Subgoal actions
  createSubgoal: async (data, parentGoalId) => {
    try {
      let newSubgoal;

      const goalData = {
        ...data,
        parentGoalId,
        status: 'active',
      };

      if (data.type === 'item') {
        newSubgoal = await goalsService.createItemGoal(goalData);
      } else if (data.type === 'finance') {
        newSubgoal = await goalsService.createFinanceGoal(goalData);
      } else {
        newSubgoal = await goalsService.createActionGoal(goalData);
      }

      // Add to local state
      set((state) => ({
        goals: [...state.goals, newSubgoal],
      }));

      console.log('Created subgoal:', newSubgoal.title);
    } catch (error) {
      console.error('Failed to create subgoal:', error);
      throw error;
    }
  },

  // Task actions (for ActionGoals)
  toggleTask: async (goalId, taskId) => {
    const previous = get().goals;
    set((state) => ({
      goals: state.goals.map((goal) => {
      if (goal.id === goalId && goal.type === 'action') {
        const actionGoal = goal as ActionGoal;
        const updatedTasks = actionGoal.tasks.map((task) =>
          task.id === taskId ? { ...task, completed: !task.completed } : task
        );
        const completedCount = updatedTasks.filter((t) => t.completed).length;
        const completionPercentage = Math.round((completedCount / updatedTasks.length) * 100);

        return {
          ...actionGoal,
          tasks: updatedTasks,
          completionPercentage,
          updatedAt: new Date(),
        };
      }
      return goal;
      }),
    }));
    if (useAuthStore.getState().isDemoMode) return;
    try {
      await goalsService.toggleTask(goalId, taskId);
    } catch (error) {
      set({ goals: previous });
      throw error;
    }
  },

  addTask: (goalId, title) => set((state) => ({
    goals: state.goals.map((goal) => {
      if (goal.id === goalId && goal.type === 'action') {
        const actionGoal = goal as ActionGoal;
        const newTask = {
          id: Date.now().toString(),
          title,
          completed: false,
          createdAt: new Date(),
        };
        const updatedTasks = [...actionGoal.tasks, newTask];
        const completedCount = updatedTasks.filter((t) => t.completed).length;
        const completionPercentage = Math.round((completedCount / updatedTasks.length) * 100);

        return {
          ...actionGoal,
          tasks: updatedTasks,
          completionPercentage,
          updatedAt: new Date(),
        };
      }
      return goal;
    }),
  })),

  scheduleTask: async (goalId, title, scheduledFor) => {
    if (useAuthStore.getState().isDemoMode) {
      get().addTask(goalId, title);
      set((state) => ({
        goals: state.goals.map((goal) =>
          goal.id === goalId && goal.type === 'action'
            ? {
                ...goal,
                tasks: goal.tasks.map((task, index) =>
                  index === goal.tasks.length - 1 ? { ...task, scheduledFor } : task,
                ),
              }
            : goal,
        ),
      }));
      return;
    }
    await goalsService.createTask(goalId, { title, scheduledFor });
    await get().fetchGoals();
  },

  searchAndUpdateGoal: async (goalId, _query) => {
    if (useAuthStore.getState().isDemoMode) return;
    try {
      set((state) => ({
        goals: state.goals.map((goal) =>
          goal.id === goalId && goal.type === 'item'
            ? { ...goal, statusBadge: 'pending_search' }
            : goal
        ),
        goalsVersion: get().goalsVersion + 1,
      }));
      await goalsService.refreshCandidates(goalId);
    } catch (error) {
      console.error('Failed to refresh candidates:', error);
      set((state) => ({
        goals: state.goals.map((goal) =>
          goal.id === goalId && (goal as ItemGoal).statusBadge === 'pending_search'
            ? { ...goal, statusBadge: 'in_stock' }
            : goal
        ),
        goalsVersion: get().goalsVersion + 1,
      }));
    }
  },

  updateGoalProgress: async (_goalId, _data) => {
    try {
      await get().fetchGoals();
    } catch (error) {
      console.error('Failed to update progress:', error);
      throw error;
    }
  },
}));
