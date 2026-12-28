import { create } from 'zustand';
import { toast } from 'sonner';
import { useAuthStore } from './useAuthStore';
import type { PlaidAccount } from '@/services/plaidService';
import type { Goal } from '@/types/goals';
import { plaidService } from '@/services/plaidService';
import { sanitizePersistedPlaidAccounts } from '@/lib/sanitizePlaidAccounts';

// Read initial state from useAppStore's localStorage
// This keeps the slice in sync with the main store during the migration
const getInitialState = () => {
  try {
    const stored = localStorage.getItem('goals-af-storage');
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        plaidAccounts: sanitizePersistedPlaidAccounts(parsed?.state?.plaidAccounts ?? []),
        plaidAccountsVersion: parsed?.state?.plaidAccountsVersion ?? 0,
      };
    }
  } catch (e) {
    console.error('Failed to parse stored finance state:', e);
  }
  return {
    plaidAccounts: [],
    plaidAccountsVersion: 0,
  };
};

interface FinanceState {
  plaidAccounts: PlaidAccount[];
  plaidAccountsVersion: number;
  resetStore: () => void;
  fetchPlaidAccounts: () => Promise<void>;
  addPlaidAccounts: (accounts: PlaidAccount[]) => void;
  syncPlaidAccount: (accountId: string) => Promise<void>;
  removePlaidAccount: (accountId: string) => Promise<void>;
  syncFinanceGoal: (goalId: string, goals: Goal[]) => void;
}

export const useFinanceStore = create<FinanceState>()((set, get) => ({
  // Initial state from localStorage (synced with useAppStore)
  ...getInitialState(),
  resetStore: () => set({
    plaidAccounts: [],
    plaidAccountsVersion: 0,
  }),

  // Actions
  fetchPlaidAccounts: async () => {
    try {
      const fetchedAccounts = await plaidService.getAccounts();
      console.log('[useFinanceStore] Fetched Plaid accounts:', fetchedAccounts.map(a => ({
        id: a.id,
        name: a.accountName,
        type: a.accountType,
        subtype: a.accountSubtype,
      })));
      // Deduplicate by plaidAccountId
      const uniqueAccounts = fetchedAccounts.filter((account, index, self) =>
        index === self.findIndex(a => a.plaidAccountId === account.plaidAccountId)
      );
      set({
        plaidAccounts: uniqueAccounts,
        plaidAccountsVersion: get().plaidAccountsVersion + 1,
      });
    } catch (err) {
      console.error('[useFinanceStore] Failed to fetch Plaid accounts:', err);
      set({ plaidAccounts: [] });
    }
  },

  addPlaidAccounts: (accounts) => set((state) => {
    const existingIds = new Set(state.plaidAccounts.map(a => a.plaidAccountId));
    const newAccounts = accounts.filter(a => !existingIds.has(a.plaidAccountId));
    return {
      plaidAccounts: [...state.plaidAccounts, ...newAccounts],
      plaidAccountsVersion: state.plaidAccountsVersion + 1,
    };
  }),

  syncPlaidAccount: async (accountId) => {
    try {
      const account = get().plaidAccounts.find((candidate) => candidate.id === accountId);
      const isInvestmentAccount =
        account?.accountType?.toLowerCase() === 'investment' ||
        account?.accountType?.toLowerCase() === 'brokerage';

      await Promise.all([
        plaidService.syncAccount(accountId),
        isInvestmentAccount
          ? plaidService.syncInvestments(accountId)
          : plaidService.syncTransactions(accountId),
      ]);
      // Refresh all accounts after sync
      await get().fetchPlaidAccounts();
    } catch (err) {
      console.error('[useFinanceStore] Failed to sync Plaid account:', err);
      throw err;
    }
  },

  removePlaidAccount: async (accountId) => {
    try {
      try {
        await plaidService.deleteAccount(accountId);
      } catch (err) {
        // If endpoint doesn't exist, still remove from local state
        if (err instanceof Error && !err.message.includes('404')) {
          throw err;
        }
        console.log('[useFinanceStore] Delete endpoint not available, removing from local state only');
      }
      // Remove from local state
      set((state) => ({
        plaidAccounts: state.plaidAccounts.filter(a => a.id !== accountId),
        plaidAccountsVersion: state.plaidAccountsVersion + 1,
      }));
    } catch (err) {
      console.error('[useFinanceStore] Failed to remove Plaid account:', err);
      throw err;
    }
  },

  syncFinanceGoal: (goalId, goals) => {
    // Finance goals do not expose an account ID. Only explain Demo samples here.
    if (useAuthStore.getState().isDemoMode && goals.some(goal => goal.id === goalId && goal.type === 'finance')) {
      toast.info('Demo balances are samples. No bank account is connected.');
    }
  },
}));
