import { expect, test } from '@playwright/test';

test('lists load once after profile validation on reload and account change', async ({ page, baseURL }) => {
  let owner = 'first';
  let validated = false;
  const reads: string[] = [];
  await page.addInitScript(() => localStorage.setItem('auth_token', 'fixture'));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith('/api/')) {
      return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
    }
    if (url.pathname === '/api/auth/me') {
      await new Promise(resolve => setTimeout(resolve, 200));
      validated = true;
      return route.fulfill({ json: { id: owner, name: owner, email: owner + '@example.test' } });
    }
    if (['/api/todos', '/api/wishlist'].includes(url.pathname)) {
      reads.push((validated ? owner : 'premature') + url.pathname);
    }
    return route.fulfill({ json: [] });
  });
  for (const id of ['first', 'first', 'second']) {
    owner = id;
    validated = false;
    reads.length = 0;
    if (page.url() === 'about:blank') await page.goto('/');
    else await page.reload();
    await page.waitForLoadState('networkidle');
    expect(reads.sort()).toEqual([id + '/api/todos', id + '/api/wishlist']);
  }
});
