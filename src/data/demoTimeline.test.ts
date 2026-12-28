import { expect, it } from 'vitest';
import type { FinanceGoal, Goal } from '@/types/goals';
import { getDemoGoals } from './demoGoals';

function flatten(goals: Goal[]): Goal[] {
  return goals.flatMap(goal => [goal, ...flatten(goal.subgoals ?? [])]);
}

it.each([new Date(2026, 11, 27, 1), new Date(2027, 0, 2, 2), new Date(2028, 1, 29, 23)])(
  'keeps the sample timeline consistent at %s', now => {
    const goals = flatten(getDemoGoals(now));
    for (const goal of goals) {
      expect(+goal.createdAt, goal.title).toBeLessThanOrEqual(+goal.updatedAt);
      expect(+goal.updatedAt, goal.title).toBeLessThanOrEqual(+now);
      expect(+now - +goal.updatedAt, goal.title).toBeLessThan(30 * 86400000);
      for (const child of goal.subgoals ?? []) {
        expect(+goal.createdAt, goal.title).toBeLessThanOrEqual(+child.createdAt);
        expect(+goal.updatedAt, goal.title).toBeGreaterThanOrEqual(+child.updatedAt);
      }
    }
    const funds = goals.filter((g): g is FinanceGoal => g.type === 'finance');
    expect(new Set(funds.map(g => g.title)).size).toBe(funds.length);
    for (const fund of funds) {
      expect(+fund.lastSync).toBeLessThanOrEqual(+fund.updatedAt);
      expect(+fund.lastSync).toBeGreaterThan(+fund.createdAt);
      expect(fund.progressHistory[fund.progressHistory.length - 1]).toBe(fund.currentBalance);
    }
    expect(funds.some(g => g.progressHistory.some((v, i, a) => i > 0 && v < a[i - 1]))).toBe(true);
    expect(goals.find(g => g.id === 'group-3')?.title).toContain(String(now.getFullYear()));
  },
);
