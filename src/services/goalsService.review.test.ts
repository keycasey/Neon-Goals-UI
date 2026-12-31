import { expect, it, vi } from 'vitest';
import { apiClient } from './apiClient';
import { goalsService } from './goalsService';

it('shows the review status as active in Neon lists and detail without mutating the wire response', async () => {
  const raw = { id: 'review', type: 'action', title: 'Review', status: 'ready_to_review' };
  const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce([raw]).mockResolvedValueOnce(raw);
  try {
    expect(await goalsService.getAll({ status: 'active' })).toMatchObject([{ id: raw.id, status: 'active' }]);
    expect(await goalsService.getOne(raw.id)).toMatchObject({ id: raw.id, status: 'active' });
    expect(raw.status).toBe('ready_to_review');
  } finally {
    get.mockRestore();
  }
});
