import { expect, test, type Page } from '@playwright/test';

async function openJapanese(page: Page, baseURL: string, touch: boolean) {
  const origin = new URL(baseURL).origin;
  const user = { id: 'demo-mobile-back', name: 'Demo User', email: 'demo@example.test' };
  const requests: string[] = [];
  await page.route('**/*', route => {
    const { origin: requestOrigin, pathname } = new URL(route.request().url());
    if (pathname === '/api/auth/demo' && route.request().method() === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-mobile-back-test', user } });
    }
    if (pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (pathname.startsWith('/api/')) requests.push(pathname);
    return requestOrigin === origin && !pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  const actions = page.getByRole('navigation').getByRole('button', { name: /^Actions/ });
  const japanese = page.getByRole('heading', { name: 'Learn Japanese', exact: true, level: 3 });
  if (touch) {
    await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
    await actions.tap();
    await japanese.tap();
  } else {
    await actions.click();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await japanese.click();
    await expect(page).toHaveURL(/\/goals\/action-1$/);
  }
  await expect(page.getByRole('heading', { name: 'Learn Japanese', exact: true, level: 1 })).toBeVisible();
  return requests;
}

test.describe('390px touch', () => {
  test.use({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });

  test('fullscreen goal chat leaves the composer tappable and restores Back on close', async ({ page, baseURL }, testInfo) => {
    const requests = await openJapanese(page, baseURL!, true);
    const back = page.getByRole('button', { name: 'Go back', exact: true });
    await expect(back).toBeVisible();
    await page.getByRole('button', { name: 'Open chat', exact: true }).tap();
    const close = page.getByRole('button', { name: 'Close chat', exact: true });
    const input = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
    await expect(input).toBeVisible();

    const hitTarget = () => input.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const target = document.elementFromPoint(bounds.left + 6, bounds.top + bounds.height / 2);
      return target === el ? 'input' : (target?.closest('button')?.getAttribute('aria-label') ?? target?.tagName);
    });
    await expect.poll(hitTarget, { message: 'The left edge of the composer must receive the tap' }).toBe('input');
    await expect(back).toBeHidden();
    const bounds = (await input.boundingBox())!;
    await page.touchscreen.tap(bounds.x + 6, bounds.y + bounds.height / 2);
    await expect(input).toBeFocused();
    await page.keyboard.insertText('Plan Japanese practice');
    await input.locator('xpath=ancestor::form').locator('button[type=submit]').tap();
    await expect(page.getByText(/^Demo reply:/).filter({ visible: true })).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath('phone-open.png'), animations: 'disabled', timeout: 8000 });

    await close.tap();
    await expect(input).toBeHidden();
    await expect(back).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('phone-closed.png'), animations: 'disabled', timeout: 8000 });
    await back.tap();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();
    expect(requests).toEqual([]);
  });
});

test('1600px goal chat keeps desktop minimize, reopen and sidebar Back', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const requests = await openJapanese(page, baseURL!, false);
  const back = page.getByRole('button', { name: 'Return to overview', exact: true });
  const minimize = page.getByRole('button', { name: 'Minimize chat', exact: true });
  const input = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
  await expect(page.getByRole('button', { name: 'Go back', exact: true })).toBeHidden();
  await expect(back).toBeVisible();
  await expect(input).toBeVisible();
  await minimize.click();
  await expect(input).toBeHidden();
  await expect(back).toBeVisible();
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  await expect(input).toBeVisible();
  await back.click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
});
