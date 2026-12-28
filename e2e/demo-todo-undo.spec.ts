import { expect, test, type Locator } from '@playwright/test';

for (const width of [390, 1600]) {
  const touch = width === 390;
  test.describe(`${width}px Demo Todo archive`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });

    test('Undo preserves original status and Restore removes obsolete Undo', async ({ page, baseURL }, info) => {
      const click = (control: Locator) => touch ? control.tap() : control.click();
      const origin = new URL(baseURL!).origin;
      const calls: string[] = [];
      let demoLogins = 0;
      const user = { id: 'todo-test', name: 'Demo User', email: 'todo@example.test' };
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/api/auth/demo' && method === 'POST') {
          demoLogins++;
          return route.fulfill({ status: 201, json: { access_token: 'todo-test', user } });
        }
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
        if (url.pathname.startsWith('/api/')) calls.push(`${method} ${url.pathname}`);
        return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
      });

      const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
      const active = page.getByRole('checkbox', { name: 'Mark Dusting complete' });
      const completed = page.getByRole('checkbox', { name: 'Mark Dusting active' });
      const undo = button('Undo');
      await page.goto('/login');
      await click(button('Start with Demo Mode'));
      await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({ timeout: 15000 });
      if (touch) await click(button('Toggle sidebar'));
      await click(page.getByRole('navigation').getByRole('button', { name: /^Todos/ }));

      await click(button('Archive Dusting'));
      await click(undo);
      await expect(active).toBeEnabled();
      await click(active);
      await expect(completed).toBeChecked();
      await click(button('Archive Dusting'));
      await click(undo);
      await expect(completed).toBeChecked();

      await click(button('Archive Dusting'));
      await expect(undo).toBeVisible();
      await click(button(/^Archived/));
      await click(button('Restore Dusting'));
      await expect(active).toBeEnabled();
      await expect(active).not.toBeChecked();
      await page.screenshot({ path: info.outputPath('restored.png'), animations: 'disabled' });
      // On the old bundle this click demonstrates the status regression.
      // Sonner keeps the dismissed toast mounted briefly for its exit animation.
      const obsoleteUndo = page.locator('[data-sonner-toast][data-removed="false"]').getByRole('button', { name: 'Undo', exact: true });
      if (await obsoleteUndo.isVisible()) await click(obsoleteUndo);
      await expect(active).toBeEnabled();
      await expect(undo).toHaveCount(0);
      expect(demoLogins).toBe(1);
      expect(calls).toEqual([]);
    });
  });
}
