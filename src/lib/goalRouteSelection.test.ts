import { describe, expect, it } from 'vitest';
import { resolveGoalForRoute, visibleGoalId } from './goalRouteSelection';
import { mockGoals } from '@/data/mockGoals';

describe('resolveGoalForRoute', () => {
  it('prefers the drilled-into nested goal over the original route goal', () => {
    const resolved = resolveGoalForRoute([...mockGoals], 'group-1', 'item-longboard-2');

    expect(resolved?.id).toBe('item-longboard-2');
    expect(resolved?.type).toBe('item');
  });

  it('falls back to the route goal when no drilled goal is active', () => {
    const resolved = resolveGoalForRoute([...mockGoals], 'group-1', null);

    expect(resolved?.id).toBe('group-1');
    expect(resolved?.type).toBe('group');
  });
});

describe('visibleGoalId', () => {
  it('follows drilldown only for the route that owns the stack', () => {
    expect(visibleGoalId('group-3', 'item-camera-1', 'group-3')).toBe('item-camera-1');
    expect(visibleGoalId('action-1', 'item-camera-1', 'group-3')).toBe('action-1');
    expect(visibleGoalId('item-camera-1', 'group-3', undefined)).toBe('item-camera-1');
    expect(visibleGoalId(undefined, 'group-3', 'group-3')).toBeUndefined();
  });
});
