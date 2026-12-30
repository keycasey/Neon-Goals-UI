// Run with a pairing-enabled dist build. No real credentials or network.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
const origin = 'https://goals.keycasey.com';
const path = '/settings/workroom/discord/callback';
try {
  for (const mode of ['missing-tab','sessionStorage','localStorage','script']) {
    const page = await browser.newPage({serviceWorkers:'block'});
    const failures = [];
    page.on('pageerror', error => failures.push(error.name));
    if (mode.endsWith('Storage')) await page.addInitScript(key => {
      Object.defineProperty(window,key,{get(){throw new DOMException('denied','SecurityError')}});
    },mode);
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin || url.pathname.startsWith('/api/')) failures.push('unexpected destination');
      if (req.resourceType() !== 'document' && (req.headers().referer || /probeCode|Q{43}/.test(req.url())))
        failures.push('unexpected referrer or query');
      if (url.origin !== origin) return route.abort();
      if (url.pathname === path) return route.fulfill({path:'dist/index.html'});
      if (mode === 'script' && req.resourceType() === 'script') return route.abort();
      if (url.pathname.startsWith('/assets/')) return route.fulfill({path:resolve('dist',url.pathname.slice(1))});
      return route.abort();
    });
    await page.goto(origin+path+'?code=probeCode&state='+'Q'.repeat(43));
    await page.waitForLoadState('networkidle');
    assert.equal(page.url(),origin+path);
    assert.equal(await page.locator('a[href="/settings"]').count(),1);
    assert.deepEqual(failures,[]);
    await page.close();
    console.log(mode,'passed');
  }
} finally { await browser.close(); }
