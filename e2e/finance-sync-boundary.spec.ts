import { expect, test, type Locator, type Page } from '@playwright/test';

const user = { id: 'finance-fixture', name: 'Finance Fixture', email: 'finance@example.test' };
const goalTitle = 'Recorded savings goal';
const goalId = 'finance-goal-fixture';
const now = '2026-12-27T12:00:00.000Z';
const cash = { id: 'cash-fixture', plaidAccountId: 'plaid-cash', institutionName: 'Fixture institution', accountName: 'Fixture checking',
  accountType: 'depository', accountSubtype: 'checking', currentBalance: 1200, currency: 'USD' };
const investment = { ...cash, id: 'investment-fixture', plaidAccountId: 'plaid-investment', accountName: 'Fixture investment',
  accountType: 'investment', accountSubtype: 'brokerage', currentBalance: 2300 };
const synced = [
  '/api/plaid/sync/cash-fixture', '/api/plaid/sync/cash-fixture/transactions',
  '/api/plaid/sync/investment-fixture', '/api/plaid/sync/investment-fixture/investments',
];

async function fixture(page: Page, baseURL: string, mode: 'demo' | 'linked' | 'empty') {
  const origin = new URL(baseURL).origin;
  const requests: string[] = [];
  const unexpectedWrites: string[] = [];
  const simulated: string[] = [];
  const accounts = mode === 'linked' ? [{ ...cash }, { ...investment }] : [];
  page.on('console', message => {
    if (message.text().includes('syncFinanceGoal') || message.text().includes('new balance:')) simulated.push(message.text());
  });
  if (mode !== 'demo') await page.addInitScript(() => localStorage.setItem('auth_token', 'signed-in-finance-fixture'));
  await page.route('**/*', route => {
    const { origin: requestOrigin, pathname } = new URL(route.request().url());
    const method = route.request().method();
    if (pathname === '/api/auth/demo' && method === 'POST' && mode === 'demo') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-finance-fixture', user } });
    }
    if (pathname === '/api/auth/me' && method === 'GET') return route.fulfill({ json: user });
    if (!pathname.startsWith('/api/')) return requestOrigin === origin ? route.continue() : route.abort();
    requests.push(`${method} ${pathname}`);
    if (mode === 'demo') return route.abort();
    if (method === 'GET' && pathname === '/api/goals') {
      return route.fulfill({ json: [{ id: goalId, title: goalTitle, type: 'finance', status: 'active', createdAt: now, updatedAt: now,
        financeData: { accountName: 'Recorded savings', institutionIcon: '💰', currentBalance: 9876, targetBalance: 20000,
          currency: 'USD', progressHistory: [9000, 9876], lastSync: now } }] });
    }
    if (method === 'GET' && pathname === '/api/plaid/accounts') return route.fulfill({ json: { accounts } });
    if (method === 'POST' && mode === 'linked' && synced.includes(pathname)) {
      const account = accounts.find(item => pathname === `/api/plaid/sync/${item.id}`);
      if (account) account.currentBalance += 450;
      return route.fulfill({ json: account ?? { stored: 0, skipped: 0, holdings: 0, transactions: 0 } });
    }
    if (method === 'GET' && pathname === '/api/projections/overview') return route.fulfill({ json: {
      currentNetWorth: accounts.reduce((sum, a) => sum + a.currentBalance, 0), projectedNetWorth: 5000, monthlyNetCashflow: 0,
      horizonMonths: 6, projectedDate: now, confidence: 'insufficient', assumptions: [], dataPoints: [], goalMilestones: [],
    } });
    if (method === 'GET' && pathname === '/api/projections/cashflow') return route.fulfill({ json: {
      totalMonthlyIncome: 0, totalMonthlyExpenses: 0, netMonthlyCashflow: 0, recurringIncome: [], recurringExpenses: [],
    } });
    if (method === 'POST' && pathname === '/api/projections/forecast') return route.fulfill({ json: [] });
    if (method === 'GET' && !pathname.startsWith('/api/plaid/')) return route.fulfill({ json: [] });
    unexpectedWrites.push(`${method} ${pathname}`);
    return route.abort();
  });
  await page.goto(mode === 'demo' ? '/login' : '/');
  if (mode === 'demo') await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return { requests, simulated, unexpectedWrites };
}

const presses = (mobile: boolean) => (button: Locator) => mobile ? button.tap() : button.click();

async function showFinances(page: Page, mobile: boolean) {
  const press = presses(mobile);
  if (mobile) await press(page.getByRole('button', { name: 'Toggle sidebar' }));
  await press(page.getByRole('navigation').getByRole('button', { name: /^Finances/ }));
  await expect(page.getByRole('heading', { name: 'Financial Goals', exact: true })).toBeVisible();
}

