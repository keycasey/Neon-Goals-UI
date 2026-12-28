import { expect, it, vi } from 'vitest';
import { useAuthStore } from './useAuthStore';
import { usersService } from '@/services/usersService';

vi.mock('./useAppStore', () => ({ useAppStore: { getState: () => ({}) } }));
vi.mock('@/services/usersService', () => ({ usersService: { updateSettings: vi.fn() } }));

it('takes the profile palette immediately and ignores a late save for another user', async () => {
  const auth = useAuthStore.getState();
  auth.setDemoMode(false);
  auth.setDemoTheme('synthwave');
  auth.setUser({
    id: 'one', name: 'First', email: 'first@example.test',
    settings: { ...auth.settings, theme: 'cyberpunk' },
  });
  expect(useAuthStore.getState().settings.theme).toBe('cyberpunk');
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  vi.mocked(usersService.updateSettings).mockImplementationOnce(async () => {
    await pending;
    return { ...auth.settings, theme: 'synthwave' };
  });
  const saving = auth.saveSettings({ theme: 'synthwave' });
  auth.setUser({ id: 'two', name: 'Second', email: 'second@example.test' });
  finish();
  await saving;
  expect(useAuthStore.getState().settings.theme).toBe('miami-vice');
  expect(useAuthStore.getState().demoTheme).toBe('synthwave');
  expect(useAuthStore.getState().isLoading).toBe(false);
});
