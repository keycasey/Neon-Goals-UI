import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { ConnectedApps } from './ConnectedApps';

const summary = { teamCount: 1, memberships: 3, orchestrators: 1, sharedGoals: 7,
  withReadGrant: 2, withWriteGrant: 1, teamToolsEnabled: false };

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('keeps personal access visible while retrying a malformed team response', async () => {
  let requests = 0;
  const get = vi.spyOn(apiClient, 'get').mockImplementation(async path =>
    path === '/oauth/connections' ? [] : ++requests === 1 ? {} : summary);
  render(<ConnectedApps />);
  expect(await screen.findByText('Could not load team access.')).toBeVisible();
  expect(screen.getByText('No connected apps.')).toBeVisible();
  fireEvent.click(screen.getByText('Retry team access'));
  expect(await screen.findByText(/Team tools are off/)).toBeVisible();
  expect(screen.getByText('Shared goals').nextElementSibling).toHaveTextContent('7');
  expect(get.mock.calls.map(([path]) => path).sort()).toEqual(['/oauth/connections', '/team-access', '/team-access']);
});

it('shows no teams only on a successful empty response even if personal OAuth fails', async () => {
  vi.spyOn(apiClient, 'get').mockImplementation(async path => {
    if (path !== '/team-access') throw new Error();
    return { teamCount: 0, memberships: 0, orchestrators: 0, sharedGoals: 0,
      withReadGrant: 0, withWriteGrant: 0, teamToolsEnabled: true };
  });
  render(<ConnectedApps />);
  expect(await screen.findByText(/No Neon teams yet/)).toBeVisible();
  expect(screen.getByText('Could not load connected apps.')).toBeVisible();
});
