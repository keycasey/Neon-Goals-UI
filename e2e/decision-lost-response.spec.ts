import { expect, test } from '@playwright/test';

for (const outcome of ['answered', 'pending', 'unavailable']) {
  test('lost decision response: ' + outcome, async ({ page, baseURL }) => {
    const pending = {
      id: 'calendar', goalId: 'event', version: 1, status: 'pending', answer: null, supersededById: null,
      requester: { workerId: 'design', displayName: 'Design', portraitUrl: null },
      prompt: 'Choose the opening view', reason: 'Layout depends on it.',
      options: [{ id: 'week', label: 'Week view' }, { id: 'month', label: 'Month view' }],
      affectedWork: [], createdAt: new Date().toISOString(),
    };
    const answered = { ...pending, version: 2, status: 'answered',
      answer: { optionId: 'week', answeredAt: new Date().toISOString() } };
    const posts: unknown[] = [];
    let reads = 0;
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    await page.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      if (!path.startsWith('/api/')) {
        return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      }
      if (path === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
      if (path === '/api/decision-requests/calendar/answer' && req.method() === 'POST') {
        posts.push(req.postDataJSON());
        return posts.length === 1 ? route.abort('failed') : route.fulfill({ json: answered });
      }
      const current = posts.length > 1 || (posts.length === 1 && outcome !== 'pending') ? answered : pending;
      if (path === '/api/decision-requests') return route.fulfill({ json: [current] });
      if (path === '/api/decision-requests/calendar') {
        reads++;
        if (outcome === 'unavailable' && reads === 2) return route.abort('failed');
        return route.fulfill({ json: current });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/?decision=calendar');
    const dialog = page.getByRole('dialog');
    const select = dialog.getByRole('radio', { name: 'Week view' });
    const save = dialog.getByRole('button', { name: 'Record decision' });
    await select.check();
    await save.click();
    await expect.poll(() => reads).toBe(2);
    expect(posts).toHaveLength(1);
    if (outcome === 'unavailable') {
      await expect(dialog.getByRole('alert')).toContainText('Could not load');
      await expect(save).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Retry' }).click();
    }
    if (outcome === 'pending') {
      await expect(dialog.getByText(/still pending/)).toBeVisible();
      await expect(select).toBeChecked();
      await save.click();
      await expect.poll(() => posts.length).toBe(2);
      expect(posts[1]).toEqual(posts[0]);
    }
    await expect(dialog.getByText('Saved choice: Week view')).toBeVisible();
    await expect(save).toHaveCount(0);
    await expect(dialog.getByText(/Could not confirm/)).toHaveCount(0);
    expect(posts).toHaveLength(outcome === 'pending' ? 2 : 1);
  });
}
