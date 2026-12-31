import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Goal } from '@/types/goals';
import { goalDisplaySummary, goalDisplayTitle, goalNeedsInput } from '@/lib/goalBrief';
import { GoalBriefDetails } from './GoalBriefDetails';

const { setBrief, fetchGoals } = vi.hoisted(() => ({
  setBrief: vi.fn().mockResolvedValue(undefined),
  fetchGoals: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/services/goalsService', () => ({ goalsService: { setBrief } }));
vi.mock('@/store/useGoalsStore', () => ({
  useGoalsStore: (select: (state: { fetchGoals: typeof fetchGoals; isDemoMode: boolean }) => unknown) =>
    select({ fetchGoals, isDemoMode: false }),
}));

vi.mock('@/store/useAuthStore', () => ({ useAuthStore: (select: (state: { isDemoMode: boolean }) => unknown) => select({ isDemoMode: false }) }));
const goal: Goal = {
  id: 'test', type: 'action', status: 'active', title: 'Stand up a private board for fixture@example.test',
  description: '## Setup\n\n- Enable GitHub sign-in\n- Check private access\n\n![tracking](https://example.test/pixel)\n\n[link](https://example.test/)', createdAt: new Date(), updatedAt: new Date(),
  agentCreated: true, generatedBrief: { title: 'Set up a private agent board', summary: 'Create a private board and verify GitHub sign-in.' },
};

describe('goal brief', () => {
  it('keeps source content collapsed and blocks remote Markdown assets', () => {
    const { container } = render(<GoalBriefDetails goal={goal} />);
    expect(screen.getByText(goal.generatedBrief!.summary)).toBeVisible();
    const details = container.querySelector('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByText('Full details'));
    expect(details.open).toBe(true);
    expect(screen.getByRole('heading', { name: 'Setup' })).toBeVisible();
    expect(screen.getByText('Enable GitHub sign-in')).toBeVisible();
    expect(container.querySelector('img, a')).toBeNull();
  });

  it('saves a display override without sending original goal fields', async () => {
    render(<GoalBriefDetails goal={goal} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit brief' }));
    fireEvent.change(screen.getByLabelText('Display title'), { target: { value: 'My private board' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save brief' }));
    await waitFor(() => expect(setBrief).toHaveBeenCalledWith(goal.id, { title: 'My private board', summary: goal.generatedBrief!.summary }));
    await waitFor(() => expect(fetchGoals).toHaveBeenCalled());
  });

  it('uses a bounded excerpt, preserves human goals, and never guesses a blocker', () => {
    const messy = { ...goal, generatedBrief: null, description: 'Contact fixture@example.test at https://example.test/secret. ' + 'notes '.repeat(100) };
    expect(goalDisplayTitle(messy)).not.toContain('@');
    expect(goalDisplaySummary(messy)).not.toMatch(/fixture@|https:/);
    expect(goalDisplaySummary(messy).length).toBeLessThanOrEqual(180);
    expect(goalNeedsInput(messy)).toBe('');
    expect(goalNeedsInput({ ...messy, description: '## Needs your input: Choose a board name' })).toBe('Choose a board name');
    expect(goalNeedsInput({ ...messy, description: '```\nNeeds your input: bogus\n```' })).toBe('');
    expect(goalDisplayTitle({ ...goal, agentCreated: false })).toBe(goal.title);
    expect(goalDisplaySummary({ ...goal, agentCreated: false })).toBe(goal.description);
  });
});
