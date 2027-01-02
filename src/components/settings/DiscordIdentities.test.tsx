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

it('distinguishes two assigned agents on one channel without losing the shared link', async () => {
  const guildId = '111111111111111111', conversationId = '222222222222222222';
  const profiles = ['Chad Wells', 'Lil Chad'].map((displayName, i) => ({ displayName,
    avatarUrl: 'https://cdn.discordapp.com/avatars/' + conversationId + '/' + String(i).repeat(32) + '.png' }));
  vi.spyOn(apiClient, 'get').mockResolvedValueOnce([{ guildId, conversationId, role: 'worker', profiles }]);
  render(<DiscordIdentities />);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('Chad Wells');
  expect(screen.getAllByRole('link')).toHaveLength(2);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lIL' } });
  expect(screen.queryByText('Chad Wells')).toBeNull();
  expect(screen.getByText('Lil Chad')).toBeTruthy();
  expect(screen.getByRole('presentation').getAttribute('src')).toBe(profiles[1].avatarUrl);
  expect(screen.getByRole('link').getAttribute('href')).toBe('https://discord.com/channels/' + guildId + '/' + conversationId);
});

it('renders a published Gang portrait without a referrer', async () => {
  const avatarUrl = 'https://goals.keycasey.com/gang/' + 'a'.repeat(64) + '/parent.png';
  vi.spyOn(apiClient, 'get').mockResolvedValueOnce([{ guildId: '111111111111111111',
    conversationId: '222222222222222222', role: 'worker', profiles: [{ displayName: 'One', avatarUrl }] }]);
  render(<DiscordIdentities />);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('One');
  const image = screen.getByRole('presentation');
  expect(image.getAttribute('src')).toBe(avatarUrl);
  expect(image.getAttribute('referrerpolicy')).toBe('no-referrer');
});

it('shows subagents as workers on their parent conversation, never orchestrators', async () => {
  const avatarUrl = 'https://goals.keycasey.com/gang/' + 'b'.repeat(64) + '/parent.png';
  vi.spyOn(apiClient, 'get').mockResolvedValueOnce([{ guildId: '111111111111111111',
    conversationId: '222222222222222222', role: 'orchestrator',
    profiles: [{displayName:'One', avatarUrl}], subagents: [{displayName:'One 1', avatarUrl}] }]);
  render(<DiscordIdentities />);
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('Subagent · Worker');
  expect(screen.getAllByRole('link')).toHaveLength(2);
  expect(screen.getByText(/2 assigned agents across 1 enrolled/)).toBeTruthy();
  const search = screen.getByRole('searchbox');
  fireEvent.change(search, {target:{value:'orchestrator'}});
  expect(screen.queryByText('One 1')).toBeNull();
  expect(screen.getByText('One')).toBeTruthy();
  fireEvent.change(search, {target:{value:'subagent'}});
  expect(screen.getByText('One 1')).toBeTruthy();
  expect(screen.queryByText('One')).toBeNull();
});
