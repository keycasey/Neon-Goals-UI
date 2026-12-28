import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aiSpecialistChatService } from '@/services/aiSpecialistChatService';
import { chatsService } from '@/services/chatsService';
import { useAuthStore } from './useAuthStore';
import { useChatStore } from './useChatStore';

describe('category chat', () => {
  const chat = () => useChatStore.getState();
  beforeEach(() => chat().resetStore());
  afterEach(() => {
    useAuthStore.getState().setDemoMode(false);
    vi.restoreAllMocks();
  });

  it('keeps Demo reads, sends, edits and stops local', async () => {
    useAuthStore.getState().setDemoMode(true);
    const read = vi.spyOn(chatsService, 'getCategoryChat').mockRejectedValue(new Error('unexpected read'));
    const send = vi.spyOn(aiSpecialistChatService, 'chatStream').mockRejectedValue(new Error('unexpected stream'));
    const edit = vi.spyOn(chatsService, 'editMessage').mockRejectedValue(new Error('unexpected edit'));
    const stop = vi.spyOn(aiSpecialistChatService, 'stopStream').mockRejectedValue(new Error('unexpected stop'));

    await chat().fetchCategoryChat('finances');
    await chat().sendCategoryMessage('finances', 'Can I start an emergency fund?');
    const first = chat().categoryChats.finances!.messages;
    await chat().fetchCategoryChat('actions');
    await chat().fetchCategoryChat('finances');
    expect(chat().categoryChats.finances?.messages).toEqual(first);
    expect(chat().categoryChats.actions?.messages).toEqual([]);
    await chat().editMessage('category', 'finances', first[0].id, 'How do I set a savings target?');
    await chat().stopCategoryStream('finances');
    expect(chat().categoryChats.finances).toMatchObject({
      isLoading: false,
      messages: [
        { role: 'user', content: 'How do I set a savings target?' },
        { role: 'assistant', content: expect.stringContaining('Demo reply:') },
      ],
    });
    for (const api of [read, send, edit, stop]) expect(api).not.toHaveBeenCalled();
  });

  it('still fetches and streams signed-in category chat through the Service', async () => {
    useAuthStore.getState().setDemoMode(false);
    const read = vi.spyOn(chatsService, 'getCategoryChat').mockResolvedValue({ messages: [], isLoading: false });
    const chunk = new TextEncoder().encode('data: {"content":"Live reply","done":true}\n\n');
    const send = vi.spyOn(aiSpecialistChatService, 'chatStream').mockResolvedValue(new ReadableStream({
      start(controller) { controller.enqueue(chunk); controller.close(); },
    }));
    await chat().fetchCategoryChat('finances');
    await chat().sendCategoryMessage('finances', 'Review my savings');
    expect(read).toHaveBeenCalledWith('finances');
    expect(send).toHaveBeenCalledWith('finances', 'Review my savings');
    expect(chat().categoryChats.finances?.messages.at(-1)?.content).toBe('Live reply');
  });
});
