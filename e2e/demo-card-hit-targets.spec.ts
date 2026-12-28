import { expect, test, type Locator, type Page } from '@playwright/test';

async function enterDemo(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const requests: string[] = [];
  const user = { id: 'demo-card-targets', name: 'Demo User', email: 'demo@example.test' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/demo' && route.request().method() === 'POST') {
      return route.fulfill({ status: 201, json: { access_token: 'demo-card-targets-test', user } });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname.startsWith('/api/')) requests.push(route.request().method() + ' ' + url.pathname);
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Start with Demo Mode' }).click();
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  return requests;
}

async function chooseCategory(page: Page, name: RegExp, touch: boolean) {
  const category = page.getByRole('navigation').getByRole('button', { name });
  if (touch) {
    await page.getByRole('button', { name: 'Toggle sidebar' }).tap();
    await category.tap();
  } else {
    await category.click();
  }
}

const heading = (page: Page, title: string, level = 3) => page.getByRole('heading', { name: title, level, exact: true });
const card = (page: Page, title: string, level = 3) => page.locator('.glass-card').filter({ has: heading(page, title, level) });

async function titleIsClear(title: Locator) {
  await title.scrollIntoViewIfNeeded();
  await expect.poll(() => title.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const blocked = Array.from(range.getClientRects()).flatMap(rect =>
      [0.15, 0.5, 0.85].map(ratio => {
        const hit = document.elementFromPoint(rect.left + rect.width * ratio, rect.top + rect.height / 2);
        return hit && el.contains(hit) ? null : hit?.closest('button')?.getAttribute('aria-label') ?? hit?.tagName ?? 'outside viewport';
      })
    ).filter(Boolean);
    return blocked;
  }), { message: 'Every title line should hit its own heading, never an action button' }).toEqual([]);
}

async function distinctControls(container: Locator, names: string[]) {
  for (const name of names) {
    const control = container.getByRole(name === 'Buy' ? 'link' : 'button', { name, exact: true });
    await expect(control).toBeVisible();
    await control.scrollIntoViewIfNeeded();
    await expect.poll(() => control.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      let opacity = 1;
      for (let node: Element | null = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      return { usable: rect.width >= 43.9 && rect.height >= 43.9 && !!hit && el.contains(hit), visible: opacity >= 0.99 };
    })).toEqual({ usable: true, visible: true });
  }
}

for (const width of [390, 1280, 1440, 1600, 1920]) {
  const touch = width === 390;
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });

    test('title hit targets open Action and Finance detail from Cards', async ({ page, baseURL }, info) => {
      const requests = await enterDemo(page, baseURL!);
      for (const goal of [
        { category: /^Actions/, title: 'Learn Japanese', id: 'action-1' },
        { category: /^Finances/, title: 'Down Payment on House', id: 'finance-2' },
      ]) {
        await chooseCategory(page, goal.category, touch);
        const title = heading(page, goal.title);
        await expect(title).toBeVisible();
        if (!touch) await page.mouse.move(1, 1);
        await titleIsClear(title);
        if (width === 1600 && goal.id === 'action-1') {
          await page.screenshot({ path: info.outputPath('cards-1600.png'), animations: 'disabled', timeout: 8000 });
        }
        if (touch) await title.tap();
        else await title.click();
        await expect(page).toHaveURL(new RegExp('/goals/' + goal.id + '$'));
        await expect(heading(page, goal.title, 1)).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL('/');
      }
      expect(requests).toEqual([]);
    });

    test('Action and Finance controls stay visible, separate and keyboard reachable', async ({ page, baseURL }) => {
      const requests = await enterDemo(page, baseURL!);
      await chooseCategory(page, /^Actions/, touch);
      const japanese = card(page, 'Learn Japanese');
      await distinctControls(japanese, ['Archive', 'Delete']);
      await japanese.getByRole('button', { name: 'Archive', exact: true }).focus();
      await page.keyboard.press('Tab');
      await expect(japanese.getByRole('button', { name: 'Delete', exact: true })).toBeFocused();
      await chooseCategory(page, /^Finances/, touch);
      const finance = card(page, 'Down Payment on House');
      await distinctControls(finance, ['Sync', 'Archive', 'Delete']);
      expect(requests).toEqual([]);
    });
  });
}

test('item, group and expanded stack keep visible, separate controls at phone width', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const requests = await enterDemo(page, baseURL!);
  await page.getByRole('button', { name: 'Toggle sidebar' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /^Product Research/ }).click();
  const item = 'Sony WH-1000XM5 Headphones';
  await titleIsClear(heading(page, item));
  await distinctControls(card(page, item), ['Archive', 'Delete']);
  await card(page, 'Longboard Build').getByRole('button', { name: 'Expand', exact: true }).click();
  await titleIsClear(heading(page, 'Longboard Deck', 4));
  await distinctControls(card(page, 'Longboard Deck', 4), ['Buy', 'Archive', 'Delete']);

  await page.getByRole('button', { name: 'Toggle sidebar' }).click();
  await page.getByRole('navigation').getByRole('button', { name: /^All Goals/ }).click();
  const group = 'Custom Longboard Build';
  await titleIsClear(heading(page, group));
  await distinctControls(card(page, group), ['Archive', 'Delete']);
  expect(requests).toEqual([]);
});
