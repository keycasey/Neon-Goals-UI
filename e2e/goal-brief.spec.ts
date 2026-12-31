import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`agent goal brief, full details and owner edit at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 870 });
    await page.addInitScript(() => {
      localStorage.setItem('auth_token', 'fixture');
      localStorage.setItem('goals-view-storage', JSON.stringify({
        version: 2, state: { activeCategory: 'actions', isChatMinimized: true, viewMode: 'card' },
      }));
    });
    await page.clock.install();
    const now = new Date().toISOString();
    const source = {
      id: 'brief-fixture', type: 'action', status: 'active', createdAt: now, updatedAt: now,
      title: 'Stand up a private agent message board on fixture@example.test',
      description: '## Reference notes\n\n1. Confirm GitHub OAuth.\n2. Verify another account cannot see the board.',
      agentCreated: true, briefPending: true, actionData: { completionPercentage: 0, tasks: [] },
      generatedBrief: { title: 'Set up a private agent board', summary: 'Create a private board and confirm GitHub sign-in.' },
      briefOverride: null as null | { title: string; summary: string },
    };
    await page.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/api/')) return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
      if (url.pathname === '/api/goals') return route.fulfill({ json: [{ ...source, generatedBrief: null }] });
      if (url.pathname === '/api/goals/brief-fixture') {
        return route.fulfill({ json: { ...source, briefPending: false } });
      }
      if (url.pathname === '/api/goals/brief-fixture/brief' && request.method() === 'PATCH') {
        const { brief, ...otherFields } = request.postDataJSON();
        expect(otherFields).toEqual({});
        source.briefOverride = brief;
        return route.fulfill({ json: { briefOverride: brief } });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Stand up a private agent message board on [account]', level: 3 }).click();
    await expect(page.getByRole('heading', { name: 'Stand up a private agent message board on [account]', level: 1 })).toBeVisible();
    await page.clock.fastForward(15_100);
    await expect(page.getByRole('heading', { name: source.generatedBrief.title, level: 1 })).toBeVisible();
    await expect(page.getByText(source.generatedBrief.summary, { exact: true }).last()).toBeVisible();
    const toggle = page.getByText('Full details', { exact: true });
    await expect(page.getByRole('heading', { name: 'Reference notes' })).toBeHidden();
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Reference notes' })).toBeVisible();
    await expect(page.getByText('Confirm GitHub OAuth.', { exact: true })).toBeVisible();
    await toggle.click();
    await page.getByRole('button', { name: 'Edit brief', exact: true }).click();
    await page.getByLabel('Display title').fill('Private board setup');
    await page.getByRole('button', { name: 'Save brief' }).click();
    await expect(page.getByRole('heading', { name: 'Private board setup', level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
