import { expect, test, type Page } from '@playwright/test';

const profile = { id: 'settings-fixture', name: 'Fixture User', email: 'settings@example.test' };
const model = { id: 'fixture-model', label: 'Fixture model', provider: 'fixture', supportsStreaming: true };
const defaultModel = { ...model, id: 'gpt-5-nano', label: 'Default model' };

function settingsNav(page: Page) {
  return page.locator('nav').filter({ has: page.getByRole('button', { name: 'Appearance', exact: true }) });
}

async function intercept(page: Page, baseURL: string, mode: 'demo' | 'free' | 'pro') {
  const origin = new URL(baseURL).origin;
  const api: string[] = [];
  const patches: unknown[] = [];
  const payments: Array<{ path: string; body: unknown }> = [];
  let demoLogins = 0;
  if (mode !== 'demo') {
    await page.addInitScript(user => {
      localStorage.setItem('auth_token', 'settings-test-token');
      if (!localStorage.getItem('goals-auth-storage')) {
        localStorage.setItem('goals-auth-storage', JSON.stringify({ state: { user, isDemoMode: false }, version: 0 }));
      }
    }, profile);
  }
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (path === '/api/auth/me' && method === 'GET') return route.fulfill({ json: profile });
    if (path === '/api/auth/demo' && mode === 'demo' && method === 'POST') {
      demoLogins++;
      return route.fulfill({ status: 201, json: { access_token: 'settings-demo-token', user: profile } });
    }
    if (!path.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
    api.push(method + ' ' + path);
    if (mode === 'demo') return route.abort();
    if (path === '/api/users/me/settings/options') {
      return route.fulfill({ json: { defaultModelId: defaultModel.id, models: [defaultModel, model] } });
    }
    if (path === '/api/users/me/settings' && method === 'PATCH') {
      const body = request.postDataJSON();
      patches.push(body);
      return route.fulfill({ json: body });
    }
    if (path === '/api/oauth/connections' && method === 'GET') {
      return route.fulfill({ json: [{ id: 'fixture-app', name: 'Fixture connection', scopes: ['goals:read'] }] });
    }
    if (path === '/api/oauth/connections/fixture-app' && method === 'DELETE') {
      return route.fulfill({ json: {} });
    }
    if (path === '/api/billing/entitlements') {
      return route.fulfill({ json: {
        plan: mode, subscriptionStatus: mode === 'pro' ? 'active' : 'free',
        entitlements: { monthlyMessageLimit: 100, modelsAllowed: [], apiAccess: mode === 'pro' },
        usage: { messagesUsed: 0, emailAlertsUsed: 0, smsAlertsUsed: 0 },
      } });
    }
    if (method === 'POST' && ['/api/billing/checkout-session', '/api/billing/customer-portal-session'].includes(path)) {
      payments.push({ path, body: request.postDataJSON() });
      return route.fulfill({ json: { url: origin + '/fixture-payment' } });
    }
    if (method === 'GET') return route.fulfill({ json: [] });
    return route.abort();
  });
  return { api, patches, payments, demoLogins: () => demoLogins };
}

