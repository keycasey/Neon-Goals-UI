import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test.describe(`Demo Today chat at ${width}px`, () => {
    const hasTouch = width === 390;
    test.use({ viewport: { width, height: hasTouch ? 844 : 950 }, hasTouch });

    test('answers locally from Today and after opening Learn Japanese', async ({ page, baseURL }, testInfo) => {
      const origin = new URL(baseURL!).origin;
      const attempts: string[] = [];
      let demoLogins = 0;
      const user = { id: 'today-chat-demo', name: 'Demo User', email: 'demo@example.test' };
      await page.route('**/*', route => {
        const { origin: requestOrigin, pathname } = new URL(route.request().url());
        const method = route.request().method();
        if (pathname === '/api/auth/demo' && method === 'POST') {
          demoLogins++;
          return route.fulfill({ status: 201, json: { access_token: 'today-demo-test', user } });
        }
        if (pathname === '/api/auth/me' && method === 'GET') return route.fulfill({ json: user });
        if (pathname.startsWith('/api/')) {
          attempts.push(`${method} ${pathname}`);
          return route.abort();
        }
        return requestOrigin === origin ? route.continue() : route.abort();
      });

      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const click = (name: string) => hasTouch ? button(name).tap() : button(name).click();
      const composer = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
      const visible = (text: string | RegExp) => page.getByText(text, { exact: true }).filter({ visible: true });
      await page.goto('/login');
      await click('Start with Demo Mode');
      await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
      expect(demoLogins).toBe(1);

      async function send(prompt: string, capture: string) {
        await click('Open chat');
        await expect(composer).toBeVisible();
        await composer.fill(prompt);
        await composer.press('Enter');
        await expect(visible(prompt)).toHaveCount(1);
        await expect(composer).toBeEnabled();
        await expect.soft(visible(/^(Demo reply:|I'm picking up what you're putting down)/).last()).toBeVisible({ timeout: 3000 });
        await page.screenshot({ path: testInfo.outputPath(capture), animations: 'disabled' });
      }

      await send('Practice kanji tonight', 'today.png');
      expect.soft(attempts.slice(), 'API attempts from Today').toEqual([]);
      await expect.soft(visible(/^Demo reply: Try a 10-minute kanji review:/)).toHaveCount(1);
      await click('Close chat');
      await expect(composer).toBeHidden();
      await click('Learn Japanese');
      await expect(button('Learn 500 kanji characters')).toBeVisible();

      const firstCount = attempts.length;
      await send('Make a short review plan', 'learn-japanese.png');
      expect.soft(attempts.slice(firstCount), 'API attempts after opening Learn Japanese').toEqual([]);
      await expect(composer).toBeEnabled();
      await expect(page.getByTitle('Stop generating').filter({ visible: true })).toHaveCount(0);
      await expect(visible('Practice kanji tonight')).toHaveCount(1);
      await expect(visible(/^Demo reply:/)).toHaveCount(2);
      await expect(visible(/^Demo reply: Pick one task on Today/)).toHaveCount(1);
      expect(attempts).toEqual([]);
    });
  });
}
