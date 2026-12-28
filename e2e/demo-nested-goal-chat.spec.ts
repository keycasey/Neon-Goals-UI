import { expect, test, type Page } from '@playwright/test';

const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 });
const navigation = (page: Page) => page.getByRole('navigation', { name: 'Goal navigation' });
const visibleText = (page: Page, content: string) => page.getByText(content, { exact: true }).filter({ visible: true });

for (const width of [390, 1600]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width === 390, isMobile: width === 390 });
    test('goal chat follows drilldown, breadcrumb return and direct entry', async ({ page, baseURL }, testInfo) => {
      test.setTimeout(90000);
      const requests: string[] = [];
      const user = { id: 'nested-chat-test', name: 'Demo User', email: 'demo@example.test' };
      const origin = new URL(baseURL!).origin;
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/api/auth/demo' && method === 'POST') {
          return route.fulfill({ status: 201, json: { access_token: 'demo-nested-chat', user } });
        }
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
        if (url.pathname.startsWith('/api/')) {
          requests.push(`${method} ${url.pathname}`);
          return route.abort();
        }
        return url.origin === origin ? route.continue() : route.abort();
      });
      const input = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
      const openChat = async (goal: string) => {
        await expect(title(page, goal)).toBeVisible();
        if (width === 390) await page.getByRole('button', { name: 'Open chat', exact: true }).tap();
        await expect(visibleText(page, `Helping with: ${goal}`)).toBeVisible();
      };
      const closeChat = async () => {
        if (width === 390) {
          await page.getByRole('button', { name: 'Close chat', exact: true }).tap();
          await expect(input).toBeHidden();
        }
      };
      const send = async (message: string) => {
        await input.fill(message);
        await input.press('Enter');
        await expect(visibleText(page, message)).toHaveCount(1);
        await expect(page.getByText(/^Demo reply:/).filter({ visible: true })).toHaveCount(1);
      };

      await page.goto('/login');
      await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
      if (width === 390) await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
      await page.getByRole('navigation').getByRole('button', { name: /^All Goals/ }).click();
      await page.getByRole('heading', { name: 'Japan Trip 2026', exact: true, level: 3 }).click();
      await openChat('Japan Trip 2026');
      await send('Find a rail pass');
      if (width === 1600) await input.fill('Parent draft must not move');
      await closeChat();

      await page.getByText('Photography Gear', { exact: true }).click();
      await openChat('Photography Gear');
      await expect(input).toHaveValue('');
      await expect(visibleText(page, 'Find a rail pass')).toHaveCount(0);
      await send('Pack a lightweight tripod');
      await closeChat();

      await page.getByText('Sony A7 IV Camera', { exact: true }).click();
      await openChat('Sony A7 IV Camera');
      await expect(visibleText(page, 'Find a rail pass')).toHaveCount(0);
      await expect(visibleText(page, 'Pack a lightweight tripod')).toHaveCount(0);
      await send('Check the lens mount');
      await page.screenshot({ path: testInfo.outputPath('camera-chat.png'), animations: 'disabled' });
      if (width === 1600) {
        await page.getByRole('button', { name: 'Minimize chat', exact: true }).click();
        await expect(input).toBeHidden();
        await page.getByRole('button', { name: 'Open chat', exact: true }).click();
        await expect(visibleText(page, 'Check the lens mount')).toBeVisible();
      }
      await closeChat();

      await navigation(page).getByRole('button', { name: 'Photography Gear', exact: true }).click();
      await openChat('Photography Gear');
      await expect(visibleText(page, 'Pack a lightweight tripod')).toHaveCount(1);
      await expect(visibleText(page, 'Check the lens mount')).toHaveCount(0);
      await closeChat();
      await navigation(page).getByRole('button', { name: 'Japan Trip 2026', exact: true }).click();
      await openChat('Japan Trip 2026');
      await expect(visibleText(page, 'Find a rail pass')).toHaveCount(1);
      await expect(visibleText(page, 'Pack a lightweight tripod')).toHaveCount(0);
      await expect(visibleText(page, 'Check the lens mount')).toHaveCount(0);

      await page.goto('/goals/item-camera-1');
      await openChat('Sony A7 IV Camera');
      await expect(page).toHaveURL('/goals/item-camera-1');
      await send('Direct camera entry');
      expect(requests).toEqual([]);
    });
  });
}
