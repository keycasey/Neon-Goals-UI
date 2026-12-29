// Run against a pairing-only dist build. No live network or credentials.
import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'});
const origin = 'https://goals.keycasey.com';
const path = '/settings/workroom/discord/callback';
const state = 'a'.repeat(43);
const transactionId = '11111111-2222-4333-8444-555555555555';
const confirmation = 'b'.repeat(43);
try {
  for (const mode of ['normal','signed-out','different-session','logout-before-confirm','duplicate-state','missing-tab']) {
    const page = await browser.newPage({serviceWorkers:'block',viewport:{width:375,height:812}});
    page.setDefaultTimeout(6000);
    const actions = [], unexpected = [];
    await page.addInitScript(mode=>{
      if(mode!=='missing-tab') sessionStorage.setItem('workroom.oauth.tab','t'.repeat(43));
      if(mode!=='signed-out') localStorage.setItem('auth_token',mode==='different-session'?'other':'original');
    },mode);
    await page.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if(req.resourceType()!=='document') {
        assert.equal(req.headers().referer,undefined);
        assert.ok(!url.href.includes(state) && !url.href.includes('code='));
      }
      if(url.href==='https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@300;400;500;600&display=swap') {
        assert.equal(req.headers().authorization,undefined);
        return route.fulfill({contentType:'text/css',body:''});
      }
      if(url.origin===origin) {
        if(['/favicon-16x16.png','/favicon-32x32.png','/favicon.ico'].includes(url.pathname)) {
          assert.equal(req.headers().authorization,undefined);
          return route.fulfill({path:'dist'+url.pathname});
        }
        if(url.pathname===path) return route.fulfill({path:'dist/index.html'});
        if(url.pathname.startsWith('/assets/')) return route.fulfill({path:resolve('dist',url.pathname.slice(1))});
        if(url.pathname==='/api/team-access/projects/pilot/pairing/settings') {
          assert.equal(req.method(),'POST');
          assert.equal(req.headers().referer,undefined);
          const body=req.postDataJSON();
          actions.push(body.action);
          if(req.headers().authorization==='Bearer other') return route.fulfill({status:404,json:{}});
          assert.equal(req.headers().authorization,'Bearer original');
          if(body.action==='exchange') {
            assert.deepEqual(body,{action:'exchange',tabKey:'t'.repeat(43),code:'fixture',state});
            return route.fulfill({json:{transactionId,confirmation,validUntilMs:Date.now()+50000}});
          }
          assert.deepEqual(body,{action:'confirm',transactionId,confirmation});
          return route.fulfill({json:{paired:true}});
        }
      }
      if(req.resourceType()!=='image' && req.resourceType()!=='font') unexpected.push(url.pathname);
      return route.abort();
    });
    await page.goto(origin+path+'?code=fixture&state='+state+(mode==='duplicate-state'?'&state='+state:''));
    const button=page.getByRole('button',{name:'Confirm pairing'});
    if(mode==='normal'||mode==='logout-before-confirm') {
      await button.waitFor();
      assert.deepEqual(actions,['exchange']);
      if(mode==='logout-before-confirm') await page.evaluate(()=>localStorage.clear());
      await button.click();
    }
    await page.getByText(mode==='normal'?/Owner paired/:/Could not verify/).waitFor();
    assert.equal(page.url(),origin+path);
    assert.deepEqual(actions,mode==='normal'?['exchange','confirm']:['signed-out','duplicate-state','missing-tab'].includes(mode)?[]:['exchange']);
    assert.deepEqual(unexpected,[]);
    console.log(mode,'passed');
    await page.close();
  }
} finally { await browser.close(); }
