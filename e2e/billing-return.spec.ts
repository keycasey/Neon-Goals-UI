import { expect, test } from '@playwright/test';

for (const plan of ['free', 'power'] as const) {
  test(`checkout return uses the actual ${plan} plan without claiming an upgrade`, async ({ page, baseURL }) => {
    const paid = plan === 'power';
    const billing: string[] = [];
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/api/')) {
        return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      }
      if (url.pathname.startsWith('/api/billing/')) billing.push(request.method() + ' ' + url.pathname);
      if (url.pathname === '/api/auth/me') {
        return route.fulfill({ json: { id: 'owner', name: 'Owner', email: 'owner@example.test' } });
      }
      if (url.pathname === '/api/billing/entitlements') {
        return route.fulfill({ json: {
          plan, subscriptionStatus: paid ? 'active' : 'free',
          entitlements: { monthlyMessageLimit: 100, modelsAllowed: [], apiAccess: paid, openClawAccess: paid },
          usage: { messagesUsed: 0, emailAlertsUsed: 0, smsAlertsUsed: 0 },
        } });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/settings?tab=billing&checkout=success');
    await expect(page).toHaveURL('/settings?tab=billing');
    const disabled = page.getByText(/Billing is not enabled/);
    await expect(disabled.or(page.getByRole('heading', { name: 'Current Plan' }))).toBeVisible();
    const off = await disabled.isVisible();
    if (off) {
      await expect(page.getByRole('button', { name: /Upgrade to|Manage Billing/ })).toHaveCount(0);
    } else {
      await expect(page.getByRole('button', { name: paid ? 'Manage Billing' : 'Upgrade to Pro', exact: true })).toBeVisible();
    }
    await expect(page.getByText(/Subscription activated/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Developer', exact: true }).click();
    if (off) await expect(page.getByText(/API key setup is unavailable/)).toBeVisible();
    else if (paid) await expect(page.getByText(/Team access requires separate approval/)).toBeVisible();
    else await expect(page.getByRole('button', { name: 'Upgrade to Unlock' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Configure OpenClaw|Generate API Key/ })).toHaveCount(0);
    expect(billing).toEqual(off ? [] : ['GET /api/billing/entitlements']);
  });
}
