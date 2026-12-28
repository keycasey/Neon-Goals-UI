import { expect, test } from '@playwright/test';

const localUi = 'http://127.0.0.1:5279';
const localService = 'http://127.0.0.1:3001';
const password = process.env.NEON_QA_PASSWORD;

test('signed-in owner can record a decision in the disposable Service', async ({ page, request, baseURL }) => {
  test.skip(process.env.NEON_CONNECTED_QA !== '1' || !password, 'Requires the seeded disposable local Service and environment.');
  expect(baseURL).toBe(localUi);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) return url.origin === localService ? route.continue() : route.abort();
    return url.origin === localUi ? route.continue() : route.abort();
  });
  // Authenticate through the real Service; the shared email form also applies
  // signup password rules to login, independent of this decision flow.
  const login = await request.post(`${localService}/api/auth/login`, {
    data: { email: 'neon-qa-owner@example.test', password },
    maxRedirects: 0,
  });
  expect(login.ok(), `Disposable QA login returned HTTP ${login.status()}`).toBe(true);
  const { access_token: token } = await login.json() as { access_token: string };
  expect(Boolean(token)).toBe(true);
  await page.addInitScript(value => localStorage.setItem('auth_token', value), token);
  await page.goto('/?today');
  await expect(page.getByRole("heading", { name: "Decisions for you" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Which homepage direction should we ship?')).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Workroom preview · Sample data')).toHaveCount(0);
  await page.getByText('Which homepage direction should we ship?').locator('xpath=ancestor::article')
    .getByRole('button', { name: 'Review decision' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Editorial' }).check();
  const posted = page.waitForResponse(response =>
    response.url() === `${localService}/api/decision-requests/website-homepage/answer` &&
    response.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Record decision' }).click();
  expect((await posted).status()).toBe(200);
  await expect(dialog.getByText('Decision recorded.', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close review' }).click();
  await page.getByRole('link', { name: 'View Workroom' }).click();
  await expect(page.getByRole('region', { name: 'Ready' }).getByText('Design homepage')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ready' }).getByText('Build homepage')).toBeVisible();
  await expect(page.getByText('18 / 36 pts · 50%')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Ready' }).getByText('Design homepage')).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByText('Decision recorded. Linked work is not marked done.')).toBeVisible();
});
