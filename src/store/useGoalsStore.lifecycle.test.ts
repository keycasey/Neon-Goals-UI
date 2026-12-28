import { afterEach, expect, it, vi } from 'vitest';
import { getDemoGoals } from '@/data/demoGoals';
import { resolveGoalForRoute } from '@/lib/goalRouteSelection';
import { goalsService } from '@/services/goalsService';
import { useAppStore } from './useAppStore';
import { useAuthStore } from './useAuthStore';
import { useGoalsStore } from './useGoalsStore';

const find = (id: string) => resolveGoalForRoute(useGoalsStore.getState().goals, id, null);

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.setState({ isDemoMode: false });
  useGoalsStore.getState().resetStore();
});

it('archives and deletes only the requested sample, including legacy and nested paths', async () => {
  useAuthStore.setState({ isDemoMode: true });
  useGoalsStore.setState({ goals: getDemoGoals() });
  const archive = vi.spyOn(goalsService, 'archive').mockResolvedValue(find('action-1')!);
  const remove = vi.spyOn(goalsService, 'delete').mockResolvedValue(undefined);
  const sibling = find('item-camera-2');
  expect(sibling).toBeTruthy();

  await useAppStore.getState().executeChatCommand({ type: 'ARCHIVE_GOAL', goalId: 'action-1', data: {} });
  expect(find('action-1')?.status).toBe('archived');
  await useGoalsStore.getState().archiveGoal('item-camera-1');
  expect(find('item-camera-1')?.status).toBe('archived');
  await useAppStore.getState().deleteGoal('item-camera-1');
  expect(find('item-camera-1')).toBeNull();
  expect(find('item-camera-2')).toBe(sibling);
  expect(find('action-4')?.status).toBe('active');
  expect(archive).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it('keeps signed-in mutations behind service success', async () => {
  useGoalsStore.setState({ goals: getDemoGoals() });
  const archive = vi.spyOn(goalsService, 'archive').mockRejectedValueOnce(new Error('fixture failure'))
    .mockResolvedValueOnce(find('action-1')!);
  const remove = vi.spyOn(goalsService, 'delete').mockRejectedValueOnce(new Error('fixture failure'))
    .mockResolvedValueOnce(undefined);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const store = useGoalsStore.getState();

  await store.archiveGoal('action-1');
  await store.deleteGoal('action-4');
  expect(find('action-1')?.status).toBe('active');
  expect(find('action-4')?.status).toBe('active');

  await store.archiveGoal('action-1');
  await store.deleteGoal('action-4');
  expect(archive.mock.calls).toEqual([['action-1'], ['action-1']]);
  expect(remove.mock.calls).toEqual([['action-4'], ['action-4']]);
  expect(find('action-1')?.status).toBe('archived');
  expect(find('action-4')).toBeNull();
});
