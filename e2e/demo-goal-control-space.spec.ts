import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('mobile goal scrolling ends above Back and Chat', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const user = { id: 'goal-controls', name: 'Demo User', email: 'controls@example.test' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/demo') return route.fulfill({ status: 201, json: { access_token: 'controls-test', user } });
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/login');
  await button('Start with Demo Mode').tap();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await button('Toggle sidebar').tap();
  await page.getByRole('navigation').getByRole('button', { name: /^Finances/ }).tap();
  await page.getByRole('heading', { level: 3, name: 'Investment Portfolio' }).tap();
  const history = page.getByRole('list', { name: 'Recorded balances' });
  await expect(history).toBeVisible();
  const bottom = await history.evaluate(el => {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowY === 'auto') return parent.getBoundingClientRect().bottom;
    }
    throw new Error('Missing history scroll region');
  });
  for (const name of ['Go back', 'Open chat']) {
    await expect(button(name)).toBeVisible();
    await expect.poll(async () => (await button(name).boundingBox())?.y).toBeGreaterThanOrEqual(bottom);
  }
});
