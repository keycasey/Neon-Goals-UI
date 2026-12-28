import { expect, test, type Page } from '@playwright/test';

const user = { id: 'item-test-user', name: 'Item Test', email: 'item@example.test' };
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 });

for (const width of [390, 1600]) {
  test.describe(`${width}px Demo items`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width === 390, isMobile: width === 390 });
    test('nested camera and sibling sample items make no non-auth API requests', async ({ page, baseURL }, testInfo) => {
      const requests: string[] = [];
      const origin = new URL(baseURL!).origin;
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/api/auth/demo' && method === 'POST') {
          return route.fulfill({ status: 201, json: { access_token: 'item-demo-test', user } });
        }
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
        if (url.pathname.startsWith('/api/')) {
          requests.push(`${method} ${url.pathname}`);
          return route.abort();
        }
        return url.origin === origin ? route.continue() : route.abort();
      });
      await page.goto('/login');
      await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
      await expect(heading(page, 'Today')).toBeVisible();
      const goToCategory = async (name: RegExp) => {
        if (width === 390) await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
        await page.getByRole('navigation').getByRole('button', { name }).click();
      };
      await goToCategory(/^All Goals/);
      await page.getByRole('heading', { name: 'Japan Trip 2026', exact: true, level: 3 }).click();
      await page.getByText('Photography Gear', { exact: true }).click();
      await page.getByText('Sony A7 IV Camera', { exact: true }).click();
      await expect(heading(page, 'Sony A7 IV Camera')).toBeVisible();
      // Advance past several possible scrape polling ticks without sleeping.
      await page.clock.install();
      await page.clock.runFor(9100);
      expect(requests).toEqual([]);
      await expect(page.getByText('No sample candidates for this item')).toBeVisible();
      await expect(page.getByText('Live product research is not available in Demo Mode.')).toBeVisible();
      await expect(page.getByText('Sample price')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Refresh search' })).toHaveCount(0);
      await expect(page.getByText(/INITIATING SCRAPE|DECODING RESULTS|Searching\.\.\./i)).toHaveCount(0);
      await page.screenshot({ path: testInfo.outputPath('camera.png'), animations: 'disabled' });

      const nav = page.getByRole('navigation', { name: 'Goal navigation' });
      await nav.getByRole('button', { name: 'Photography Gear', exact: true }).click();
      await page.getByText('Travel Tripod', { exact: true }).click();
      await expect(heading(page, 'Travel Tripod')).toBeVisible();
      await expect(page.getByText('Sample price')).toBeVisible();

      await nav.getByRole('button', { name: 'Goals', exact: true }).click();
      await goToCategory(/^Product Research/);
      const name = 'Sony WH-1000XM5 Headphones';
      await page.getByRole('heading', { name, exact: true, level: 3 }).click();
      await expect(heading(page, name)).toBeVisible();
      await expect(page.getByText('Sample candidates available')).toBeVisible();
      await page.getByRole('button', { name: 'Scan', exact: true }).click();
      await expect(page.getByText('Swipe right on prospects to add them to your shortlist', { exact: true })).toBeVisible();
      expect(requests).toEqual([]);
    });
  });
}

test('signed-in item detail still loads active scrape jobs', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const requests: string[] = [];
  await page.addInitScript(() => localStorage.setItem('auth_token', 'mock-signed-in-item'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname === '/api/goals') {
      const now = new Date().toISOString();
      return route.fulfill({ json: [{
        id: 'signed-in-camera', title: 'Signed-in camera', type: 'item', status: 'active',
        createdAt: now, updatedAt: now,
        itemData: { bestPrice: 100, statusBadge: 'pending_search', retailerName: 'Fixture retailer', candidates: [] },
      }] });
    }
    if (url.pathname === '/api/goals/signed-in-camera/scrape-jobs') requests.push(route.request().method());
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === origin ? route.continue() : route.abort();
  });
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: /^Product Research/ }).click();
  await page.getByRole('heading', { name: 'Signed-in camera', exact: true, level: 3 }).click();
  await expect(heading(page, 'Signed-in camera')).toBeVisible();
  await expect(page.getByText('Search Status', { exact: true })).toBeVisible();
  await expect(page.getByText('Sample price')).toHaveCount(0);
  await expect.poll(() => requests).toContain('GET');
});
