import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { chatsService } from '@/services/chatsService';
import { useAuthStore } from './useAuthStore';
import { useChatStore } from './useChatStore';

beforeEach(() => useChatStore.getState().resetStore());
afterEach(() => {
  useAuthStore.getState().setDemoMode(false);
  vi.restoreAllMocks();
});

it('does not fetch goal history on entering a Demo goal, but still loads signed-in history', async () => {
  const read = vi.spyOn(chatsService, 'getGoalChat').mockResolvedValue({ messages: [], isLoading: false });
  useAuthStore.getState().setDemoMode(true);
  await useChatStore.getState().fetchGoalChat('action-3');
  expect(read).not.toHaveBeenCalled();

  useAuthStore.getState().setDemoMode(false);
  await useChatStore.getState().fetchGoalChat('action-3');
  expect(read).toHaveBeenCalledExactlyOnceWith('action-3');
});
