import { describe, expect, it } from 'vitest';
import type { ActionGoal, Goal } from '@/types/goals';
import { calculateActionGoalProgress } from '@/lib/progressCalculator';
import { getDemoGoals } from './demoGoals';
import { demoLaunchGoal, demoReadingGoal } from './mockGoals';

function actionsIn(goals: Goal[]): ActionGoal[] {
  return goals.flatMap(goal => [
    ...(goal.type === 'action' ? [goal as ActionGoal] : []),
    ...actionsIn(goal.subgoals ?? []),
  ]);
}

const localDate = (value: Date | string) => new Date(value).toDateString();

describe('Demo action samples', () => {
  it.each([
    [2027, 0, 2],
    [2027, 2, 14],
    [2027, 6, 1],
    [2027, 11, 31],
  ])('hydrates from local today (%i, %i, %i)', (year, month, day) => {
    const now = new Date(year, month, day, 3);
    const actions = actionsIn(getDemoGoals(now));
    const yesterday = new Date(year, month, day - 1);
    expect(actions.length).toBeGreaterThan(4);
    for (const goal of actions) {
      expect(localDate(goal.updatedAt)).toBe(localDate(yesterday));
      expect(new Date(goal.deadline!).getTime()).toBeGreaterThan(now.getTime());
      for (const task of goal.tasks) {
        expect(task.createdAt.getTime()).toBeGreaterThanOrEqual(goal.createdAt.getTime());
        expect(task.createdAt.getTime()).toBeLessThanOrEqual(goal.updatedAt.getTime());
        if (task.scheduledFor) expect(new Date(task.scheduledFor).getTime()).toBeGreaterThan(task.createdAt.getTime());
      }
      expect(calculateActionGoalProgress(goal)).toBe(goal.completionPercentage);
    }

    const scheduled = actions.flatMap(goal => goal.tasks.filter(task => task.scheduledFor));
    expect(scheduled.map(task => task.id)).toEqual(['task-1-3', 'task-2-5']);
    expect(scheduled.map(task => localDate(task.scheduledFor!))).toEqual([localDate(now), localDate(yesterday)]);

    const reading = actions.find(goal => goal.id === demoReadingGoal.id)!;
    expect(reading.title).toBe('Read 10 Books in 12 Weeks');
    expect(reading.tasks).toHaveLength(10);
    expect(reading.tasks.filter(task => task.completed)).toHaveLength(8);
    expect(calculateActionGoalProgress(reading)).toBe(80);
    const expectedDeadline = new Date(reading.createdAt);
    expectedDeadline.setDate(expectedDeadline.getDate() + demoReadingGoal.weeks * 7);
    expect(new Date(reading.deadline!)).toEqual(expectedDeadline);
    expect(actions.find(goal => goal.id === demoLaunchGoal.id)?.title).toBe(demoLaunchGoal.title);
  });
});