for (const width of [390, 1440]) {
  test.describe('Settings at ' + width + 'px', () => {
    const touch = width === 390;
    test.use({ viewport: { width, height: 920 }, hasTouch: touch });
    const act = (button: ReturnType<Page['getByRole']>) => touch ? button.tap() : button.click();

    test('Demo keeps appearance local and shows no account actions', async ({ page, baseURL }, info) => {
      const { api, demoLogins } = await intercept(page, baseURL!, 'demo');
      await page.goto('/login');
      await act(page.getByRole('button', { name: 'Start with Demo Mode' }));
      await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
      expect(demoLogins()).toBe(1);
      if (touch) await act(page.getByRole('button', { name: 'Toggle sidebar' }));
      await act(page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }));
      await expect(page).toHaveURL(/settings\?tab=billing/);
      const nav = settingsNav(page);
      await expect(page.getByText(/Demo has no subscription/)).toBeVisible();
      await expect(page.getByRole('button', { name: /Upgrade to|Manage Billing/ })).toHaveCount(0);

      await act(nav.getByRole('button', { name: 'Appearance', exact: true }));
      const theme = page.getByRole('button', { name: 'Cyberpunk', exact: true });
      await act(theme);
      await expect(theme).toHaveAttribute('aria-pressed', 'true');
      await page.reload();
      await expect(theme).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(/theme preference stays in this browser/)).toBeVisible();
      await theme.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath('appearance.png'), animations: 'disabled' });

      for (const [tab, notice] of [
        ['Profile', /sample profile/],
        ['AI Chat', /local sample replies/],
        ['Notifications', /does not send reminders/],
        ['Connected Apps', /cannot authorize/],
        ['Developer', /cannot generate API keys/],
        ['Data & Privacy', /no personal account to export or delete/],
        ['Billing', /no subscription or payment details/],
      ] as const) {
        await act(nav.getByRole('button', { name: tab, exact: true }));
        const description = page.getByText(notice);
        await expect(description).toBeVisible();
        await expect(description.locator('..').getByRole('button')).toHaveCount(0);
      }
      await page.goto('/settings?tab=billing&checkout=success');
      await expect(page.getByText(/Demo has no subscription/)).toBeVisible();
      await expect(page).toHaveURL(/settings\?tab=billing$/);
      await expect(page.getByText(/Subscription activated/)).toHaveCount(0);
      await page.getByText(/Demo has no subscription/).scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath('billing.png'), animations: 'disabled' });
      await act(page.getByRole('button', { name: 'Exit Demo to sign in' }));
      await expect(page.getByRole('button', { name: 'Start with Demo Mode' })).toBeVisible();
      expect(api).toEqual([]);
    });

    test('signed-in settings, connected apps, and checkout still use the Service', async ({ page, baseURL }) => {
      const { api, patches, payments } = await intercept(page, baseURL!, 'free');
      await page.goto('/settings?tab=appearance');
      const nav = settingsNav(page);
      await act(page.getByRole('button', { name: 'Cyberpunk', exact: true }));
      await expect.poll(() => patches).toContainEqual({ theme: 'cyberpunk' });
      await act(nav.getByRole('button', { name: 'AI Chat', exact: true }));
      await page.getByRole('combobox').selectOption(model.id);
      await expect.poll(() => patches).toContainEqual({ chatModel: model.id });
      expect(api).toContain('GET /api/users/me/settings/options');

      await act(nav.getByRole('button', { name: 'Connected Apps', exact: true }));
      await expect(page.getByText('Fixture connection')).toBeVisible();
      page.once('dialog', dialog => dialog.accept());
      await act(page.getByRole('button', { name: 'Revoke', exact: true }));
      await expect(page.getByText('No connected apps.')).toBeVisible();
      expect(api).toContain('DELETE /api/oauth/connections/fixture-app');

      await act(nav.getByRole('button', { name: 'Developer', exact: true }));
      await expect(page.getByRole('button', { name: 'Upgrade to Unlock' })).toBeVisible();
      await act(nav.getByRole('button', { name: 'Billing', exact: true }));
      await act(page.getByRole('button', { name: 'Upgrade to Pro', exact: true }));
      await expect(page).toHaveURL(/fixture-payment/);
      expect(payments).toEqual([{ path: '/api/billing/checkout-session', body: expect.objectContaining({ plan: 'pro' }) }]);
    });
  });
}

test('signed-in paid account still opens the billing portal', async ({ page, baseURL }) => {
  const { payments } = await intercept(page, baseURL!, 'pro');
  await page.goto('/settings?tab=billing');
  await page.getByRole('button', { name: 'Manage Billing', exact: true }).click();
  await expect(page).toHaveURL(/fixture-payment/);
  expect(payments).toEqual([{
    path: '/api/billing/customer-portal-session',
    body: { returnUrl: baseURL + '/settings?tab=billing' },
  }]);
});
