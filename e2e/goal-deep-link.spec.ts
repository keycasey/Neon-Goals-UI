import { expect, test, type Page, type Route } from '@playwright/test';

const fixture = (id = 'linked', title = 'Linked goal') => ({
  id, title, type: 'action', status: 'active', description: 'Fixture details.',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  actionData: { completionPercentage: 0, tasks: [] },
});

async function stubSession(page: Page, baseURL: string, handleDetail: (route: Route, id: string) => Promise<void>) {
  await page.addInitScript(() => {
    localStorage.setItem('auth_token', 'fixture');
    localStorage.setItem('goals-view-storage', JSON.stringify({
      version: 2, state: { activeCategory: 'finances', isChatMinimized: true },
    }));
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
    if (url.pathname.startsWith('/api/goals/')) {
      const id = url.pathname.slice('/api/goals/'.length);
      if (!id.includes('/')) return handleDetail(route, id);
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === new URL(baseURL).origin ? route.continue() : route.abort();
  });
}

for (const width of [390, 1440]) {
  test(`cold goal link stays in place and loads at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 });
    let release!: () => void;
    const delayed = new Promise<void>(resolve => { release = resolve; });
    await stubSession(page, baseURL!, async route => {
      await delayed;
      expect(route.request().headers().authorization).toBe('Bearer fixture');
      await route.fulfill({ json: fixture() });
    });
    await page.goto('/goals/linked', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status').filter({ hasText: 'Loading goal' })).toBeVisible();
    await expect(page).toHaveURL('/goals/linked');
    release();
    await expect(page.getByRole('heading', { name: 'Linked goal', level: 1 })).toBeVisible();
    await expect(page).toHaveURL('/goals/linked');
  });
}

for (const status of [403, 404, 503]) {
  test(`goal detail HTTP ${status} stays at the link`, async ({ page, baseURL }) => {
    let requests = 0;
    await stubSession(page, baseURL!, route => ++requests === 1
      ? route.fulfill({ status, json: { message: 'Unavailable' } })
      : route.fulfill({ json: fixture() }));
    await page.goto('/goals/linked');
    await expect(page.getByRole('heading', { name: status === 503 ? 'Couldn’t load goal' : 'Goal unavailable' })).toBeVisible();
    await expect(page).toHaveURL('/goals/linked');
    if (status === 503) {
      await page.getByRole('button', { name: 'Try again' }).click();
      await expect(page.getByRole('heading', { name: 'Linked goal', level: 1 })).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    }
  });
}

test('late detail response cannot replace a newer goal route', async ({ page, baseURL }) => {
  let release!: () => void;
  let finished!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  const done = new Promise<void>(resolve => { finished = resolve; });
  await stubSession(page, baseURL!, async (route, id) => {
    if (id === 'second') return route.fulfill({ json: fixture(id, 'Second goal') });
    try {
      await delayed;
      await route.fulfill({ json: fixture() });
    } finally {
      finished();
    }
  });
  const started = page.waitForRequest('**/api/goals/linked');
  await page.goto('/goals/linked', { waitUntil: 'domcontentloaded' });
  await started;
  await page.evaluate(() => {
    history.pushState({ idx: 1 }, '', '/goals/second');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { name: 'Second goal', level: 1 })).toBeVisible();
  release();
  await done;
  await expect(page).toHaveURL('/goals/second');
  await expect(page.getByRole('heading', { name: 'Second goal', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Linked goal', level: 1 })).toHaveCount(0);
});
