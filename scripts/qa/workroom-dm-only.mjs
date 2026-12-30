// Run from the DM-only build directory. No live Discord or Neon requests.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
try {
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  const origin='https://goals.keycasey.com', path='/settings/workroom/discord/callback';
  const requests=[];
  await page.addInitScript(()=>{
    sessionStorage.setItem('workroom.oauth.tab','t'.repeat(43));
    localStorage.setItem('auth_token','fixture');
  });
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin && u.pathname===path)return route.fulfill({path:'dist/index.html'});
    if(u.origin===origin && u.pathname.startsWith('/assets/'))return route.fulfill({path:resolve('dist',u.pathname.slice(1))});
    if(u.origin===origin && ['/favicon-16x16.png','/favicon-32x32.png','/favicon.ico'].includes(u.pathname)
      && !u.search && !route.request().headers().referer && !route.request().headers().authorization)
      return route.fulfill({path:resolve('dist',u.pathname.slice(1))});
    requests.push(u.pathname);
    return route.abort();
  });
  await page.goto(origin+path+'?code=fixture&state='+'a'.repeat(43));
  await page.getByText(/Pairing unavailable/).waitFor();
  assert.equal(page.url(),origin+path);
  assert.deepEqual(requests,[]);
  console.log('PASS DM-only callback scrubbed, no OAuth exchange');
} finally {await browser.close();}
