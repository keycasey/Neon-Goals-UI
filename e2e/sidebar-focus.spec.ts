import { test, expect } from '@playwright/test';

test('closed mobile menu skips keyboard focus and opens again', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const user = { id: 'demo', name: 'Demo User', email: 'demo@example.test' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/demo') return route.fulfill({ json: { access_token: 'fixture', user } });
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
  for (let round = 0; round < 2; round++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('aside'))).toBe(false);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await toggle.click();
    await expect(page.getByRole('navigation').getByText('Todos')).toBeInViewport();
    await page.getByRole('button', { name: 'Close menu' }).click();
  }
});
