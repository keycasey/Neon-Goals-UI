import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('Workroom retires only missing worker filters at ' + width, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 880 });
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    let names: string[] = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (!url.pathname.startsWith('/api/')) {
        return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
      }
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
      if (url.pathname !== '/api/workroom/board') return route.fulfill({ json: [] });
      return route.fulfill({ json: {
        workers: names.map(workerId => ({
          workerId, displayName: workerId, capacityPoints: 20, assignedUnfinishedPoints: 5,
        })),
        items: (names.length ? names : [null]).map((worker, i) => ({
          id: 'item-' + i, title: 'Proof ' + i, goalId: 'goal', points: 5, status: 'ready',
          assignedWorkerId: worker, decisionRequestIds: [],
        })),
      } });
    });
    const filters = page.getByRole('group', { name: 'Filter by worker' });
    const button = (name: string) => filters.getByRole('button', { name, exact: true });
    async function refresh(roster: string[]) {
      names = roster;
      const response = page.waitForResponse(r => r.url().endsWith('/api/workroom/board'));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
      await response;
      await expect(button(roster[0])).toBeVisible();
    }
    await page.goto('/workroom?item=item-0');
    await expect(page.getByText('No workers on this board yet.')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Assigned unfinished capacity' })).toHaveCount(0);
    await expect(page.getByText('Proof 0')).toBeVisible();
    await refresh(['Design', 'Review']);
    await button('Design').click();
    await button('Review').click();
    await expect(page.getByText('10 / 40 pts · 25%')).toBeVisible();
    await refresh(['Review', 'Ops']);
    await expect(button('Review')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByText('5 / 20 pts · 25%')).toBeVisible();
    await refresh(['Ops', 'Design']);
    await expect(button('All workers')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('article')).toHaveCount(2);
    await expect(page.getByText('10 / 40 pts · 25%')).toBeVisible();
    await refresh(['Review', 'Design', 'Ops']);
    await expect(button('All workers')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('article')).toHaveCount(3);
  });
}
