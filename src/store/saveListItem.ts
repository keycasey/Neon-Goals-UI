import { useAuthStore } from './useAuthStore';

type ListAccess<T> = {
  getState: () => { items: T[] };
  setState: (patch: { items: T[] } | { error: string }) => void;
};

export async function saveListItem<T extends { id: string; updatedAt: string }>(
  { getState, setState }: ListAccess<T>,
  id: string,
  changes: Partial<T>,
  write: () => Promise<T>,
  read: () => Promise<T[]>,
): Promise<void> {
  const previous = getState().items.find(item => item.id === id);
  if (!previous) throw new Error('Item no longer available');
  const optimistic = { ...previous, ...changes, updatedAt: new Date().toISOString() };
  setState({ items: getState().items.map(item => item === previous ? optimistic : item) });
  if (useAuthStore.getState().isDemoMode) return;

  // A newer edit, list reload or account reset supersedes this exact row.
  const current = () => getState().items.includes(optimistic);
  const replace = (saved: T) => {
    if (current()) setState({ items: getState().items.map(item => item === optimistic ? saved : item) });
  };
  try {
    replace(await write());
  } catch (error) {
    if (!current()) throw error;
    // A lost response is not proof the write failed. Never replay it.
    let rows: T[];
    try {
      rows = await read();
    } catch {
      if (current()) {
        replace(previous);
        setState({ error: 'Could not confirm your change. Reload the list to check the saved state.' });
      }
      throw error;
    }
    if (!current()) throw error;
    const saved = rows.find(item => item.id === id);
    if (!saved) {
      setState({ items: getState().items.filter(item => item !== optimistic) });
      throw error;
    }
    replace(saved);
    if (!(Object.keys(changes) as (keyof typeof changes)[]).every(key => saved[key] === changes[key])) {
      throw error;
    }
  }
}
