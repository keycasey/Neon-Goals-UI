import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  for (const category of ['wishlist', 'todos']) {
    test.describe(category + ' at ' + width, () => {
      test.use({ viewport: { width, height: 900 }, hasTouch: width === 390 });
      test('retry restores saved items without losing the draft', async ({ page, baseURL }, info) => {
        const wish = category === 'wishlist';
        const reads: string[] = [];
        const writes: string[] = [];
        const title = wish ? 'Insulated lunch bag' : 'Renew library card';
        await page.addInitScript(activeCategory => {
          localStorage.setItem('auth_token', 'fixture');
          localStorage.setItem('goals-view-storage', JSON.stringify({
            version: 2, state: { activeCategory, isChatMinimized: true },
          }));
        }, category);
        await page.route('**/*', async route => {
          const request = route.request();
          const url = new URL(request.url());
          if (!url.pathname.startsWith('/api/')) {
            return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
          }
          if (request.method() !== 'GET') {
            writes.push(request.method() + ' ' + url.pathname);
            return route.abort();
          }
          if (url.pathname === '/api/auth/me') {
            return route.fulfill({ json: { id: 'owner', name: 'Owner', email: 'owner@example.test' } });
          }
          if (['/api/todos', '/api/wishlist'].includes(url.pathname)) reads.push(url.pathname);
          if (url.pathname !== '/api/' + category) return route.fulfill({ json: [] });
          if (reads.filter(path => path === url.pathname).length === 1) {
            return route.fulfill({ status: 429, json: { message: 'Too many requests' } });
          }
          const now = new Date().toISOString();
          return route.fulfill({ json: [{
            id: 'saved', title, createdAt: now, updatedAt: now,
            ...(wish ? { stage: 'idea', priority: 'interested', currency: 'USD' } : { status: 'active' }),
          }] });
        });
        await page.goto('/');
        const input = page.getByLabel(wish ? 'Wishlist item' : 'New todo', { exact: true });
        await input.fill('Keep this draft');
        await page.waitForLoadState('networkidle');
        const main = page.getByRole('main');
        await page.screenshot({ path: info.outputPath('failed-read.png') });
        const retry = main.getByRole('button', { name: 'Retry', exact: true });
        await expect(retry).toBeVisible({ timeout: 2500 });
        await expect(main.getByRole('alert')).toContainText(/failed to load|could not load/i);
        await expect(main).not.toContainText('Nothing nagging at you.');
        await expect(main.getByRole('button', { name: 'New tires' })).toHaveCount(0);
        if (width === 390) await retry.tap();
        else await retry.click();
        await expect(main.getByText(title, { exact: true })).toBeVisible();
        await expect(input).toHaveValue('Keep this draft');
        await expect(retry).toHaveCount(0);
        expect(reads.sort()).toEqual(['/api/todos', '/api/wishlist', '/api/' + category].sort());
        expect(writes).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        await page.screenshot({ path: info.outputPath('restored.png') });
      });
    });
  }
}
