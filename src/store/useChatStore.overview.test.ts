import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiOverviewChatService } from '@/services/aiOverviewChatService';
import { chatsService } from '@/services/chatsService';
import { useAuthStore } from './useAuthStore';
import { useChatStore } from './useChatStore';

describe('overview chat', () => {
  const chat = () => useChatStore.getState();

  beforeEach(() => chat().resetStore());
  afterEach(() => {
    useAuthStore.getState().setDemoMode(false);
    vi.restoreAllMocks();
  });

  it('keeps Demo history, messages, edits and stop local', async () => {
    useAuthStore.getState().setDemoMode(true);
    const read = vi.spyOn(chatsService, 'getOverviewChat').mockRejectedValue(new Error('unexpected read'));
    const send = vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* () {
      yield { content: 'unexpected stream', done: true };
    });
    const edit = vi.spyOn(chatsService, 'editMessage').mockRejectedValue(new Error('unexpected edit'));
    const stop = vi.spyOn(aiOverviewChatService, 'stopStream').mockRejectedValue(new Error('unexpected stop'));

    await chat().fetchOverviewChat();
    await chat().sendOverviewMessage('Pick a goal');
    await chat().startOverviewStream('Pick another goal');
    const messages = chat().overviewChat!.messages;
    await chat().fetchOverviewChat();
    expect(chat().overviewChat?.messages).toEqual(messages);
    await chat().editMessage('overview', 'overview', messages[0].id, 'Pick a reading goal');
    await chat().stopOverviewStream();
    expect(chat().overviewChat).toMatchObject({
      isLoading: false,
      messages: [
        { role: 'user', content: 'Pick a reading goal' },
        { role: 'assistant', content: expect.stringMatching(/^Demo reply:/) },
      ],
    });
    expect(chat().activeStreams.size).toBe(0);
    for (const api of [read, send, edit, stop]) expect(api).not.toHaveBeenCalled();
  });

  it('still delegates signed-in history, send, edit and stop to the Service', async () => {
    useAuthStore.getState().setDemoMode(false);
    const read = vi.spyOn(chatsService, 'getOverviewChat').mockResolvedValue({ messages: [], isLoading: false });
    const send = vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* () {
      yield { content: 'Signed-in reply', done: true };
    });
    const edit = vi.spyOn(chatsService, 'editMessage').mockResolvedValue(undefined);
    const stop = vi.spyOn(aiOverviewChatService, 'stopStream').mockResolvedValue({ stopped: true, message: 'Stopped' });
    await chat().fetchOverviewChat();
    await chat().sendOverviewMessage('Review goals');
    const first = chat().overviewChat!.messages[0];
    await chat().editMessage('overview', 'overview', first.id, 'Review action goals');
    await chat().stopOverviewStream();

    expect(read).toHaveBeenCalledOnce();
    expect(send).toHaveBeenNthCalledWith(1, { message: 'Review goals' });
    expect(edit).toHaveBeenCalledWith('overview', first.id, 'Review action goals');
    expect(send).toHaveBeenNthCalledWith(2, { message: 'Review action goals' });
    expect(stop).toHaveBeenCalledOnce();
    expect(chat().overviewChat?.messages.at(-1)?.content).toBe('Signed-in reply');
  });
});
