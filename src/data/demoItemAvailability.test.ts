import { expect, it } from 'vitest';
import type { Goal, ItemGoal } from '@/types/goals';
import { getDemoGoals } from './demoGoals';

function findGoal(goals: Goal[], id: string): Goal | undefined {
  for (const goal of goals) {
    if (goal.id === id) return goal;
    const child = findGoal(goal.subgoals ?? [], id);
    if (child) return child;
  }
}

it('does not infer stock for the pending Demo camera without sample candidates', () => {
  const camera = findGoal(getDemoGoals(), 'item-camera-1');
  expect(camera).toMatchObject({ type: 'item', statusBadge: 'not_found' });
  if (camera?.type !== 'item') throw new Error('Expected the nested camera item');
  expect((camera as ItemGoal).candidates ?? []).toHaveLength(0);
});
