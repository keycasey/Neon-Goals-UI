import { expect as playwrightExpect, test, type BrowserContext, type Page } from '@playwright/test';

const expect = playwrightExpect.configure({ timeout: 15_000 });
const user = { id: 'purchase-test-user', name: 'Purchase Test', email: 'purchase@example.test' };
const headphones = 'Sony WH-1000XM5 Headphones';
const retailerURL = 'https://retailer.example.test/item';
const noPurchaseLinks = async (page: Page) => {
  await expect(page.getByRole('link', { name: /^(buy|view(?: on .+| product)?)$/i })).toHaveCount(0);
  await expect(page.locator('a[href*="example.com/"]')).toHaveCount(0);
};

async function enterDemo(page: Page, context: BrowserContext, baseURL: string, width: number) {
  const nonAuth: string[] = [];
  const popups: string[] = [];
  const externalNavigation: string[] = [];
  const origin = new URL(baseURL).origin;
  page.on('popup', popup => popups.push(popup.url()));
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/auth/demo' && request.method() === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'purchase-demo-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname.startsWith('/api/')) {
      nonAuth.push(url.pathname);
      return route.abort();
    }
    if (url.origin !== origin) {
      if (request.isNavigationRequest()) externalNavigation.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return {
    category: async (name: RegExp) => {
      if (width === 390) await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
      await page.getByRole('navigation').getByRole('button', { name }).click();
    },
    assertLocal: () => {
      expect(popups).toEqual([]);
      expect(externalNavigation).toEqual([]);
      expect(nonAuth).toEqual([]);
    },
  };
}

