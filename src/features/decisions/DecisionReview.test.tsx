import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { TodayDashboard } from '@/components/today/TodayDashboard';
import { useGoalsStore } from '@/store/useGoalsStore';
import type { ActionGoal } from '@/types/goals';
import { DecisionReview } from './DecisionReview';

it('records a decision without changing the linked personal goal or its scheduled task', () => {
  const now = new Date();
  const goal: ActionGoal = {
    id: 'launch-a-website', type: 'action', title: 'Launch a website', status: 'active',
    description: 'Prepare a first launch', completionPercentage: 0, createdAt: now, updatedAt: now,
    tasks: [{ id: 'proofread', title: 'Proofread the launch brief', completed: false, createdAt: now, scheduledFor: now.toISOString() }],
  };
  useGoalsStore.setState({ goals: [goal] });
  const goals = useGoalsStore.getState().goals;
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><TodayDashboard decisions={<DecisionReview />} /></MemoryRouter></QueryClientProvider>);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Review decision' }));
  const review = within(screen.getByRole('dialog'));
  fireEvent.click(review.getByRole('radio', { name: 'Landing page only' }));
  fireEvent.click(review.getByRole('button', { name: 'Record decision' }));
  expect(review.getByText('Decision recorded in the preview.')).toBeVisible();
  fireEvent.click(review.getByRole('button', { name: 'Close review' }));
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(useGoalsStore.getState().goals).toBe(goals);
});
