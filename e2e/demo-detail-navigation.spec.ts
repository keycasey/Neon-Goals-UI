import { expect, test, type Locator, type Page } from '@playwright/test';

const avatar = 'https://images.example.test/demo-avatar.svg';
const user = { id: 'demo-detail-test', name: 'Demo User', email: 'demo@example.test', avatar };
const crumb = (page: Page) => page.getByRole('navigation', { name: 'Goal navigation' });
const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 });

async function startDemo(page: Page, baseURL: string, imageWorks = false) {
  const origin = new URL(baseURL).origin;
  const requests: string[] = [];
  await page.route('**/*', route => {
    const { origin: requestOrigin, pathname } = new URL(route.request().url());
    if (route.request().url() === avatar) {
      requests.push(avatar);
      return imageWorks
        ? route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="green"/></svg>' })
        : route.abort('failed');
    }
    if (pathname === '/api/auth/demo' && route.request().method() === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-detail-test', user } });
    }
    if (pathname === '/api/auth/me') return route.fulfill({ json: user });
    return requestOrigin === origin && !pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
}

async function expectClear(page: Page, button: Locator, detailHeading: Locator) {
  await expect(detailHeading).toBeVisible();
  await expect.poll(async () => {
    const [header, nav, heading] = await Promise.all([
      page.getByRole('banner').boundingBox(),
      crumb(page).boundingBox(),
      detailHeading.boundingBox(),
    ]);
    return !!(header && nav && heading && header.y + header.height <= nav.y + 1 &&
      nav.y + nav.height <= heading.y && await page.evaluate(() => window.scrollY === 0));
  }, { message: 'Breadcrumb must sit between the fixed header and detail content at scrollY=0' }).toBe(true);
  await expect.poll(() => button.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  }), { message: 'The breadcrumb button must receive its center click' }).toBe(true);
}

for (const width of [390, 1280, 1600]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width === 390, isMobile: width === 390 });

    test('Goals breadcrumb returns to Actions without overlapping header or content', async ({ page, baseURL }, testInfo) => {
      await startDemo(page, baseURL!);
      if (width === 390) await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
      await page.getByRole('navigation').getByRole('button', { name: /^Actions/ }).click();
      const card = page.getByRole('heading', { name: 'Learn Japanese', exact: true, level: 3 });
      await card.click();
      if (width === 1600) await expect(page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true })).toBeVisible();
      const root = crumb(page).getByRole('button', { name: 'Goals', exact: true });
      await expectClear(page, root, title(page, 'Learn Japanese'));
      await page.screenshot({ path: testInfo.outputPath('breadcrumb.png'), animations: 'disabled' });
      if (width === 390) await root.tap();
      else await root.click();
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { name: 'Action Goals', exact: true })).toBeVisible();
    });
  });
}

test('nested breadcrumbs return to a parent and then the overview', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await startDemo(page, baseURL!);
  await page.getByRole('navigation').getByRole('button', { name: /^All Goals/ }).click();
  await page.getByRole('heading', { name: 'Japan Trip 2026', exact: true, level: 3 }).click();
  await expect(title(page, 'Japan Trip 2026')).toBeVisible();
  await page.getByText('Photography Gear', { exact: true }).click();
  await expect(title(page, 'Photography Gear')).toBeVisible();
  await page.getByText('Sony A7 IV Camera', { exact: true }).click();
  const parent = crumb(page).getByRole('button', { name: 'Japan Trip 2026' });
  await expectClear(page, parent, title(page, 'Sony A7 IV Camera'));
  await parent.click();
  await expect(title(page, 'Japan Trip 2026')).toBeVisible();
  await expect(crumb(page).getByRole('button', { name: 'Photography Gear' })).toHaveCount(0);
  await crumb(page).getByRole('button', { name: 'Goals', exact: true }).click();
  await expect(page).toHaveURL('/');
});

for (const imageWorks of [false, true]) {
  test(`account surfaces show ${imageWorks ? 'loaded avatar' : 'fallback after failed image'}`, async ({ page, baseURL }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await startDemo(page, baseURL!, imageWorks);
    const account = page.getByRole('button', { name: 'Account menu' });
    const sidebarProfile = page.getByRole('complementary').getByText(user.email, { exact: true }).locator('../..');
    await expect(account).toBeVisible();
    await expect(sidebarProfile).toBeVisible();
    await account.click();
    await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
    const drawerProfile = page.getByRole('heading', { name: user.name, exact: true }).locator('../..');
    for (const surface of [account, sidebarProfile, drawerProfile]) {
      if (imageWorks) {
        const img = surface.locator('img');
        await expect(img).toBeVisible();
        await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      } else {
        await expect(surface.locator('img')).toHaveCount(0);
        const fallback = surface === sidebarProfile ? surface.locator('[aria-hidden="true"] svg') : surface.getByText('D', { exact: true });
        await expect(fallback).toBeVisible();
      }
    }
    await expect(account).toHaveAccessibleName('Account menu');
    await page.screenshot({ path: testInfo.outputPath('account-avatar.png'), animations: 'disabled' });
  });
}
