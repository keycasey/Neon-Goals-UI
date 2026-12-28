import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { todoService } from '@/services/todoService';
import { useAuthStore } from '@/store/useAuthStore';
import { useTodoStore } from '@/store/useTodoStore';
import type { Todo } from '@/types/todo';
import { TodoView } from './TodoView';

const mocks = vi.hoisted(() => ({
  show: vi.fn<(title: string, options: {
    action: { onClick: () => void };
    onDismiss?: () => void;
  }) => number>(),
  dismiss: vi.fn(),
  error: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: Object.assign(mocks.show, { dismiss: mocks.dismiss, error: mocks.error }) }));

const dusting: Todo = {
  id: 'dusting', title: 'Dusting', notes: null, status: 'completed',
  createdAt: '2026-12-27T00:00:00Z', updatedAt: '2026-12-27T00:00:00Z',
};
const status = () => useTodoStore.getState().items[0]?.status;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const invoke = async (callback: () => void) => { await act(async () => callback()); };

describe('Todo archive Undo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.show.mockImplementation(() => mocks.show.mock.calls.length);
    useAuthStore.setState({ isDemoMode: true });
    useTodoStore.setState({ items: [dusting], isLoading: false, error: null });
  });
  afterEach(() => vi.restoreAllMocks());

  it('dismisses the restored Todo’s Undo and rejects that callback after a newer archive', async () => {
    render(<TodoView />);
    press('Archive Dusting');
    await waitFor(() => expect(mocks.show).toHaveBeenCalledTimes(1));
    const oldAction = mocks.show.mock.calls[0][1];

    press(/^Archived/);
    press('Restore Dusting');
    expect(mocks.dismiss).toHaveBeenCalledWith(1);
    expect(status()).toBe('active');
    await invoke(oldAction.action.onClick);
    expect(status()).toBe('active');

    press('Archive Dusting');
    await waitFor(() => expect(mocks.show).toHaveBeenCalledTimes(2));
    await invoke(oldAction.action.onClick);
    expect(status()).toBe('archived');

    oldAction.onDismiss?.();
    await invoke(mocks.show.mock.calls[1][1].action.onClick);
    expect(status()).toBe('active');
  });

  it('Undo of a completed Todo returns it to completed', async () => {
    render(<TodoView />);
    press('Archive Dusting');
    await waitFor(() => expect(mocks.show).toHaveBeenCalledTimes(1));
    await invoke(mocks.show.mock.calls[0][1].action.onClick);
    expect(status()).toBe('completed');
  });

  it('lets Restore win over an in-flight archive without showing a late Undo', async () => {
    useAuthStore.setState({ isDemoMode: false });
    let finishArchive!: (todo: Todo) => void;
    vi.spyOn(todoService, 'archive').mockReturnValue(new Promise(resolve => { finishArchive = resolve; }));
    const update = vi.spyOn(todoService, 'update').mockResolvedValue({ ...dusting, status: 'active' });
    render(<TodoView />);
    press('Archive Dusting');
    press(/^Archived/);
    press('Restore Dusting');
    press('Restore Dusting');
    expect(update).not.toHaveBeenCalled();

    await act(async () => finishArchive({ ...dusting, status: 'archived' }));
    expect(update).toHaveBeenCalledExactlyOnceWith(dusting.id, { status: 'active' });
    expect(status()).toBe('active');
    expect(mocks.show).not.toHaveBeenCalled();
  });
});
