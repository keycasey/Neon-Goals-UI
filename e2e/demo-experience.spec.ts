import { expect, test } from '@playwright/test';

test('Demo entry shows honest account info and a coherent launch across Goals and Workroom', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const user = { id: 'demo-experience', email: 'demo@example.test', name: 'Demo User' };
  const authPosts: string[] = [];
  const workspaceCalls: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/demo' && method === 'POST') {
      authPosts.push(method);
      return route.fulfill({ status: 201, json: { access_token: 'demo-test-token', user } });
    }
    if (url.pathname === '/api/auth/me' && method === 'GET') return route.fulfill({ json: user });
    if (/^\/api\/(goals|wishlist|todos|decision-requests|workroom)(?:\/|$)/.test(url.pathname)) {
      workspaceCalls.push(method + ' ' + url.pathname);
    }
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  expect(authPosts).toEqual(['POST']);

  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Demo User' })).toBeVisible();
  await expect.soft(page.getByText('Day Streak', { exact: true })).toHaveCount(0);
  await expect.soft(page.getByText('85%', { exact: true })).toHaveCount(0);
  await expect.soft(page.getByText('Active Goals', { exact: true })).toHaveCount(0);
  await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
  await page.keyboard.press('Escape');

  const launch = 'Launch Side Project';
  await expect(page.getByRole('button', { name: new RegExp(launch) }).first()).toBeVisible();
  const decisions = page.getByRole('region', { name: 'Decisions for you' });
  await expect.soft(decisions.getByText('Neon · Launch Side Project · Needs your decision')).toBeVisible({ timeout: 2000 });
  await decisions.getByRole('button', { name: 'Review decision', exact: true }).click();
  const review = page.getByRole('dialog');
  await review.getByRole('link', { name: 'Build the landing page' }).click();

  await expect.soft(page.getByRole('heading', { name: launch, exact: true })).toBeVisible({ timeout: 2000 });
  const landing = page.getByRole('article', { name: 'Build the landing page' });
  await expect(landing).toBeFocused();
  await landing.getByRole('link', { name: /What should the first launch include.*Needs your decision/ }).click();
  await review.getByRole('radio', { name: 'Landing page only', exact: true }).check();
  await review.getByRole('button', { name: 'Record decision' }).click();
  await expect(review.getByText('Saved choice: Landing page only')).toBeVisible();
  await review.getByRole('button', { name: 'Close review' }).click();
  await page.getByRole('link', { name: 'View Workroom' }).click();

  const ready = page.getByRole('region', { name: 'Ready' });
  await expect(ready.getByRole('article', { name: 'Prepare the launch checklist' })).toBeVisible();
  await expect(ready.getByRole('article', { name: 'Build the landing page' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Waiting' }).getByText('Verify the preview URL')).toBeVisible();
  await expect(page.getByText('13 / 40 pts · 33%')).toBeVisible();
  await landing.getByRole('link', { name: /What should the first launch include.*Answered/ }).click({ timeout: 3000 });
  await expect(review.getByText('Saved choice: Landing page only')).toBeVisible();
  expect(workspaceCalls).toEqual([]);
});

test('Demo shows sample financial goals without fetching account data or projections', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const user = { id: 'demo-finance', email: 'demo@example.test', name: 'Demo User' };
  const financeCalls: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/demo' && method === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-test-token', user } });
    }
    if (url.pathname === '/api/auth/me' && method === 'GET') return route.fulfill({ json: user });
    if (/^\/api\/(plaid|projections|manual-financial-accounts|manual-cashflows)(?:\/|$)/.test(url.pathname)) {
      financeCalls.push(method + ' ' + url.pathname);
    }
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  const navigation = page.getByRole('navigation').first();
  await navigation.getByRole('button', { name: /^All Goals/ }).click();
  await expect(page.getByRole('heading', { name: 'All Goals', exact: true })).toBeVisible();
  await navigation.getByRole('button', { name: /^Finances/ }).click();
  await expect(page.getByRole('heading', { name: 'Financial Goals', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText('Emergency Fund', { exact: true }).first()).toBeVisible();
  await expect.soft(page.getByText('Demo shows sample financial goals.', { exact: false })).toBeVisible();
  expect(financeCalls).toEqual([]);
});
