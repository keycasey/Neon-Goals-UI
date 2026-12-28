import { afterEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { getDemoGoals } from '@/data/demoGoals';
import { useAuthStore } from './useAuthStore';
import { useFinanceStore } from './useFinanceStore';

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  useAuthStore.setState({ isDemoMode: false });
});

it('explains sample balances instead of simulating a bank sync in Demo', () => {
  const goals = getDemoGoals();
  const before = structuredClone(goals);
  useAuthStore.setState({ isDemoMode: true });
  const random = vi.spyOn(Math, 'random');
  useFinanceStore.getState().syncFinanceGoal('finance-1', goals);
  expect(toast.info).toHaveBeenCalledWith('Demo balances are samples. No bank account is connected.');
  expect(random).not.toHaveBeenCalled();
  expect(goals).toEqual(before);
});

it('does not show the Demo notice for a signed-in user', () => {
  useAuthStore.setState({ isDemoMode: false });
  useFinanceStore.getState().syncFinanceGoal('finance-1', getDemoGoals());
  expect(toast.info).not.toHaveBeenCalled();
});
