import { test, expect } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`personal Backlog: confirm status before moving at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes: unknown[] = [];
    const goal = {
      id: 'journal', type: 'action', status: 'backlog', title: 'Make a journal', description: 'Print two copies',
      createdAt: '2026-11-01', updatedAt: '2026-11-03',
      actionData: { completionPercentage: 25, tasks: [0, 1, 2, 3].map(n => ({
        id: String(n), title: 'Task ' + n, completed: n === 0, scheduledFor: new Date().toISOString(),
      })) },
    };
    await page.addInitScript(() => {
      localStorage.setItem('auth_token', 'fixture');
      localStorage.setItem('goals-view-storage', JSON.stringify({
        state: { viewMode: 'kanban', activeCategory: 'actions', isChatMinimized: true }, version: 2,
      }));
    });
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/api/')) {
        return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      }
      if (request.method() !== 'GET') {
        writes.push([request.method(), url.pathname, request.postDataJSON()]);
        if (url.pathname !== '/api/goals/journal') return route.abort();
        if (writes.length === 1) return route.fulfill({ status: 409, json: { message: 'Conflict' } });
        goal.status = request.postDataJSON().status;
        return route.fulfill({ json: goal });
      }
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner', email: 'owner@example.test' } });
      return route.fulfill({ json: url.pathname === '/api/goals' ? [goal] : [] });
    });
    await page.goto('/');
    const lane = (name: string) => page.getByRole('region', { name, exact: true });
    const move = lane('Backlog').getByRole('button', { name: 'Make active: Make a journal' });
    await expect(lane('Backlog')).toContainText('25%');
    await move.click();
    await expect(lane('Backlog').getByRole('alert')).toBeVisible();
    await expect(lane('Active')).not.toContainText(goal.title);
    await move.click();
    await expect(lane('Active')).toContainText('25%');
    await page.reload();
    await lane('Active').getByRole('button', { name: 'Move to Backlog: Make a journal' }).click();
    await expect(lane('Backlog')).toContainText('25%');
    await page.goto('/?today');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText(goal.title);
    expect(writes).toEqual(['active', 'active', 'backlog'].map(status => ['PATCH', '/api/goals/journal', { status }]));
  });
}
