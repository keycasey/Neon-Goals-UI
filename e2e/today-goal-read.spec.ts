import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('Today distinguishes unavailable goals from an empty schedule at ' + width, async ({ page, baseURL }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    let release!: () => void;
    const slow = new Promise<void>(resolve => { release = resolve; });
    const calls: string[] = [];
    const now = new Date().toISOString();
    await page.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/api/')) return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
      if (url.pathname === '/api/goals') {
        calls.push(request.method());
        if (calls.length === 1) {
          await slow;
          return route.fulfill({ status: 429, json: { message: 'Too Many Requests' } });
        }
        return route.fulfill({ json: [{
          id: 'journal', type: 'action', title: 'Print a travel journal', description: '', status: 'active',
          createdAt: now, updatedAt: now, actionData: { completionPercentage: 0, tasks: [
            { id: 'paper', title: 'Choose paper stock', completed: false, createdAt: now, scheduledFor: now },
          ] },
        }] });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/?today', { waitUntil: 'domcontentloaded' });
    const main = page.getByRole('main');
    await expect(main.getByText('No decisions yet.')).toBeVisible();
    await page.screenshot({ path: info.outputPath('loading.png') });
    const loading = await main.innerText();
    release();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: info.outputPath('limited.png') });
    const limited = await main.innerText();
    for (const text of [loading, limited]) {
      expect(text).not.toMatch(/Nothing scheduled|No active goals yet|Plan next action/);
      expect(text).toContain('No decisions yet.');
    }
    expect(loading).toContain('Loading goals');
    await expect(main.getByRole('alert')).toContainText('Too many requests');
    expect(calls).toEqual(['GET']);
    await main.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(main.getByText('Choose paper stock', { exact: true })).toBeVisible();
    await expect(main.getByRole('alert')).toHaveCount(0);
    expect(calls).toEqual(['GET', 'GET']);
    await page.screenshot({ path: info.outputPath('restored.png') });
  });
}
