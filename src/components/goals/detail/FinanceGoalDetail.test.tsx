import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FinanceGoal } from '@/types/goals';
import { FinanceGoalDetail } from './FinanceGoalDetail';

const base: FinanceGoal = {
  type: 'finance', id: 'fixture-finance', status: 'active', title: 'Savings fixture',
  description: '', accountName: 'Fixture account', institutionIcon: '🏦', currency: 'USD',
  currentBalance: 50, targetBalance: 250, progressHistory: [100, 0, -25, 50],
  createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01'), lastSync: new Date('2026-01-01'),
};

const readStat = (label: string) => within(screen.getByText(label, { exact: true }).parentElement!);

describe('finance balance detail', () => {
  it('shows ordered, readable balances and proportional bars on either side of zero', () => {
    render(<FinanceGoalDetail goal={base} />);
    const rows = within(screen.getByRole('list', { name: 'Recorded balances' })).getAllByRole('listitem');
    expect(rows.map(row => row.textContent)).toEqual(['Update 1$100', 'Update 2$0', 'Update 3-$25', 'Update 4$50']);
    expect(within(rows[0]).getByTestId('balance-history-bar')).toHaveStyle({ width: '80%', left: '20%' });
    expect(within(rows[1]).queryByTestId('balance-history-bar')).not.toBeInTheDocument();
    expect(within(rows[2]).getByTestId('balance-history-bar')).toHaveStyle({ width: '20%', left: '0%' });
    expect(within(rows[3]).getByTestId('balance-history-bar')).toHaveStyle({ width: '40%', left: '20%' });
    expect(readStat('Net change').getByText('-$50')).toBeVisible();
    expect(readStat('Growth').getByText('-50%')).toBeVisible();
    expect(screen.queryByText('Est. Weeks')).not.toBeInTheDocument();
    expect(screen.queryByText('Target date')).not.toBeInTheDocument();
  });

  it('reports positive change against the first observation and labels an explicit date separately', () => {
    render(<FinanceGoalDetail goal={{ ...base, currentBalance: 175, progressHistory: [100, 150], targetDate: new Date('2027-02-01') }} />);
    expect(readStat('Net change').getByText('+$75')).toBeVisible();
    expect(readStat('Growth').getByText('+75%')).toBeVisible();
    expect(readStat('Target date').getByText('Feb 1, 2027')).toHaveAttribute('datetime', '2027-02-01');
    expect(screen.queryByText('Est. Weeks')).not.toBeInTheDocument();
  });

  it.each([{ history: [] }, { history: [20] }])('does not report change with history $history', ({ history }) => {
    render(<FinanceGoalDetail goal={{ ...base, progressHistory: history }} />);
    expect(readStat('Net change').getByText('Requires two observations')).toBeVisible();
    expect(readStat('Growth').getByText('—')).toBeVisible();
    if (history.length === 0) expect(screen.getByText('No balance observations recorded yet.')).toBeVisible();
  });

  it('shows all-zero history without inventing a bar or a growth percentage', () => {
    render(<FinanceGoalDetail goal={{ ...base, currentBalance: 0, progressHistory: [0, 0] }} />);
    expect(screen.getByText('All recorded balances are zero.')).toBeVisible();
    expect(screen.queryByTestId('balance-history-bar')).not.toBeInTheDocument();
    expect(readStat('Net change').getByText('$0')).toBeVisible();
    expect(readStat('Growth').getByText('—')).toBeVisible();
  });
});
