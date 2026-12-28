import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, Settings } from '@/types/goals';
import { authService, type UserProfileResponse } from '@/services/authService';
import { usersService } from '@/services/usersService';
import { useAppStore } from './useAppStore';
import { ApiClientError } from '@/services/apiClient';

const defaultSettings: Settings = {
  theme: 'miami-vice',
  chatModel: 'gpt-5-nano',
  displayName: 'User',
};

function loadDemoTheme(): Settings['theme'] {
  try {
    const value = localStorage.getItem('neon-demo-theme');
    if (value === 'cyberpunk' || value === 'synthwave') return value;
  } catch {
    // Storage may be disabled.
  }
  return defaultSettings.theme;
}

interface AuthState {
  demoTheme: Settings['theme'];
  setDemoTheme: (theme: Settings['theme']) => void;
  user: User | null;
  settings: Settings;
  isDemoMode: boolean;
  isLoading: boolean;
  error: string | null;
  setUser: (user: UserProfileResponse | null) => void;
  updateSettings: (settings: Partial<Settings>) => void;
  logout: () => void;
  setDemoMode: (enabled: boolean) => void;
  fetchUser: () => Promise<void>;
  saveSettings: (settings: Partial<Settings>) => Promise<void>;
  initializeApp: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      demoTheme: loadDemoTheme(),
      setDemoTheme: (demoTheme) => {
        set({ demoTheme });
        try {
          localStorage.setItem('neon-demo-theme', demoTheme);
        } catch {
          // Keep this visit's palette in memory.
        }
      },
      user: null,
      settings: defaultSettings,
      isDemoMode: false,
      isLoading: false,
      error: null,

      setUser: (profile) => set((state) => {
        if (!profile) return { user: null, settings: defaultSettings, isLoading: false };
        const { settings, ...user } = profile;
        const previous = user.id === state.user?.id ? state.settings : defaultSettings;
        return { user, settings: { ...previous, ...settings }, isLoading: false, error: null };
      }),

      updateSettings: (newSettings) => set((state) => ({
        settings: { ...state.settings, ...newSettings },
      })),

      logout: () => {
        authService.logout();
        useAppStore.getState().resetUserScopedState();
        set({ user: null, settings: defaultSettings, isDemoMode: false, error: null, isLoading: false });
      },

      setDemoMode: (isDemoMode) => set({ isDemoMode }),

      fetchUser: async () => {
        try {
          set({ isLoading: true, error: null });
          const profile = await authService.getProfile();
          const { settings, ...user } = profile;
          set((state) => ({
            user,
            settings: {
              ...(state.user?.id === user.id ? state.settings : defaultSettings),
              ...settings,
            },
            isLoading: false,
          }));
        } catch (error: unknown) {
          console.error('Failed to fetch user:', error);
          const msg = error instanceof Error ? error.message : '';
          const is401 = (error instanceof ApiClientError && error.status === 401) || msg.includes('Session expired');
          if (is401) {
            authService.logout();
            useAppStore.getState().resetUserScopedState();
            set({ user: null, settings: defaultSettings, error: null, isLoading: false, isDemoMode: false });
          } else {
            set({ error: 'Failed to fetch user profile', isLoading: false });
          }
        }
      },

      saveSettings: async (newSettings) => {
        const { user, settings, isDemoMode } = get();
        if (!user || isDemoMode) return;
        const stillCurrent = () => get().user?.id === user.id && !get().isDemoMode;
        if (newSettings.theme) set({ settings: { ...settings, theme: newSettings.theme } });
        try {
          set({ isLoading: true, error: null });
          await usersService.updateSettings(newSettings);
          if (!stillCurrent()) return;
          set((state) => ({
            settings: { ...state.settings, ...newSettings },
            isLoading: false,
          }));
        } catch (error) {
          if (!stillCurrent()) return;
          if (newSettings.theme) get().updateSettings({ theme: settings.theme });
          console.error('Failed to save settings:', error);
          set({ error: 'Failed to save settings', isLoading: false });
        }
      },

      initializeApp: async () => {
        const token = authService.initializeAuth();
        if (token) {
          await get().fetchUser();
        } else {
          useAppStore.getState().resetUserScopedState();
          set({ user: null, settings: defaultSettings, isDemoMode: false, error: null, isLoading: false });
        }
      },
    }),
    {
      name: 'goals-auth-storage',
      partialize: (state) => ({
        user: state.user,
        settings: state.settings,
        isDemoMode: state.isDemoMode,
      }),
    }
  )
);
