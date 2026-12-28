import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { todoService } from '@/services/todoService';
import { useAuthStore } from './useAuthStore';
import type { Todo } from '@/types/todo';
import { useTodoStore } from './useTodoStore';

const a: Todo = { id: 'a', title: 'Collect parcel', notes: null, status: 'active', updatedAt: '', createdAt: '' };
const b = { ...a, id: 'b', title: 'Return library book' };
const done: Todo = { ...b, status: 'completed' };
const archived: Todo = { ...a, status: 'archived' };
const state = useTodoStore.getState;
beforeEach(() => {
  useAuthStore.setState({ isDemoMode: false });
  state().resetStore();
  useTodoStore.setState({ items: [a, b] });
});
afterEach(() => vi.restoreAllMocks());

it('confirms an archive by read without overwriting a concurrent completion or retrying the write', async () => {
  const write = vi.spyOn(todoService, 'archive').mockRejectedValue(new Error('lost'));
  vi.spyOn(todoService, 'update').mockResolvedValue(done);
  const read = vi.spyOn(todoService, 'getAll').mockResolvedValue([archived, b]);
  await Promise.all([state().archiveItem(a.id), state().updateItem(b.id, { status: 'completed' })]);
  expect(state().items).toEqual([archived, done]);
  expect(write).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledTimes(1);
});

it('rejects a failed update without rolling back another row', async () => {
  vi.spyOn(todoService, 'update').mockRejectedValue(new Error('rejected'));
  vi.spyOn(todoService, 'getAll').mockResolvedValue([a, b]);
  const saving = state().updateItem(a.id, { title: 'New title' });
  useTodoStore.setState({ items: [state().items[0], done] });
  await expect(saving).rejects.toThrow('rejected');
  expect(state().items).toEqual([a, done]);
});

it('offers a read retry on lost confirmation and unavailable read', async () => {
  const write = vi.spyOn(todoService, 'archive').mockRejectedValue(new Error('lost'));
  vi.spyOn(todoService, 'getAll').mockRejectedValueOnce(new Error('offline')).mockResolvedValue([archived, b]);
  await expect(state().archiveItem(a.id)).rejects.toThrow('lost');
  expect(state().error).toBeTruthy();
  await state().fetchItems();
  expect(state().items).toEqual([archived, b]);
  expect(state().error).toBeNull();
  expect(write).toHaveBeenCalledTimes(1);
});

it('never brings old rows back after resetting the store', async () => {
  vi.spyOn(todoService, 'archive').mockRejectedValue(new Error('offline'));
  const read = vi.spyOn(todoService, 'getAll');
  const saving = state().archiveItem(a.id);
  state().resetStore();
  await saving.catch(() => {});
  expect(state().items).toEqual([]);
  expect(read).not.toHaveBeenCalled();
});

it('ignores an earlier successful response when a new edit already replaced the same row', async () => {
  vi.spyOn(todoService, 'update').mockResolvedValue({ ...a, title: 'Older title' });
  const saving = state().updateItem(a.id, { title: 'Older title' });
  const newer = { ...a, title: 'New title' };
  useTodoStore.setState({ items: [newer, b] });
  await saving;
  expect(state().items).toEqual([newer, b]);
});
