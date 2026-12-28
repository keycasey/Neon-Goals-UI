import { describe, expect, it } from 'vitest';
import { mockGoals } from '@/data/mockGoals';
import { boardFor, createDecisionFixture } from './fixture';

const input = { version: 1, optionId: 'landing-only', idempotencyKey: 'launch-answer-1' };

describe('decision fixture adapter', () => {
  it('resets decisions, notices and submission history for a new demo session', () => {
    const fixture = createDecisionFixture();
    const { answer, reset } = fixture.getState();
    expect(answer('launch-scope', input).status).toBe(200);
    reset();
    expect(fixture.getState().requests[0].status).toBe('pending');
    expect(fixture.getState().notices).toEqual([]);
    expect(answer('launch-scope', { ...input, optionId: 'signup' }).status).toBe(200);
    expect(fixture.getState().requests[0].answer?.optionId).toBe('signup');
  });

  it('replays the same submission without repeating side effects or completing work', () => {
    const fixture = createDecisionFixture();
    const { answer, items } = fixture.getState();
    const result = answer('launch-scope', input);
    const after = fixture.getState();
    expect(result).toMatchObject({ status: 200, request: {
      status: 'answered', version: 2, answer: { optionId: 'landing-only' },
      affectedWork: [{ id: 'landing', status: 'ready' }, { id: 'checklist', status: 'ready' }],
    } });
    expect(answer('launch-scope', input)).toEqual(result);
    expect(answer('launch-scope', { ...input, optionId: 'signup' })).toEqual({ status: 409 });
    expect(fixture.getState()).toBe(after);
    expect(after.notices).toEqual([{ requestId: 'launch-scope', workerId: 'neon' }]);
    for (const item of items.filter(item => !['landing', 'checklist'].includes(item.id))) {
      expect(after.items.find(record => record.id === item.id)).toBe(item);
    }
    expect(createDecisionFixture().getState().requests[0].status).toBe('pending');
  });

  it('rejects outdated, superseded, missing and invalid decisions without side effects', () => {
    const fixture = createDecisionFixture();
    const before = fixture.getState();
    expect(before.answer('launch-scope', { ...input, version: 0 })).toEqual({ status: 409 });
    expect(before.answer('launch-scope-draft', { ...input, version: 2 })).toEqual({ status: 409 });
    expect(before.answer('other', input)).toEqual({ status: 404 });
    expect(before.answer('launch-scope', { ...input, optionId: 'wrong' })).toEqual({ status: 400 });
    expect(fixture.getState()).toBe(before);
  });

  it('keeps the launch goal and decision history connected after unblocking work', () => {
    const fixture = createDecisionFixture();
    const before = fixture.getState();
    const [current, obsolete] = before.requests;
    expect(mockGoals.find(goal => goal.id === current.goalId)?.title).toBe('Launch Side Project');
    expect(obsolete.goalId).toBe(current.goalId);
    expect(Date.parse(obsolete.createdAt)).toBeLessThan(Date.parse(current.createdAt));
    expect(obsolete.options).not.toEqual(current.options);
    expect(obsolete.supersededById).toBe(current.id);

    expect(before.answer(current.id, input).status).toBe(200);
    expect(fixture.getState().items.find(item => item.id === 'landing')).toMatchObject({
      decisionIds: [current.id, obsolete.id],
      lane: 'Ready',
      waitsFor: undefined,
    });
  });

  it('counts assigned unfinished unique items against the same worker scope', () => {
    const { items } = createDecisionFixture().getState();
    expect(boardFor([...items, items[0]], [])).toMatchObject({ visible: items, used: 13, total: 40, percent: 33 });
    expect(boardFor(items, ['neon'])).toMatchObject({ used: 8, total: 20, percent: 40 });
    expect(boardFor(items, ['chad'])).toMatchObject({ used: 5, total: 20, percent: 25 });
  });
});
