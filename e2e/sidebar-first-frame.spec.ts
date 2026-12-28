import { expect, test } from '@playwright/test';

test('Today starts beside the desktop sidebar rather than sliding out from beneath it', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.addInitScript(() => {
    localStorage.setItem('auth_token', 'fixture');
    const gaps: number[] = [];
    function sample() {
      const sidebar = document.querySelector('aside');
      const title = document.querySelector('main h1');
      if (sidebar && title) {
        gaps.push(title.getBoundingClientRect().left - sidebar.getBoundingClientRect().right);
      }
      if (gaps.length < 12) requestAnimationFrame(sample);
      else document.documentElement.dataset.minimumGap = String(Math.min(...gaps));
    }
    requestAnimationFrame(sample);
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'owner', name: 'Owner' } });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
  });
  await page.goto('/?today');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation')).toBeInViewport();
  await page.waitForFunction(() => document.documentElement.dataset.minimumGap !== undefined);
  expect(Number(await page.locator('html').getAttribute('data-minimum-gap'))).toBeGreaterThanOrEqual(0);
});
