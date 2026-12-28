import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { TeamPreview } from './TeamPreview';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('fetches only on demand and clears the previous roster on collapse', async () => {
  const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce([
    { teamId: 'a', status: 'unavailable' },
    { teamId: 'b', status: 'ready', agents: [] },
  ]).mockResolvedValueOnce([{ teamId: 'a', status: 'ready', agents: [{}] }]);
  render(<TeamPreview />);
  const button = screen.getByRole('button');
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(await screen.findByText(/could not be verified/)).toBeVisible();
  expect(screen.getByText(/No linked agents/)).toBeVisible();
  fireEvent.click(button);
  expect(screen.queryByText(/No linked agents/)).toBeNull();
  fireEvent.click(button);
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(get.mock.calls).toEqual([['/team-access/preview'], ['/team-access/preview']]);
});
