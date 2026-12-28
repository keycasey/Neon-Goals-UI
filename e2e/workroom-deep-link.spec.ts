import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`Workroom keeps the linked item during profile loading at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const worker = 'workroom_frontend_release_validation_omarchy_20261227';
    const title = 'Verify NeonGoalsWorkroomConnectedDecisionNotificationDeliveryConsistencyRegression';
    const path = '/workroom?item=linked';
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    let release!: () => void;
    const profile = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/**', async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/api/auth/me') {
        await profile;
        return route.fulfill({ json: { id: 'owner', name: 'Owner', email: 'owner@example.test' } });
      }
      if (pathname === '/api/workroom/board') return route.fulfill({ json: {
        workers: [{ workerId: worker, displayName: worker, capacityPoints: 20, assignedUnfinishedPoints: 5 }],
        items: [{ id: 'linked', goalId: 'goal', title, assignedWorkerId: worker, points: 5,
          status: 'ready', decisionRequestIds: [] }],
      } });
      return route.fulfill({ json: [] });
    });
    const requested = page.waitForRequest('**/api/auth/me');
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested;
    release();
    const item = page.getByRole('article', { name: title });
    await expect(item).toBeFocused();
    await expect(page).toHaveURL(path);
    const filter = page.getByRole('button', { name: worker });
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    expect(await item.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const session of ['missing', 'rejected']) {
  test(`Workroom redirects a ${session} session without requesting the board`, async ({ page }) => {
    if (session === 'rejected') await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    let boardRequests = 0;
    await page.route('**/api/**', route => {
      if (route.request().url().endsWith('/workroom/board')) boardRequests++;
      return route.fulfill({ status: 401, json: { message: 'Unauthorized' } });
    });
    await page.goto('/workroom?item=linked');
    await expect(page.getByRole('button', { name: 'Start with Demo Mode' })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    expect(boardRequests).toBe(0);
  });
}
