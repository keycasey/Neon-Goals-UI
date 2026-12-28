import { expect, test, type Locator, type Page } from '@playwright/test';

async function startDemo(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const user = { id: 'demo-pulse-test', name: 'Demo User', email: 'pulse@example.test' };
  const calls: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/auth/demo' && method === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-pulse-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname.startsWith('/api/')) calls.push(`${method} ${url.pathname}`);
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  const auth = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/demo');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  expect((await auth).status()).toBe(201);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return calls;
}

for (const width of [390, 1440]) {
  const mobile = width === 390;
  test.describe(`${width}px Today goal navigation`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: mobile, isMobile: mobile });

    for (const source of ['sidebar Goal pulse', 'main Today task']) {
      test(`opens on first selection from ${source} and reopens after Back`, async ({ page, baseURL }, info) => {
        const calls = await startDemo(page, baseURL!);
        const click = (locator: Locator) => mobile ? locator.tap() : locator.click();
        const drawer = page.getByRole('button', { name: 'Toggle sidebar', exact: true });
        const backdrop = page.locator('[class~="z-[64]"][class~="lg:hidden"]');
        const heading = page.getByRole('heading', { name: 'Learn Japanese', exact: true, level: 1 });
        const sidebar = page.getByRole('complementary').filter({ has: page.getByText('Goal pulse', { exact: true }) });
        const sidebarGoal = sidebar.getByRole('button', { name: /Learn Japanese/ });
        const task = page.getByRole('checkbox', { name: 'Complete Learn 500 kanji characters', exact: true });
        const mainGoal = task.locator('..').getByRole('button', { name: 'Learn Japanese', exact: true });
        const open = async () => {
          if (source === 'sidebar Goal pulse') {
            if (mobile) {
              await click(drawer);
              await expect(backdrop).toBeVisible();
            }
            await click(sidebarGoal);
          } else {
            await click(mainGoal);
          }
          await expect(heading).toBeVisible();
          if (mobile) await expect(backdrop).toHaveCount(0);
        };

        await open();
        const detailTask = page.getByRole('button', { name: 'Learn 500 kanji characters', exact: true });
        await detailTask.click({ trial: true, timeout: 8000 });
        await page.screenshot({ path: info.outputPath('first-detail.png'), animations: 'disabled' });
        const back = mobile
          ? page.getByRole('navigation', { name: 'Goal navigation' }).getByRole('button', { name: 'Goals', exact: true })
          : page.getByRole('button', { name: 'Return to overview', exact: true });
        await click(back);
        await expect(heading).toHaveCount(0);
        await expect(task).toBeVisible();
        if (mobile) await expect(backdrop).toHaveCount(0);
        else await expect(sidebarGoal).toBeInViewport();
        await open();
        await detailTask.click({ trial: true, timeout: 8000 });
        expect(calls).toEqual([]);
      });
    }
  });
}

test('browser Back from a goal URL returns to Today without stale goal detail', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await startDemo(page, baseURL!);
  await page.getByRole('navigation').getByRole('button', { name: /^Actions/ }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByRole('heading', { name: 'Learn Japanese', exact: true, level: 3 }).click();
  await expect(page).toHaveURL(/\/goals\/action-1$/);
  const goal = page.getByRole('heading', { name: 'Learn Japanese', exact: true, level: 1 });
  await expect(goal).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(goal).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: /^Today/ }).click();
  const task = page.getByRole('checkbox', { name: 'Complete Learn 500 kanji characters', exact: true });
  await task.locator('..').getByRole('button', { name: 'Learn Japanese', exact: true }).click();
  await expect(goal).toBeVisible();
  expect(calls).toEqual([]);
});
