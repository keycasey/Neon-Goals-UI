import { expect, it } from 'vitest';
import type { ActionGoal } from '@/types/goals';
import { getTodayActions } from './todayActions';

it('counts only open work due through the local day on active goals, oldest first', () => {
  const now = new Date(2026, 11, 27, 9);
  const goal: ActionGoal = {
    id: 'active', title: 'Launch', description: '', type: 'action', status: 'active',
    createdAt: now, updatedAt: now, completionPercentage: 0,
    tasks: [27, 26, 28, 25, null].map((day, i) => ({
      id: String(i), title: 'Task', completed: day === 25, createdAt: now,
      scheduledFor: day ? new Date(2026, 11, day, 23).toISOString() : undefined,
    })),
  };
  const tasks = getTodayActions([
    goal, { ...goal, id: 'old', status: 'archived' }, { ...goal, id: 'done', status: 'completed' },
  ], now);
  expect(tasks.map(({ task }) => task.id)).toEqual(['1', '0']);
});
