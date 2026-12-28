import { expect, test, type Page } from '@playwright/test';

async function enterDemo(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const user = { id: 'demo-controls', name: 'Demo User', email: 'demo@example.test' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/demo' && route.request().method() === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-controls-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
}

for (const width of [390, 1440]) {
  test(`fullscreen chat closes and allows category switching at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await enterDemo(page, baseURL!);
    const selectCategory = async (name: 'Finances' | 'Actions') => {
      if (width === 390) await page.getByRole('button', { name: 'Toggle sidebar' }).click();
      await page.getByRole('navigation').getByRole('button', { name: new RegExp('^' + name) }).click();
    };
    const open = page.getByRole('button', { name: 'Open chat', exact: true });
    const close = page.getByRole('button', { name: 'Close chat', exact: true });
    const composer = page.getByRole('textbox', { name: 'Ask me anything...' });
    await selectCategory('Finances');
    await expect(page.getByRole('heading', { name: 'Financial Goals' })).toBeVisible();
    await open.click();
    await expect(composer).toBeVisible();
    await expect.soft(page.locator('button:visible').filter({ has: page.locator('svg.lucide-minimize-2') })).toHaveCount(0);
    await expect(close).toBeVisible();
    await composer.fill('Plan a sample emergency fund');
    await composer.press('Enter');
    await expect(page.getByText(/Demo reply: Try picking a monthly savings target/).filter({ visible: true })).toBeVisible();
    await close.click();
    await expect(composer).toBeHidden();
    await selectCategory('Actions');
    await expect(page.getByRole('heading', { name: 'Action Goals' })).toBeVisible();
    await selectCategory('Finances');
    await open.click();
    await expect(page.getByText('Plan a sample emergency fund', { exact: true }).filter({ visible: true })).toBeVisible();
  });
}

test('desktop chat keeps its labeled minimize and reopen controls', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await enterDemo(page, baseURL!);
  const composer = page.getByRole('textbox', { name: 'Ask me anything...' });
  const minimize = page.getByRole('button', { name: 'Minimize chat', exact: true });
  await expect(composer).toBeVisible();
  await expect(minimize).toBeVisible();
  await minimize.click();
  await expect(composer).toBeHidden();
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  await expect(composer).toBeVisible();
  await expect(minimize).toBeVisible();
});
