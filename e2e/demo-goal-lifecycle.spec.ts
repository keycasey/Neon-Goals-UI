import { expect, test } from '@playwright/test';

const user = { id: 'demo-lifecycle', name: 'Demo Lifecycle', email: 'lifecycle@example.test' };

for (const { width, mode } of [
  { width: 390, mode: 'Card' },
  { width: 390, mode: 'Kanban' },
  { width: 1600, mode: 'Card' },
  { width: 1600, mode: 'List' },
  { width: 1600, mode: 'Kanban' },
]) {
  const touch = width === 390;
  test.describe(`${width}px ${mode}`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });

    test('archives and deletes sample goals without an API request', async ({ page, baseURL }, info) => {
      test.setTimeout(100_000);
      const nonAuth: string[] = [];
      const origin = new URL(baseURL!).origin;
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/api/auth/demo' && method === 'POST') {
          return route.fulfill({ status: 201, json: { access_token: 'demo-lifecycle-fixture', user } });
        }
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
        if (url.pathname.startsWith('/api/')) nonAuth.push(`${method} ${url.pathname}`);
        return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
      });

      await page.goto('/login');
      await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
      await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15000 });
      if (touch) await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
      await page.getByRole('navigation').getByRole('button', { name: /^Actions/ }).click();
      await page.getByRole('button', { name: `${mode} view`, exact: true }).filter({ visible: true }).last().click();

      const heading = (name: string) => page.getByRole('heading', { name, exact: true, level: 3 });
      const card = (name: string) => page.locator('.glass-card').filter({ has: heading(name) });
      const archived = 'Learn Japanese';
      const deleted = 'Launch Side Project';
      const unaffected = 'Read 10 Books in 12 Weeks';
      const toggle = page.getByRole('button', { name: 'Show archived', exact: true });
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      for (const [title, action] of [[archived, 'Archive'], [deleted, 'Delete']]) {
        const button = card(title).getByRole('button', { name: action, exact: true });
        if (touch) await button.tap();
        else await button.click();
      }
      await expect.soft(heading(archived)).toHaveCount(0);
      await expect.soft(heading(deleted)).toHaveCount(0);
      expect(nonAuth).toEqual([]);
      await expect(heading(unaffected)).toBeVisible();

      await toggle.click();
      if (mode === 'Kanban') {
        const lanes = page.getByRole('region', { name: 'Goal Kanban' });
        await expect(lanes.getByRole('region', { name: 'Archived', exact: true }).getByRole('heading', { name: archived })).toBeVisible();
        await expect(lanes.getByRole('region', { name: 'Active', exact: true }).getByRole('heading', { name: unaffected })).toBeVisible();
      } else {
        await expect(heading(archived)).toBeVisible();
        await expect(card(archived).getByRole('button', { name: 'Archive', exact: true })).toHaveCount(0);
      }
      await expect(heading(deleted)).toHaveCount(0);
      await expect(heading(unaffected)).toBeVisible();
      await page.screenshot({ path: info.outputPath('show-archived.png'), animations: 'disabled' });
      await toggle.click();
      await expect(heading(archived)).toHaveCount(0);
      await expect(heading(deleted)).toHaveCount(0);
      expect(nonAuth).toEqual([]);
    });
  });
}
