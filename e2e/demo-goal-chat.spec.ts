import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 1000 } });

async function enterDemo(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const requests: string[] = [];
  const user = { id: 'demo-goal-chat', name: 'Demo User', email: 'demo@example.test' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/demo' && method === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-goal-chat-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname.startsWith('/api/')) requests.push(method + ' ' + url.pathname);
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return requests;
}

test('Demo goal detail sends and resends locally with independent goal histories', async ({ page, baseURL }) => {
  const requests = await enterDemo(page, baseURL!);
  const composer = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
  const openChat = page.getByRole('button', { name: 'Open chat', exact: true });
  const openGoal = async (title: string) => {
    await page.getByRole('heading', { level: 3, name: title, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    if (!(await composer.isVisible())) await openChat.click();
    await expect(composer).toBeVisible();
  };
  const send = async (message: string) => {
    await composer.fill(message);
    await composer.press('Enter');
  };
  const visible = (text: string | RegExp) => page.getByText(text, { exact: true }).filter({ visible: true });
  const readPrompt = 'Help me finish the reading challenge';
  const languagePrompt = 'How should I practice Japanese today?';
  const actions = page.getByRole('navigation').getByRole('button', { name: /^Actions/ });
  await actions.click();
  await openGoal('Read 10 Books in 12 Weeks');
  await send(readPrompt);
  await expect(visible(readPrompt)).toHaveCount(1);
  // Wait for either a local reply or the existing blocked-network fallback, so
  // the baseline records its attempted requests before the assertion.
  await expect(composer).toBeEnabled();
  expect.soft(requests).toEqual([]);
  await expect(visible(/^Demo reply:/)).toHaveCount(1);
  await expect(page.getByTitle('Stop generating').filter({ visible: true })).toHaveCount(0);
  await send(readPrompt);
  await expect(visible(readPrompt)).toHaveCount(2);
  await expect(visible(/^Demo reply:/)).toHaveCount(2);

  await page.getByRole('button', { name: 'Close chat', exact: true }).click();
  await expect(composer).toBeHidden();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();
  await openGoal('Learn Japanese');
  await expect(visible(readPrompt)).toHaveCount(0);
  await expect(visible(/^Demo reply:/)).toHaveCount(0);
  await send(languagePrompt);
  await expect(visible(languagePrompt)).toHaveCount(1);
  await expect(visible(/^Demo reply:/)).toHaveCount(1);
  await page.getByRole('button', { name: 'Close chat', exact: true }).click();
  await expect(composer).toBeHidden();
  await page.goBack();
  await openGoal('Read 10 Books in 12 Weeks');
  await expect(visible(readPrompt)).toHaveCount(2);
  await expect(visible(languagePrompt)).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('Demo overview displays one visible user bubble and reply, including after reopen', async ({ page, baseURL }) => {
  const requests = await enterDemo(page, baseURL!);
  await page.getByRole('button', { name: 'Kanban', exact: true }).click();
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  const composer = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
  const prompt = 'Pick a next step for the overview';
  await composer.fill(prompt);
  await composer.press('Enter');
  const messages = page.getByText(prompt, { exact: true }).filter({ visible: true });
  const replies = page.getByText(/^Demo reply: Pick one sample goal/).filter({ visible: true });
  for (const bubbles of [messages, replies]) await expect(bubbles).toHaveCount(1);
  await page.getByRole('button', { name: 'Close chat', exact: true }).click();
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  for (const bubbles of [messages, replies]) await expect(bubbles).toHaveCount(1);
  expect(requests).toEqual([]);
});
