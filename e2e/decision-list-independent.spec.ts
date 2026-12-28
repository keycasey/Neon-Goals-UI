import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('linked decision survives a rate-limited list at ' + width, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 });
    const record = {
      id: 'calendar', goalId: 'event', version: 2, status: 'answered', supersededById: null,
      requester: { workerId: 'design', displayName: 'Design', portraitUrl: null },
      prompt: 'Choose the opening view', reason: 'Layout depends on it.',
      options: [{ id: 'week', label: 'Week view' }, { id: 'month', label: 'Month view' }],
      affectedWork: [], createdAt: new Date().toISOString(),
      answer: { optionId: 'week', answeredAt: new Date().toISOString() },
    };
    let lists = 0;
    let reads = 0;
    const writes: string[] = [];
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    await page.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      if (!url.pathname.startsWith('/api/')) return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204 });
      if (req.method() !== 'GET') writes.push(req.method());
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
      if (url.pathname === '/api/decision-requests') return ++lists === 1
        ? route.fulfill({ status: 429, json: { message: 'Try later' } }) : route.fulfill({ json: [record] });
      if (url.pathname === '/api/decision-requests/calendar') {
        reads++;
        return route.fulfill({ json: record });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/?decision=calendar');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Saved choice: Week view')).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByRole('button', { name: 'Record decision' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('alert').filter({ hasText: 'Could not load decisions' }).getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText('Could not load decisions.')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: record.prompt })).toHaveCount(1);
    await expect(dialog).toHaveCount(0);
    expect([lists, reads]).toEqual([2, 1]);
    expect(writes).toEqual([]);
  });
}
