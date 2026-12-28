import { expect, test } from '@playwright/test';

for (const width of [390, 1600]) {
  const touch = width === 390;
  test.describe(`${width}px finance history`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });

    test('shows proportional balances and net change without a forecast', async ({ page, baseURL }, info) => {
      test.setTimeout(90_000);
      const origin = new URL(baseURL!).origin;
      const nonAuth: string[] = [];
      const user = { id: 'finance-history-fixture', name: 'Demo User', email: 'finance@example.test' };
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/api/auth/demo' && method === 'POST') {
          return route.fulfill({ status: 201, json: { access_token: 'finance-history-fixture', user } });
        }
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
        if (url.pathname.startsWith('/api/')) nonAuth.push(`${method} ${url.pathname}`);
        return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
      });

      await page.goto('/login');
      await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
      await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15000 });
      if (touch) await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
      await page.getByRole('navigation').getByRole('button', { name: /^Finances/ }).click();
      const card = page.getByRole('heading', { name: 'Emergency Fund', exact: true, level: 3 });
      if (touch) await card.tap(); else await card.click();
      await expect(page.getByRole('heading', { name: 'Emergency Fund', exact: true, level: 1 })).toBeVisible();
      const chart = page.getByRole('list', { name: 'Recorded balances' });
      await expect(chart).toBeVisible();
      const rows = chart.getByRole('listitem');
      await expect(rows).toHaveCount(8);
      await expect(rows.first()).toContainText('$5,000');
      await expect(rows.last()).toContainText('$18,500');
      const bars = chart.getByTestId('balance-history-bar');
      await expect(bars).toHaveCount(8);
      const widths = await bars.evaluateAll(elements => elements.map(el => {
        const rect = el.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          trackWidth: el.parentElement!.getBoundingClientRect().width,
          background: getComputedStyle(el).backgroundColor,
        };
      }));
      expect(widths.every(bar => bar.width > 0 && bar.height > 0 && bar.background !== 'rgba(0, 0, 0, 0)')).toBe(true);
      expect(widths.every(bar => Math.abs(bar.trackWidth - widths[0].trackWidth) < 1)).toBe(true);
      expect(widths[0].width / widths[7].width).toBeCloseTo(5000 / 18500, 2);
      await expect(page.getByText('Net change', { exact: true }).locator('..')).toContainText('+$13,500');
      await expect(page.getByText('Growth', { exact: true }).locator('..')).toContainText('+270%');
      await expect(page.getByText('Est. Weeks')).toHaveCount(0);
      await expect(page.getByText('Target date', { exact: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(nonAuth).toEqual([]);
      await chart.locator('..').screenshot({ path: info.outputPath('history.png'), animations: 'disabled' });
    });
  });
}
