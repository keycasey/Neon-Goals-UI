import { expect, it } from 'vitest';
import type { DecisionRequest } from './contract';
import { decisionStateLabel, decisionTitle } from './decision-state';

const base: DecisionRequest = {
  id: 'website-homepage', goalId: 'launch-a-website', version: 1,
  requester: { workerId: 'neon-design', displayName: 'Neon', portraitUrl: null },
  prompt: 'Which homepage direction should we ship?',
  reason: 'Design and build are waiting.',
  options: [{ id: 'editorial', label: 'Editorial' }, { id: 'minimal', label: 'Minimal' }],
  affectedWork: [], createdAt: '2026-12-27T04:00:00.000Z',
  status: 'pending', answer: null, supersededById: null,
};

it('names a decision by its title', () => {
  expect(decisionTitle(base)).toBe('Which homepage direction should we ship?');
  expect(decisionTitle(undefined)).toBe('Linked decision');
});

it('labels pending, answered and superseded decisions', () => {
  expect(decisionStateLabel(base)).toBe('Needs your decision');
  expect(decisionStateLabel({ ...base, status: 'answered', version: 2, answer: { optionId: 'editorial', answeredAt: '2026-12-27T04:05:00.000Z' } }))
    .toBe('Answered · Editorial');
  expect(decisionStateLabel({ ...base, status: 'superseded', version: 2, supersededById: 'website-homepage-revised' }))
    .toBe('Superseded');
  expect(decisionStateLabel(undefined)).toBe('State unavailable');
});
