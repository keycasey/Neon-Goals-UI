import { expect, test } from '@playwright/test';

const streamPath = '/api/ai/overview/chat/stream';
const stopPath = '/api/ai/overview/chat/stop';
const fallbackPath = '/api/ai/overview/chat';
const sse = (content: string) => ({
  contentType: 'text/event-stream',
  body: 'data: ' + JSON.stringify({ content, done: true }) + '\n\n',
});

function gate() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { wait, release };
}

for (const width of [390, 1440]) {
  test.describe(`Today Stop at ${width}px`, () => {
    const hasTouch = width === 390;
    test.use({ viewport: { width, height: hasTouch ? 844 : 950 }, hasTouch });

    test('aborts the held reply, restores input, and lets the next reply finish', async ({ page, baseURL }, testInfo) => {
      const origin = new URL(baseURL!).origin;
      const old = gate();
      const next = gate();
      const calls: string[] = [];
      const first = 'Plan a short walk';
      const second = 'Plan a short stretch';
      const user = { id: 'signed-in-stop-fixture', name: 'Fixture User', email: 'stop@example.test' };
      await page.addInitScript(() => localStorage.setItem('auth_token', 'test-stop-token'));
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
        if (url.pathname === streamPath) {
          const prompt = route.request().postDataJSON().message;
          calls.push(prompt);
          await (prompt === first ? old.wait : next.wait);
          return route.fulfill(sse(prompt === first ? 'LATE_REPLY_15' : 'A fresh reply')).catch(() => {});
        }
        if (url.pathname === stopPath) {
          calls.push('stop');
          return route.fulfill({ json: { stopped: true } });
        }
        if (url.pathname === fallbackPath) {
          calls.push('fallback');
          return route.fulfill({ json: { content: 'Unexpected fallback' } });
        }
        if (url.pathname.startsWith('/api/')) {
          return method === 'GET' ? route.fulfill({ json: [] }) : route.abort();
        }
        return url.origin === origin ? route.continue() : route.abort();
      });
      const composer = page.getByRole('textbox', { name: 'Ask me anything...' }).filter({ visible: true });
      const stopButton = page.getByTitle('Stop generating').filter({ visible: true });
      const press = (button: typeof stopButton) => hasTouch ? button.tap() : button.click();
      const capture = (name: string) => page.screenshot({ path: testInfo.outputPath(name + '.png'), animations: 'disabled' });
      try {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
        await press(page.getByRole('button', { name: 'Open chat', exact: true }));
        await composer.fill(first);
        await composer.press('Enter');
        await expect.poll(() => calls.slice()).toEqual([first]);
        await expect(stopButton).toBeVisible();
        await expect(composer).toBeDisabled();
        await capture('before-stop');
        const abort = page.waitForEvent('requestfailed', {
          predicate: req => new URL(req.url()).pathname === streamPath && req.postDataJSON().message === first,
          timeout: 3000,
        }).then(req => req.failure()?.errorText ?? '', () => '');
        await press(stopButton);
        await expect.soft(composer).toBeEnabled({ timeout: 1500 });
        await expect.soft(stopButton).toBeHidden({ timeout: 1500 });
        expect.soft(calls).toEqual([first]);
        expect.soft(await abort, 'first browser fetch was cancelled').toMatch(/abort/i);
        await capture('after-stop');
        if (await composer.isDisabled()) {
          old.release();
          await expect.soft(page.getByText('LATE_REPLY_15')).toHaveCount(0, { timeout: 2500 });
          return;
        }
        await composer.fill(second);
        await composer.press('Enter');
        await expect(page.getByText(second, { exact: true }).filter({ visible: true })).toHaveCount(1);
        await expect.poll(() => calls.slice()).toEqual([first, second]);
        old.release();
        await expect(composer).toBeDisabled();
        next.release();
        await expect(page.getByText('A fresh reply', { exact: true }).filter({ visible: true })).toHaveCount(1);
        await expect(composer).toBeEnabled();
        await expect(page.getByText('LATE_REPLY_15')).toHaveCount(0);
        await expect(page.getByText('Unexpected fallback')).toHaveCount(0);
        expect(calls).toEqual([first, second]);
        await capture('new-reply');
      } finally {
        old.release();
        next.release();
      }
    });
  });
}
