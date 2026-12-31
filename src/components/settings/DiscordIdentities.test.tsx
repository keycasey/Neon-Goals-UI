import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { DiscordIdentities } from './DiscordIdentities';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('loads on demand, filters roles and discards prior identities on a failed refresh', async () => {
  const guildId = '111111111111111111';
  const conversationId = '222222222222222222';
  const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce([
    { guildId, conversationId, role: 'worker' },
    { guildId, conversationId: '333333333333333333', role: 'orchestrator' },
  ]).mockRejectedValueOnce(new Error());
  render(<DiscordIdentities />);
  const button = screen.getByRole('button');
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(button);
  await screen.findByText('Worker');
  expect(get).toHaveBeenCalledWith('/team-access/discord-identities');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Worker' } });
  expect(screen.getByRole('link').getAttribute('href')).toBe('https://discord.com/channels/' + guildId + '/' + conversationId);
  fireEvent.click(button);
  fireEvent.click(button);
  await screen.findByRole('alert');
  expect(screen.queryByRole('link')).toBeNull();
});