for (const width of [390, 1600]) {
  test.describe(`${width}px Demo purchases`, () => {
    test.use({ viewport: { width, height: 900 }, isMobile: width === 390, hasTouch: width === 390 });

    test('sample offers stay local in cards, detail and scanner', async ({ page, context, baseURL }, testInfo) => {
      test.setTimeout(120_000);
      const { category, assertLocal } = await enterDemo(page, context, baseURL!, width);
      await category(/^All Goals/);
      await page.getByRole('heading', { name: 'Japan Trip 2026', exact: true, level: 3 }).click();
      await page.getByText('Photography Gear', { exact: true }).click();
      await page.getByText('Sony A7 IV Camera', { exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Sony A7 IV Camera', exact: true })).toBeVisible();
      await expect(page.getByText('No sample candidates for this item')).toBeVisible();
      await expect(page.getByText('Sample price', { exact: true })).toBeVisible();
      await noPurchaseLinks(page);
      await expect(page.getByText('Stock not checked in Demo', { exact: true })).toBeVisible();
      await expect(page.getByText('Purchases are not available in Demo Mode.')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('camera.png'), animations: 'disabled' });

      await page.getByRole('navigation', { name: 'Goal navigation' }).getByRole('button', { name: 'Goals', exact: true }).click();
      await category(/^Product Research/);
      const card = page.getByRole('heading', { name: headphones, exact: true, level: 3 });
      await expect(card).toBeVisible();
      await noPurchaseLinks(page);
      const list = page.getByRole('button', { name: 'List view', exact: true }).filter({ visible: true }).first();
      await list.click();
      await expect(card).toBeVisible();
      await noPurchaseLinks(page);
      await card.click();
      await expect(page.getByRole('heading', { name: headphones, exact: true, level: 1 })).toBeVisible();
      await expect(page.getByText('Sample price', { exact: true })).toBeVisible();
      await noPurchaseLinks(page);

      const detailURL = page.url();
      await page.getByRole('button', { name: 'Scan', exact: true }).click();
      await expect(page.getByText('Sample offers only. No live stock checks or purchases in Demo Mode.')).toBeVisible();
      await page.getByRole('button', { name: 'Compare', exact: true }).click();
      await expect(page.getByText('Not checked in Demo', { exact: true })).toBeVisible();
      await expect(page.getByText(/^(In Stock|Out of Stock)$/i)).toHaveCount(0);
      await noPurchaseLinks(page);
      await page.screenshot({ path: testInfo.outputPath('compare.png'), animations: 'disabled' });

      await page.getByRole('button', { name: 'Feed', exact: true }).click();
      await page.getByRole('button', { name: 'Add to shortlist', exact: true }).click();
      const shortlist = page.getByRole('heading', { name: /^Shortlist \(1\)/ });
      await expect(shortlist).toBeVisible();
      await shortlist.locator('../..').getByRole('img', { name: /^Sony WH-1000XM5/ }).click();
      await expect(page.getByText('Tap to return to stack', { exact: true })).toBeVisible();
      await noPurchaseLinks(page);
      await page.getByRole('button', { name: 'Exit Scanner', exact: true }).click();
      await expect(page).toHaveURL(detailURL);
      assertLocal();
    });

    test('promoting a shortlisted offer updates the local primary through reopening', async ({ page, context, baseURL }, testInfo) => {
      test.setTimeout(120_000);
      const { category, assertLocal } = await enterDemo(page, context, baseURL!, width);
      await category(/^Product Research/);
      await page.getByRole('heading', { name: headphones, exact: true, level: 3 }).click();
      await expect(page.getByRole('heading', { name: headphones, exact: true, level: 1 })).toBeVisible();
      const detailURL = page.url();
      const scan = page.getByRole('button', { name: 'Scan', exact: true });
      const compare = page.getByRole('button', { name: 'Compare', exact: true });
      const close = page.getByRole('button', { name: 'Exit Scanner', exact: true });
      const primary = page.getByRole('heading', { name: 'PRIMARY SELECTION', exact: true }).locator('..');
      const oldOffer = 'Sony WH-1000XM5 - Black';
      const newOffer = 'Sony WH-1000XM5 - Midnight Blue';

      await scan.click();
      await page.getByRole('button', { name: 'Add to shortlist', exact: true }).click();
      await expect(page.getByRole('heading', { name: /^Shortlist \(1\)/ })).toBeVisible();
      await compare.click();
      await expect(page.getByRole('heading', { name: /^THE BENCH/ })).toBeVisible();
      await page.getByRole('row', { name: /Midnight Blue/ })
        .getByRole('button', { name: 'Promote to Primary', exact: true }).click();

      const expectPromotedPrimary = async () => {
        await expect(primary.getByText(newOffer, { exact: true })).toBeVisible();
        await expect(primary.getByText('Best Buy', { exact: true })).toBeVisible();
        await expect(primary.getByText('$328', { exact: true })).toBeVisible();
        await expect(primary.getByText('Not checked in Demo', { exact: true })).toBeVisible();
        await expect(page.getByRole('row', { name: /Sony WH-1000XM5 - Black/ })).toBeVisible();
        await expect(page.getByText(/^(In Stock|Out of Stock)$/i)).toHaveCount(0);
        await noPurchaseLinks(page);
      };
      await expectPromotedPrimary();
      await page.screenshot({ path: testInfo.outputPath('promoted.png'), animations: 'disabled' });
      await close.click();
      await expect(close).toHaveCount(0);
      await expect(page).toHaveURL(detailURL);
      await expect(page.getByText('Sample price', { exact: true }).locator('..')).toContainText('$328');
      await expect(page.getByText('Sample retailer', { exact: true }).locator('..')).toContainText('Best Buy');
      await expect(page.getByText(newOffer, { exact: true })).toBeVisible();
      await expect(page.getByText(oldOffer, { exact: true })).toHaveCount(0);
      await expect(page.getByText('Stock not checked in Demo', { exact: true })).toBeVisible();
      await noPurchaseLinks(page);

      await scan.click();
      await compare.click();
      await expectPromotedPrimary();
      await close.click();
      await expect(close).toHaveCount(0);
      await expect(page).toHaveURL(detailURL);
      assertLocal();
    });
  });
}

test('signed-in item keeps its Buy and Compare retailer destinations', async ({ page, baseURL }) => {
  await page.addInitScript(() => localStorage.setItem('auth_token', 'mock-signed-in-purchase'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname === '/api/goals') {
      const now = new Date().toISOString();
      return route.fulfill({ json: [{
        id: 'signed-in-purchase', title: 'Signed-in purchase', type: 'item', status: 'active',
        createdAt: now, updatedAt: now,
        itemData: {
          bestPrice: 100, currency: 'USD', statusBadge: 'in_stock', retailerName: 'Fixture retailer',
          retailerUrl: retailerURL, selectedCandidateId: 'offer',
          candidates: [{ id: 'offer', name: 'Fixture offer', price: 100, retailer: 'Fixture retailer', url: retailerURL, inStock: true }],
        },
      }] });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort();
  });
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: /^Product Research/ }).click();
  await expect(page.getByRole('link', { name: 'Buy', exact: true })).toHaveAttribute('href', retailerURL);
  await page.getByRole('heading', { name: 'Signed-in purchase', exact: true, level: 3 }).click();
  await expect(page.getByRole('link', { name: 'Buy', exact: true })).toHaveAttribute('href', retailerURL);
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page.getByText('In Stock', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View on Fixture retailer' })).toHaveAttribute('href', retailerURL);
});
