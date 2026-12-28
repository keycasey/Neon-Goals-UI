import { expect, it } from 'vitest';
import { balanceProgress } from './progressCalculator';

it('keeps half percentages exact until the display rounds them', () => {
  const progress = balanceProgress({ currentBalance: 28750, targetBalance: 50000 });
  expect(progress).toBe(57.5);
  expect(progress.toFixed(0)).toBe('58');
  expect(Math.round(progress)).toBe(58);
  expect(balanceProgress({ currentBalance: 28749.99, targetBalance: 50000 })).toBeLessThan(57.5);
});

it('caps overfunded balances and ignores nonpositive targets', () => {
  expect(balanceProgress({ currentBalance: 120, targetBalance: 100 })).toBe(100);
  expect(balanceProgress({ currentBalance: 120, targetBalance: 0 })).toBe(0);
  expect(balanceProgress({ currentBalance: 120, targetBalance: -1 })).toBe(0);
});
