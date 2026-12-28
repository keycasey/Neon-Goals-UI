import { expect, test, type Locator, type Page } from '@playwright/test';

const bankName = 'Northwestern Community Federal Credit Union and Trust';
const goalName = 'Emergency reserve';
const groupName = 'Household plan';
const childName = 'Renovation reserve';
const blankName = 'Cash envelope';
const user = { id: 'finance-icon-fixture', name: 'Fixture Owner', email: 'finance-icon@example.test' };
const stamp = '2026-12-27T12:00:00.000Z';
const finance = (id: string, title: string, institutionIcon: string, parentGoalId?: string, accountName = 'Everyday savings') => ({
  id, title, type: 'finance', status: 'active', createdAt: stamp, updatedAt: stamp, parentGoalId,
  financeData: { institutionIcon, accountName, currentBalance: 8500, targetBalance: 14000,
    currency: 'USD', progressHistory: [7000, 8500], lastSync: stamp },
});
const goals = [
  finance('finance-icon-long', goalName, bankName),
  finance('finance-icon-blank', blankName, '', undefined, 'Cash savings'),
  { id: 'finance-icon-group', title: groupName, type: 'group', status: 'active', progress: 0,
    createdAt: stamp, updatedAt: stamp, color: 'from-cyan-500/20 to-purple-500/20' },
  finance('finance-icon-child', childName, bankName, 'finance-icon-group'),
];

async function enter(page: Page, baseURL: string, demo: boolean) {
  const origin = new URL(baseURL).origin;
  const forbidden: string[] = [];
  if (!demo) await page.addInitScript(() => localStorage.setItem('auth_token', 'finance-icon-fixture'));
  await page.route('**/*', route => {
    const { pathname, origin: requestOrigin } = new URL(route.request().url());
    const method = route.request().method();
    if (demo && pathname === '/api/auth/demo' && method === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'finance-icon-demo', user } });
    }
    if (pathname === '/api/auth/me' && method === 'GET') return route.fulfill({ json: user });
    if (!pathname.startsWith('/api/')) return requestOrigin === origin ? route.continue() : route.abort();
    if (!demo && method === 'GET' && pathname === '/api/projections/overview') return route.fulfill({ json: {
      currentNetWorth: 0, projectedNetWorth: 0, monthlyNetCashflow: 0, horizonMonths: 6, projectedDate: stamp,
      confidence: 'insufficient', assumptions: [], dataPoints: [], goalMilestones: [],
    } });
    if (!demo && method === 'GET' && pathname === '/api/projections/cashflow') return route.fulfill({ json: {
      totalMonthlyIncome: 0, totalMonthlyExpenses: 0, netMonthlyCashflow: 0, recurringIncome: [], recurringExpenses: [],
    } });
    if (!demo && method === 'GET' && !pathname.startsWith('/api/plaid/')) {
      return route.fulfill({ json: pathname === '/api/goals' ? goals : [] });
    }
    if (!demo && method === 'GET' && pathname === '/api/plaid/accounts') return route.fulfill({ json: [] });
    if (!demo && method === 'POST' && pathname === '/api/projections/forecast') return route.fulfill({ json: [] });
    forbidden.push(`${method} ${pathname}`);
    return route.abort();
  });
  await page.goto(demo ? '/login' : '/');
  if (demo) await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return forbidden;
}

const exactHeading = (page: Page, name: string, level: number) => page.getByRole('heading', { name, level, exact: true });
const headerOf = (heading: Locator) => heading.locator('../..');
const slotOf = (heading: Locator) => headerOf(heading).locator('.bg-gradient-sunset').first();

async function assertSlot(heading: Locator, width: number, glyph: string | null, institution?: string) {
  await expect(heading).toBeVisible();
  await heading.scrollIntoViewIfNeeded();
  const slot = slotOf(heading);
  const bounds = await slot.evaluate(el => {
    const box = el.getBoundingClientRect();
    const label = el.nextElementSibling!.querySelector('h1,h3')!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const contents = range.getBoundingClientRect();
    return {
      x: box.left, right: box.right, labelX: label.left, size: box.width,
      contentLeft: contents.left, contentRight: contents.right,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect.soft(bounds.size).toBeGreaterThan(30);
  expect.soft(bounds.right).toBeLessThanOrEqual(bounds.labelX);
  expect.soft(bounds.contentLeft).toBeGreaterThanOrEqual(bounds.x - 1);
  expect.soft(bounds.contentRight).toBeLessThanOrEqual(bounds.right + 1);
  expect.soft(bounds.scrollWidth).toBeLessThanOrEqual(width);
  if (glyph) await expect.soft(slot).toHaveText(glyph);
  else {
    await expect.soft(slot).toHaveText('', { timeout: 1000 });
    await expect.soft(slot.locator('svg')).toBeVisible({ timeout: 1000 });
  }
  if (institution) await expect.soft(headerOf(heading).locator('p').getByText(institution, { exact: true })).toBeVisible({ timeout: 1000 });
}

for (const width of [390, 1600]) {
  const mobile = width === 390;
  const press = (locator: Locator) => mobile ? locator.tap() : locator.click();
  test.describe(`${width}px finance institution`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: mobile, isMobile: mobile });

    const category = async (page: Page, name: RegExp) => {
      if (mobile) await press(page.getByRole('button', { name: 'Toggle sidebar' }));
      await press(page.getByRole('navigation').getByRole('button', { name }));
    };

    test('contains long names and blank icons in cards, details and group previews', async ({ page, baseURL }, info) => {
      test.setTimeout(90000);
      const forbidden = await enter(page, baseURL!, false);
      await category(page, /^Finances/);
      const card = exactHeading(page, goalName, 3);
      await assertSlot(card, width, null, bankName);
      await headerOf(card).screenshot({ path: info.outputPath('long-card.png'), animations: 'disabled' });
      await assertSlot(exactHeading(page, blankName, 3), width, null);
      await press(card);
      const detail = exactHeading(page, goalName, 1);
      await assertSlot(detail, width, null, bankName);
      await headerOf(detail).screenshot({ path: info.outputPath('long-detail.png'), animations: 'disabled' });

      const root = page.getByRole('navigation', { name: 'Goal navigation' }).getByRole('button', { name: 'Goals', exact: true });
      await press(root);
      await expect(detail).toHaveCount(0);
      await category(page, /^All Goals/);
      await press(exactHeading(page, groupName, 3));
      await expect(exactHeading(page, groupName, 1)).toBeVisible();
      const child = exactHeading(page, childName, 3);
      await assertSlot(child, width, null, bankName);
      await headerOf(child).screenshot({ path: info.outputPath('long-group-preview.png'), animations: 'disabled' });
      await press(child);
      await assertSlot(exactHeading(page, childName, 1), width, null, bankName);
      expect(forbidden).toEqual([]);
    });

    test('keeps the Demo bank emoji on the card and in goal detail', async ({ page, baseURL }, info) => {
      const forbidden = await enter(page, baseURL!, true);
      await category(page, /^Finances/);
      const card = exactHeading(page, 'Emergency Fund', 3);
      await assertSlot(card, width, '🏦');
      await press(card);
      const detail = exactHeading(page, 'Emergency Fund', 1);
      await assertSlot(detail, width, '🏦');
      await expect(headerOf(detail).getByText('Chase Savings', { exact: true })).toBeVisible();
      await headerOf(detail).screenshot({ path: info.outputPath('demo-emoji.png'), animations: 'disabled' });
      expect(forbidden).toEqual([]);
    });
  });
}
