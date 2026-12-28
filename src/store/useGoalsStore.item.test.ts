import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDemoGoals } from '@/data/demoGoals';
import { resolveGoalForRoute } from '@/lib/goalRouteSelection';
import { goalsService } from '@/services/goalsService';
import type { ItemGoal } from '@/types/goals';
import { useAuthStore } from './useAuthStore';
import { useGoalsStore } from './useGoalsStore';

const goal = (id: string) => resolveGoalForRoute(useGoalsStore.getState().goals, id, null) as ItemGoal | null;

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.setState({ isDemoMode: false });
  useGoalsStore.getState().resetStore();
});

describe('item research operations', () => {
  it('keeps Demo top-level and nested changes local and does not start a search', async () => {
    useAuthStore.setState({ isDemoMode: true });
    useGoalsStore.setState({ goals: getDemoGoals() });
    const update = vi.spyOn(goalsService, 'updateItemGoal').mockResolvedValue(goal('item-1')!);
    const refresh = vi.spyOn(goalsService, 'refreshCandidates').mockResolvedValue(undefined as never);
    expect(goal('item-camera-1')?.statusBadge).toBe('in-stock');
    for (const id of ['item-1', 'item-camera-1']) {
      const previousStatus = goal(id)?.statusBadge;
      await useGoalsStore.getState().updateGoal(id, { retailerName: 'Local sample' } as Partial<ItemGoal>);
      await useGoalsStore.getState().searchAndUpdateGoal(id);
      expect(goal(id)?.retailerName).toBe('Local sample');
      expect(goal(id)?.statusBadge).toBe(previousStatus);
    }
    expect(update).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('retains signed-in item updates and refresh delegation', async () => {
    useGoalsStore.setState({ goals: getDemoGoals() });
    const update = vi.spyOn(goalsService, 'updateItemGoal').mockResolvedValue(goal('item-1')!);
    const refresh = vi.spyOn(goalsService, 'refreshCandidates').mockResolvedValue(undefined as never);
    const updates = { retailerName: 'Signed-in change' } as Partial<ItemGoal>;
    await useGoalsStore.getState().updateGoal('item-1', updates);
    await useGoalsStore.getState().searchAndUpdateGoal('item-1');
    expect(update).toHaveBeenCalledWith('item-1', updates);
    expect(refresh).toHaveBeenCalledWith('item-1');
    expect(goal('item-1')?.statusBadge).toBe('pending_search');
  });
});
