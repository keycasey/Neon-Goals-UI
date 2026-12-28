import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiGoalCreationService } from '@/services/aiGoalCreationService';
import { aiOverviewChatService } from '@/services/aiOverviewChatService';
import { useAuthStore } from './useAuthStore';
import { useChatStore } from './useChatStore';
import { useGoalsStore } from './useGoalsStore';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

describe('Today creation chat', () => {
  const chat = useChatStore.getState;
  const setDemo = (demo: boolean) => useAuthStore.getState().setDemoMode(demo);

  beforeEach(() => {
    chat().resetStore();
    setDemo(false);
  });
  afterEach(() => {
    setDemo(false);
    vi.restoreAllMocks();
  });

  it('keeps Demo messages, subsequent sends, and the goal creation branch local', async () => {
    setDemo(true);
    const services = [
      vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* () {
        yield { content: 'unexpected stream', done: true };
      }),
      vi.spyOn(aiOverviewChatService, 'chat').mockRejectedValue(new Error('unexpected fallback')),
      vi.spyOn(aiGoalCreationService, 'chat').mockRejectedValue(new Error('unexpected creation')),
      vi.spyOn(aiGoalCreationService, 'cancelSession').mockRejectedValue(new Error('unexpected cancel')),
      vi.spyOn(aiGoalCreationService, 'confirmGoal').mockRejectedValue(new Error('unexpected confirmation')),
    ];
    await chat().fetchCreationChat();
    await chat().sendCreationMessage('Practice kanji tonight');
    const firstMessages = chat().creationChat.messages;
    expect(firstMessages.slice(-2)).toMatchObject([
      { role: 'user', content: 'Practice kanji tonight' },
      { role: 'assistant', content: expect.stringMatching(/^Demo reply:.*kanji review/) },
    ]);

    useChatStore.setState({ isCreatingGoal: true });
    await chat().sendCreationMessage('Plan a next step');
    expect(chat().creationChat.messages.slice(0, -2)).toEqual(firstMessages);
    expect(chat().creationChat.messages.at(-1)?.content).toMatch(/^Demo reply:.*Today/);
    expect(chat().creationChat.isLoading).toBe(false);
    expect(chat().pendingCommands).toBeNull();
    expect(chat().activeStreams.size).toBe(0);

    await chat().confirmGoalCreation();
    await chat().stopGoalCreation();
    expect(chat().isCreatingGoal).toBe(false);
    for (const service of services) expect(service).not.toHaveBeenCalled();
  });

  it('does not confirm a stale creation proposal in Demo', async () => {
    setDemo(true);
    const confirm = vi.spyOn(aiOverviewChatService, 'confirmCommands').mockRejectedValue(new Error('unexpected confirmation'));
    useChatStore.setState({
      pendingCommands: { chatId: 'creation', commands: [{ type: 'CREATE_SUBGOAL', data: {} }], timestamp: Date.now() },
    });
    await chat().confirmPendingCommands();
    expect(confirm).not.toHaveBeenCalled();
    expect(chat().pendingCommands).toBeNull();
  });

  it('preserves signed-in streaming without calling fallback on success', async () => {
    const stream = vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* () {
      yield { content: 'Signed-in ', done: false };
      yield { content: 'stream reply', done: true };
    });
    const fallback = vi.spyOn(aiOverviewChatService, 'chat').mockRejectedValue(new Error('unexpected fallback'));
    await chat().sendCreationMessage('Review my goals');
    expect(stream).toHaveBeenCalledExactlyOnceWith({ message: 'Review my goals' }, expect.any(AbortSignal));
    expect(fallback).not.toHaveBeenCalled();
    expect(chat().creationChat.messages.at(-1)?.content).toBe('Signed-in stream reply');
    expect(chat().creationChat.isLoading).toBe(false);
  });

  it('preserves signed-in fallback after the stream fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* () {
      yield await Promise.reject(new Error('fixture disconnect'));
    });
    const fallback = vi.spyOn(aiOverviewChatService, 'chat')
      .mockResolvedValue({ content: 'Signed-in fallback reply' });
    await chat().sendCreationMessage('Review my goals');
    expect(fallback).toHaveBeenCalledExactlyOnceWith({ message: 'Review my goals' }, expect.any(AbortSignal));
    expect(chat().creationChat.messages.at(-1)?.content).toBe('Signed-in fallback reply');
    expect(chat().creationChat.isLoading).toBe(false);
  });
  it.each(['reply', 'error'])('ignores a late stream %s without changing the next send', async (late) => {
    const old = deferred<void>();
    const next = deferred<void>();
    const stream = vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* ({ message }) {
      if (message === 'Old') {
        yield { content: 'Partial', done: false };
        await old.promise;
        if (late === 'error') throw new Error('late stream failure');
        yield { content: 'LATE', done: true, commands: [{ type: 'CREATE_SUBGOAL', data: {} }] };
      } else {
        await next.promise;
        yield { content: 'Fresh', done: true };
      }
    });
    const fallback = vi.spyOn(aiOverviewChatService, 'chat');
    const broadStop = vi.spyOn(aiOverviewChatService, 'stopStream');
    const create = vi.spyOn(useGoalsStore.getState(), 'createSubgoal').mockResolvedValue(undefined);
    const first = chat().sendCreationMessage('Old');
    await vi.waitFor(() => expect(chat().creationChat.messages.at(-1)?.content).toBe('Partial'));
    chat().stopCreationStream();
    expect(stream.mock.calls[0][1]?.aborted).toBe(true);
    expect(chat().creationChat.isLoading).toBe(false);

    const second = chat().sendCreationMessage('New');
    expect(stream).toHaveBeenCalledTimes(2);
    old.resolve();
    await first;
    expect(chat().creationChat.isLoading).toBe(true);
    expect(chat().creationChat.messages.some(message => message.content.includes('LATE'))).toBe(false);
    expect(chat().pendingCommands).toBeNull();
    for (const spy of [fallback, broadStop, create]) expect(spy).not.toHaveBeenCalled();

    next.resolve();
    await second;
    expect(chat().creationChat.messages.map(message => message.content).slice(-4))
      .toEqual(['Old', 'Partial', 'New', 'Fresh']);
    expect(chat().creationChat.isLoading).toBe(false);
  });

  it('aborts an in-flight fallback and ignores its late commands', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(aiOverviewChatService, 'chatStream').mockImplementation(async function* () {
      yield await Promise.reject(new Error('fixture disconnect'));
    });
    const late = deferred<Awaited<ReturnType<typeof aiOverviewChatService.chat>>>();
    const fallback = vi.spyOn(aiOverviewChatService, 'chat').mockReturnValue(late.promise);
    const send = chat().sendCreationMessage('Old');
    await vi.waitFor(() => expect(fallback).toHaveBeenCalledOnce());
    chat().stopCreationStream();
    expect(fallback.mock.calls[0][1]?.aborted).toBe(true);
    expect(chat().creationChat.isLoading).toBe(false);
    late.resolve({ content: 'LATE', commands: [{ type: 'CREATE_SUBGOAL', data: {} }] });
    await send;
    expect(chat().pendingCommands).toBeNull();
    expect(chat().creationChat.messages.at(-1)?.content).toBe('Old');
  });

});
