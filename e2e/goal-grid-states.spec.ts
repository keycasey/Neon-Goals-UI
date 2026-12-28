import { expect, test } from '@playwright/test';

for (const scenario of ['empty', 'other category', 'filtered']) {
  test('goal grid distinguishes loading, retry and ' + scenario, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await page.addInitScript(() => {
      localStorage.setItem('auth_token', 'fixture');
      localStorage.setItem('goals-view-storage', JSON.stringify({
        version: 2, state: { activeCategory: 'actions', isChatMinimized: true, viewMode: 'card' },
      }));
    });
    const saved = { id: 'journal', title: 'Ship photo journal', type: 'action', status: 'completed',
      createdAt: '2026-12-01', updatedAt: '2026-12-12', actionData: { tasks: [] } };
    const goals = scenario === 'empty' ? [] : scenario === 'other category'
      ? [{ ...saved, type: 'finance', status: 'active' }]
      : [saved, { ...saved, id: 'ceramics', title: 'Learn ceramics', status: 'archived' }];
    const requests: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner', email: 'owner@example.test' } });
      if (url.pathname.startsWith('/api/goals')) {
        requests.push(request.method());
        if (requests.length === 1) {
          await gate;
          return route.fulfill({ status: 503, json: { message: 'Temporarily unavailable' } });
        }
        return route.fulfill({ json: goals });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const main = page.getByRole('main');
    await expect(main.getByText('Loading goals…')).toBeVisible();
    await expect(main.getByText('No goals yet')).toHaveCount(0);
    release();
    await expect(main.getByRole('alert')).toContainText('Could not load goals');
    await main.getByRole('button', { name: 'Retry' }).click();
    if (scenario === 'filtered') {
      await expect(main.getByText(/Switch to Kanban.*Show archived/)).toBeVisible();
      await main.getByRole('button', { name: 'Kanban view' }).click();
      await expect(main.getByText(saved.title)).toBeVisible();
      await expect(main.getByText('Learn ceramics')).toHaveCount(0);
      await main.getByRole('button', { name: 'Show archived' }).click();
      await expect(main.getByText('Learn ceramics')).toBeVisible();
    } else {
      await expect(main.getByText(scenario === 'empty' ? 'No goals yet' : 'No goals in this category')).toBeVisible();
    }
    await expect(main.getByRole('alert')).toHaveCount(0);
    expect(requests).toEqual(['GET', 'GET']);
  });
}