for (const width of [390, 1600]) {
  const mobile = width === 390;
  test.describe(`${width}px finance sync`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: mobile, isMobile: mobile });

    test('only syncs linked accounts and leaves recorded goal balances intact', async ({ page, baseURL }, info) => {
      test.setTimeout(90000);
      const { requests, simulated, unexpectedWrites } = await fixture(page, baseURL!, 'linked');
      const press = presses(mobile);
      await showFinances(page, mobile);
      const goal = page.getByRole('heading', { name: goalTitle, level: 3, exact: true });
      const fakeSync = page.getByRole('button', { name: 'Sync', exact: true });
      await expect(goal).toBeVisible();
      await expect(fakeSync).toHaveCount(0);
      for (const view of ['List view', 'Kanban view', 'Card view']) {
        await press(page.getByRole('main').getByRole('button', { name: view, exact: true }));
        if (view === 'Kanban view') await expect(page.getByRole('region', { name: 'Goal Kanban' })).toBeVisible();
        await expect(goal).toBeVisible();
        await expect(fakeSync).toHaveCount(0);
      }

      await press(page.getByRole('button', { name: 'Toggle accounts' }));
      await expect(page.getByRole('heading', { name: 'Bank accounts', exact: true })).toBeVisible();
      const all = page.getByRole('button', { name: 'Sync all accounts', exact: true });
      const individual = page.getByRole('button', { name: 'Sync account', exact: true });
      await expect(individual).toHaveCount(2);
      const start = requests.length;
      await press(all);
      await expect(page.getByText('2 accounts synced', { exact: true })).toHaveCount(1);
      const afterBulk = requests.slice(start);
      expect(afterBulk.filter(call => call.startsWith('POST /api/plaid/')).sort()).toEqual(synced.map(path => `POST ${path}`).sort());
      expect(afterBulk.filter(call => call === 'GET /api/plaid/accounts')).toHaveLength(2);
      expect(afterBulk).toEqual(expect.arrayContaining([
        'GET /api/projections/overview', 'GET /api/projections/cashflow', 'POST /api/projections/forecast',
      ]));
      await expect(page.getByText(/^\$1,650(?:\.00)?$/).first()).toBeVisible();
      await expect(page.getByText(/^\$2,750(?:\.00)?$/).first()).toBeVisible();
      await page.screenshot({ path: info.outputPath('account-refresh.png'), animations: 'disabled' });

      const singleStart = requests.length;
      await press(individual.first());
      await expect(page.getByText(/^\$2,100(?:\.00)?$/).first()).toBeVisible();
      expect(requests.slice(singleStart).filter(call => call.startsWith('POST /api/plaid/')).sort())
        .toEqual(synced.slice(0, 2).map(path => `POST ${path}`).sort());
      await expect(page.getByText('$9,876', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Demo balances are samples. No bank account is connected.')).toHaveCount(0);
      expect(simulated).toEqual([]);
      expect(unexpectedWrites).toEqual([]);
    });

    test('Demo explains its sample balance without syncing an account', async ({ page, baseURL }, info) => {
      const { requests, simulated } = await fixture(page, baseURL!, 'demo');
      await showFinances(page, mobile);
      const goal = page.getByRole('heading', { name: 'Emergency Fund', level: 3, exact: true });
      const card = goal.locator('xpath=ancestor::div[contains(@class,"glass-card")][1]');
      const balance = card.getByText('$18,500', { exact: true });
      await expect(balance).toBeVisible();
      await presses(mobile)(card.getByRole('button', { name: 'Sync', exact: true }));
      await expect(page.getByText('Demo balances are samples. No bank account is connected.')).toHaveCount(1);
      await expect(balance).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sync all accounts' })).toHaveCount(0);
      expect(requests).toEqual([]);
      expect(simulated).toEqual([]);
      await page.screenshot({ path: info.outputPath('demo-notice.png'), animations: 'disabled' });
    });
  });
}

test('cannot report a bulk sync success without linked accounts', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const { requests, unexpectedWrites } = await fixture(page, baseURL!, 'empty');
  await showFinances(page, false);
  await expect(page.getByText('0 linked accounts • 1 active goals', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sync all accounts' })).toBeDisabled();
  await expect(page.getByText(/accounts synced/)).toHaveCount(0);
  expect(requests.filter(call => call.startsWith('POST /api/plaid/'))).toEqual([]);
  expect(unexpectedWrites).toEqual([]);
});
