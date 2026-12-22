import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { ConnectedApps } from './ConnectedApps';

it('shows a durable grant and removes it only after confirmed revocation', async () => {
  const list = vi.spyOn(apiClient, 'get').mockResolvedValue([{
    id: 'grant-1', name: 'OpenClaw', scopes: ['goals:read'],
    lastUsedAt: null, refreshExpiresAt: null,
  }]);
  const revoke = vi.spyOn(apiClient, 'delete').mockResolvedValue({ revoked: true });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    render(<ConnectedApps />);
    expect(await screen.findByText('OpenClaw')).toBeInTheDocument();
    expect(screen.getByText(/No scheduled expiry/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    expect(revoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(screen.getByText('No connected apps.')).toBeInTheDocument());
    expect(revoke).toHaveBeenCalledWith('/oauth/connections/grant-1');
  } finally {
    list.mockRestore();
    revoke.mockRestore();
    confirm.mockRestore();
  }
});
