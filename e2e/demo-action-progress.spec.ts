import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'America/Denver', locale: 'en-US', viewport: { width: 1440, height: 1000 } });

test('Demo Action Goal progress agrees across Cards, List, Kanban and detail', async ({ page, baseURL }, testInfo) => {
  const origin = new URL(baseURL!).origin;
  const user = { id: 'demo-progress', name: 'Demo User', email: 'demo@example.test' };
  const authRequests: string[] = [];
  const otherApiRequests: string[] = [];
  await page.clock.setFixedTime(new Date('2026-12-27T19:00:00Z'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/demo' && route.request().method() === 'POST') {
      authRequests.push('POST /api/auth/demo');
      return route.fulfill({ status: 201, json: { access_token: 'demo-progress-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname.startsWith('/api/')) otherApiRequests.push(url.pathname);
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });

  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  expect(authRequests).toEqual(['POST /api/auth/demo']);
  await page.getByRole('navigation').getByRole('button', { name: /^Actions/ }).click();
  await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();

  const goal = (title: string) => page.locator('.glass-card').filter({
    has: page.getByRole('heading', { name: title, exact: true, level: 3 }),
  });
  const firstThree = [
    ['Build Morning Exercise Routine', '67%'],
    ['Learn Japanese', '40%'],
    ['Launch Side Project', '25%'],
  ] as const;
  const viewButton = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
  const visibleText = (title: string, text: string) => goal(title).getByText(text, { exact: true }).filter({ visible: true });
  const screenshot = (name: string) => page.screenshot({ path: testInfo.outputPath(name), animations: 'disabled', timeout: 5000 });

  await viewButton('Card view').click();
  for (const [title, progress] of firstThree) await expect(visibleText(title, progress)).toBeVisible();
  await screenshot('cards.png');
  await viewButton('List view').click();
  await screenshot('list.png');
  for (const [title, progress] of firstThree) await expect(visibleText(title, progress)).toBeVisible();

  const reading = 'Read 10 Books in 12 Weeks';
  await expect(visibleText(reading, '80%')).toBeVisible();
  await expect(visibleText(reading, '12/26/2026')).toBeVisible();
  await viewButton('Card view').click();
  await expect(visibleText(reading, '80%')).toBeVisible();
  await expect(visibleText(reading, 'Updated 12/26/2026')).toBeVisible();
  await viewButton('Kanban view').click();
  const kanban = page.getByRole('region', { name: 'Goal Kanban' });
  await expect(kanban).toBeVisible();
  for (const [title, progress] of [...firstThree, [reading, '80%']]) {
    await expect(kanban.locator('.glass-card').filter({
      has: page.getByRole('heading', { name: title, exact: true, level: 3 }),
    }).getByText(progress, { exact: true })).toBeVisible();
  }
  await screenshot('kanban.png');
  await kanban.getByRole('heading', { name: reading, exact: true }).click();
  await expect(page.getByRole('heading', { name: reading, exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText('80%', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('10 tasks • 0 subgoals')).toBeVisible();
  await expect(page.getByText('8/10', { exact: true })).toBeVisible();
  await screenshot('detail.png');
  expect(otherApiRequests).toEqual([]);
});
