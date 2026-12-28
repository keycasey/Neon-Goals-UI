import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 1000 } });

async function enterDemo(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const chatRequests: string[] = [];
  const user = { id: 'demo-overview', name: 'Demo User', email: 'demo@example.test' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/demo' && method === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-overview-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (/^\/api\/(chats|ai)(\/|$)/.test(url.pathname)) chatRequests.push(method + ' ' + url.pathname);
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return chatRequests;
}

test('sidebar Kanban does not fetch unopened Demo overview chat and sends locally', async ({ page, baseURL }) => {
  const requests = await enterDemo(page, baseURL!);
  const composer = page.getByRole('textbox', { name: 'Ask me anything...' });
  await page.getByRole('button', { name: 'Kanban', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'All Goals', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Goal Kanban' })).toBeVisible();
  await expect(composer).toBeHidden();
  expect.soft(requests).toEqual([]);
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  await composer.fill('What should I work on next?');
  await composer.press('Enter');
  await expect(page.getByText(/^Demo reply: Pick one sample goal/).filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close chat', exact: true }).click();
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  await expect(page.getByText('What should I work on next?', { exact: true }).filter({ visible: true })).toBeVisible();
  expect(requests).toEqual([]);
});

test('both Kanban controls retain the goal category; sidebar leaves Todos and Workroom', async ({ page, baseURL }) => {
  await enterDemo(page, baseURL!);
  const category = (name: RegExp) => page.getByRole('navigation').getByRole('button', { name });
  const sidebarKanban = page.getByRole('button', { name: 'Kanban', exact: true });
  const board = page.getByRole('region', { name: 'Goal Kanban' });
  await category(/^Actions/).click();
  await page.getByRole('button', { name: 'Kanban view', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();
  const actionTitles = await board.getByRole('heading', { level: 3 }).allTextContents();
  expect(actionTitles).toContain('Learn Japanese');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(board).toBeHidden();
  await sidebarKanban.click();
  await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();
  await expect(board.getByRole('heading', { level: 3 })).toHaveText(actionTitles);

  await category(/^Todos/).click();
  await expect(board).toBeHidden();
  await sidebarKanban.click();
  await expect(page.getByRole('heading', { name: 'All Goals', exact: true })).toBeVisible();
  await expect(board).toBeVisible();

  await page.goto('/workroom');
  await expect(page.getByRole('heading', { name: 'Launch Side Project', exact: true, level: 1 })).toBeVisible();
  await sidebarKanban.click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'All Goals', exact: true })).toBeVisible();
  await expect(board).toBeVisible();
});
