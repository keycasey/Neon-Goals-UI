import { describe, expect, it } from 'vitest';
import type { ActionGoal } from '@/types/goals';
import { calculateActionGoalProgress, getProgressBreakdown } from './progressCalculator';

function action(completionPercentage: number, tasks: boolean[], subgoals?: ActionGoal[]): ActionGoal {
  return {
    type: 'action',
    id: 'progress-test',
    title: 'Progress test',
    description: 'Progress test fixture',
    status: 'active',
    completionPercentage,
    tasks: tasks.map((completed, index) => ({
      id: String(index), title: String(index), completed, createdAt: new Date(),
    })),
    subgoals,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe('action goal progress', () => {
  it('prefers the checklist to the reported percentage without mutating it', () => {
    const goal = action(60, [true, true, false]);
    expect(calculateActionGoalProgress(goal)).toBe(67);
    expect(goal.completionPercentage).toBe(60);
  });

  it('uses the Service percentage for taskless goals without subgoals', () => {
    expect(getProgressBreakdown(action(35, []))).toMatchObject({
      totalProgress: 35, isFullyComplete: false, localTasksTotal: 0,
    });
    expect(getProgressBreakdown(action(0, []))).toMatchObject({
      totalProgress: 0, isFullyComplete: false,
    });
    expect(getProgressBreakdown(action(100, []))).toMatchObject({
      totalProgress: 100, isFullyComplete: true,
    });
  });

  it('counts completed subgoals as objectives and does not round unfinished work to 100%', () => {
    const children = [action(0, [true]), action(100, [true, false])];
    expect(getProgressBreakdown(action(90, [], children))).toMatchObject({
      totalProgress: 50, subgoalsCompleted: 1, subgoalsTotal: 2,
    });
    expect(getProgressBreakdown(action(90, [true], children))).toMatchObject({
      totalProgress: 67, subgoalsCompleted: 1,
    });
    expect(calculateActionGoalProgress(action(100, [...Array<boolean>(250).fill(true), false]))).toBe(99);
  });
});
