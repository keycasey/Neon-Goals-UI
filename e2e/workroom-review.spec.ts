import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`a shared goal moves into and out of review at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
    const goal = { id: 'shared-goal', title: 'Review the launch', description: '',
      type: 'action', status: 'active', actionData: { tasks: [] } };
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/me') {
        return route.fulfill({ json: { id: 'owner', name: 'Owner', email: 'owner@example.test' } });
      }
      if (url.pathname === '/api/workroom/board') {
        expect(url.searchParams.get('goals')).toBe('1');
        const { id, title, status } = goal;
        return route.fulfill({ json: { items: [], workers: [], goalItems: [{ id, title, status }] } });
      }
      if (url.pathname === '/api/goals/shared-goal') {
        if (route.request().method() === 'PATCH') goal.status = route.request().postDataJSON().status;
        return route.fulfill({ json: goal });
      }
      if (url.pathname === '/api/goals') return route.fulfill({ json: [goal] });
      return route.fulfill({ json: [] });
    });
    await page.goto('/workroom');
    const kanban = page.getByLabel('Work item Kanban');
    const review = kanban.getByRole('region', { name: 'Ready to review', exact: true });
    const progress = kanban.getByRole('region', { name: 'In progress', exact: true });
    await progress.getByRole('button', { name: 'Mark ready to review' }).click();
    await expect(review.getByRole('link', { name: goal.title })).toHaveAttribute('href', '/goals/shared-goal');
    await page.reload();
    await expect(review.getByRole('link', { name: goal.title })).toBeVisible();
    await review.getByRole('button', { name: 'Return to in progress' }).click();
    await expect(progress.getByRole('link', { name: goal.title })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
