import { expect, test } from '@playwright/test';

test('Demo category chat never sends history or messages to the backend', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const origin = new URL(baseURL!).origin;
  const user = { id: 'demo-chat', name: 'Demo User', email: 'demo@example.test' };
  const chatCalls: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/demo' && method === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-chat-test', user } });
    }
    if (url.pathname === '/api/auth/me' && method === 'GET') return route.fulfill({ json: user });
    if (/^\/api\/(chats\/(category|finances)|ai\/specialist\/category)(?:\/|$)/.test(url.pathname)) {
      chatCalls.push(method + ' ' + url.pathname);
    }
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  const chatButton = page.getByRole('button', { name: 'Open chat' });
  await expect(chatButton).toBeVisible();
  const nav = page.getByRole('navigation').first();
  await nav.getByRole('button', { name: /^Finances/ }).click();
  await expect(page.getByRole('heading', { name: 'Financial Goals' })).toBeVisible();
  await expect(chatButton).toBeVisible();
  expect.soft(chatCalls).toEqual([]);

  await chatButton.click();
  const input = page.getByRole('textbox', { name: 'Ask me anything...' });
  await input.fill('How should I build my emergency fund?');
  await input.press('Enter');
  await expect.soft(page.getByText(/Demo reply: Try picking a monthly savings target/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('How should I build my emergency fund?', { exact: true }).filter({ visible: true })).toBeVisible();
  expect(chatCalls).toEqual([]);
});
