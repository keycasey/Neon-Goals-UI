import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { aiGoalChatService } from '@/services/aiGoalChatService';
import { chatsService } from '@/services/chatsService';
import { useAuthStore } from './useAuthStore';
import { useChatStore } from './useChatStore';

const chat = () => useChatStore.getState();

beforeEach(() => chat().resetStore());
afterEach(() => {
  useAuthStore.getState().setDemoMode(false);
  vi.restoreAllMocks();
});

it('keeps Demo goal sends, edits, stop and resend local and scoped to each goal', async () => {
  useAuthStore.getState().setDemoMode(true);
  const read = vi.spyOn(chatsService, 'getGoalChat').mockRejectedValue(new Error('unexpected read'));
  const stream = vi.spyOn(aiGoalChatService, 'chatStream').mockRejectedValue(new Error('unexpected stream'));
  const fallback = vi.spyOn(aiGoalChatService, 'chat').mockRejectedValue(new Error('unexpected fallback'));
  const edit = vi.spyOn(chatsService, 'editMessage').mockRejectedValue(new Error('unexpected edit'));
  const stop = vi.spyOn(aiGoalChatService, 'stopStream').mockRejectedValue(new Error('unexpected stop'));
  await chat().sendGoalMessage('reading', 'Help me choose a book');
  await chat().startGoalStream('reading', 'Help me choose a book');
  await chat().sendGoalMessage('japanese', 'Help me practice today');
  const first = chat().goalChats.reading.messages[0];
  const japanese = chat().goalChats.japanese;
  expect(chat().goalChats.reading.messages).toHaveLength(4);

  // A message ID from another goal must not change this history.
  await chat().editMessage('goal', 'reading', japanese.messages[0].id, 'Wrong goal');
  expect(chat().goalChats.reading.messages).toHaveLength(4);
  await chat().editMessage('goal', 'reading', first.id, 'Help me finish a book');
  await chat().stopGoalStream('reading');
  await chat().fetchGoalChat('reading');
  expect(chat().goalChats.reading).toMatchObject({
    isLoading: false,
    messages: [
      { id: first.id, role: 'user', content: 'Help me finish a book' },
      { role: 'assistant', content: expect.stringMatching(/^Demo reply:/) },
    ],
  });
  expect(chat().goalChats.japanese).toEqual(japanese);
  expect(chat().activeStreams.size).toBe(0);
  for (const call of [read, stream, fallback, edit, stop]) expect(call).not.toHaveBeenCalled();
});

it('preserves signed-in stream, edit, stop and fallback delegation', async () => {
  useAuthStore.getState().setDemoMode(false);
  const payload = new TextEncoder().encode('data: {"content":"Signed-in reply","done":true}\n\n');
  const stream = vi.spyOn(aiGoalChatService, 'chatStream')
    .mockResolvedValueOnce(new ReadableStream({
      start(controller) { controller.enqueue(payload); controller.close(); },
    }))
    .mockRejectedValueOnce(new Error('stream unavailable'));
  const fallback = vi.spyOn(aiGoalChatService, 'chat').mockResolvedValue({ content: 'Service fallback' });
  const edit = vi.spyOn(chatsService, 'editMessage').mockResolvedValue(undefined);
  const stop = vi.spyOn(aiGoalChatService, 'stopStream').mockResolvedValue({ stopped: true, message: 'Stopped' });
  await chat().sendGoalMessage('reading', 'Choose a book');
  expect(chat().goalChats.reading.messages.at(-1)?.content).toBe('Signed-in reply');
  const first = chat().goalChats.reading.messages[0];
  await chat().editMessage('goal', 'reading', first.id, 'Choose another book');
  await chat().stopGoalStream('reading');

  expect(stream).toHaveBeenNthCalledWith(1, 'reading', { message: 'Choose a book' });
  expect(edit).toHaveBeenCalledWith('reading', first.id, 'Choose another book');
  expect(stream).toHaveBeenNthCalledWith(2, 'reading', { message: 'Choose another book' });
  expect(fallback).toHaveBeenCalledExactlyOnceWith('reading', { message: 'Choose another book' });
  expect(stop).toHaveBeenCalledExactlyOnceWith('reading');
  expect(chat().goalChats.reading.messages.at(-1)?.content).toBe('Service fallback');
});
