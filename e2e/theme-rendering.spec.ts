import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('signed-in palette follows profile and rolls back failed saves at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let theme = 'cyberpunk';
    await page.addInitScript(() => {
      localStorage.setItem('neon-demo-theme', 'synthwave');
      localStorage.setItem('auth_token', 'theme-fixture');
      localStorage.setItem('goals-auth-storage', JSON.stringify({
        state: { user: { id: 'palette' }, isDemoMode: false }, version: 0,
      }));
    });
    await page.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: {
        id: 'palette', email: 'palette@example.test', name: 'Palette', settings: { theme },
      } });
      if (url.pathname === '/api/users/me/settings' && req.method() === 'PATCH') {
        const next = req.postDataJSON().theme;
        if (next === 'miami-vice') return route.fulfill({ status: 400, json: { message: 'Rejected' } });
        theme = next;
        return route.fulfill({ json: { theme } });
      }
      if (url.pathname === '/api/users/me/settings/options') {
        return route.fulfill({ json: { defaultModelId: 'gpt-5-nano', models: [] } });
      }
      if (url.pathname === '/api/billing/entitlements') {
        return route.fulfill({ json: {
          plan: 'free', subscriptionStatus: 'free',
          entitlements: { monthlyMessageLimit: 100, modelsAllowed: [], apiAccess: false },
          usage: { messagesUsed: 0, emailAlertsUsed: 0, smsAlertsUsed: 0 },
        } });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
      return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort();
    });
    await page.goto('/settings?tab=appearance');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const background = () => page.locator('body').evaluate(el => getComputedStyle(el).backgroundImage);
    await expect(button('Cyberpunk')).toHaveAttribute('aria-pressed', 'true');
    const before = await background();
    await button('Synthwave').click();
    await expect.poll(() => theme).toBe('synthwave');
    await expect.poll(background).not.toBe(before);
    const saved = await background();
    await page.reload();
    await expect(button('Synthwave')).toHaveAttribute('aria-pressed', 'true');
    expect(await background()).toBe(saved);
    await button('Miami Vice').click();
    await expect(page.getByText(/Couldn’t save your settings/)).toBeVisible();
    expect(await background()).toBe(saved);
    await expect(button('Synthwave')).toHaveAttribute('aria-pressed', 'true');
  });
}
