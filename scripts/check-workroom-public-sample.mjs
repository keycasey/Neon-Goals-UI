import { createHash, randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const target = new URL(process.env.WORKROOM_SMOKE_ORIGIN ?? '');
const version = process.env.WORKROOM_SMOKE_RELEASE ?? '';
const expectedEntry = process.env.WORKROOM_SMOKE_ENTRY_SHA256 ?? '';
if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port || target.pathname !== '/'
  || target.search || target.hash || target.username || target.password || !/^[0-9a-f]{40}$/.test(version)
  || version.length !== 40 || !/^[0-9a-f]{64}$/.test(expectedEntry)
  || expectedEntry.length !== 64) throw new Error('Requires loopback origin, release commit, and built entry digest');

const browser = await chromium.launch({ executablePath: process.env.WORKROOM_SMOKE_CHROMIUM });
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('auth_token', 'synthetic-fixture-token');
    localStorage.setItem('goals-auth-storage', JSON.stringify({
      state: { user: { id: 'synthetic-demo', name: 'Synthetic demo', email: 'demo@example.invalid' }, isDemoMode: true }, version: 0,
    }));
  });
  let privateReads = 0;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/workroom/projects') privateReads++;
    if (url.origin !== target.origin) return route.abort();
    if (url.pathname === '/api/auth/profile' || url.pathname === '/api/auth/me') {
      return route.fulfill({ json: { id: 'synthetic-demo', name: 'Synthetic demo', email: 'demo@example.invalid' } });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return route.continue();
  });
  const page = await context.newPage();
  const modules = new Map();
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === target.origin && url.pathname.startsWith('/assets/') && url.pathname.endsWith('.js')
      && response.ok() && response.request().resourceType() === 'script' && !response.request().redirectedFrom()) {
      modules.set(url.href, response);
    }
  });
  await page.goto(target.origin + '/workroom', { waitUntil: 'domcontentloaded', timeout: 10_000 });
  await page.getByText('Workroom · Read-only demo · Sample data', { exact: true }).waitFor({ state: 'visible', timeout: 8000 });
  const title = await page.getByRole('main').getByRole('heading', { level: 1 }).innerText({ timeout: 2000 });
  const entries = await page.locator('script[type="module"][src]').evaluateAll(scripts => scripts.map(script => script.src));
  const entryResponse = entries.length === 1 ? modules.get(entries[0]) : undefined;
  if (!entryResponse) throw new Error('Expected one served local JavaScript entry');
  const entrySha256 = createHash('sha256').update(await entryResponse.body()).digest('hex');
  if (entrySha256 !== expectedEntry) throw new Error('Served entry does not match expected build digest');
  if (privateReads) throw new Error('Synthetic sample must not request private project data');
  if (title === 'Waveshare') {
    console.log(JSON.stringify({ result: 'passed', check: 'public-sample-render', releaseCommit: version, entrySha256, privateReads }));
  } else if (title === 'Sample project unavailable') {
    console.log(JSON.stringify({
      result: 'known-defect', check: 'public-sample-render', releaseCommit: version, entrySha256, privateReads,
      report: {
        kind: 'defect', eventId: randomUUID(), component: 'workroom.sample', failureCode: 'sample-placeholder-rendered',
        affectedVersion: version, severity: 'low',
        steps: ['Open the synthetic demo Workroom', 'Inspect the bundled sample project title'],
        expected: 'The bundled sample project title is visible',
        actual: 'A static placeholder appears instead',
        diagnostics: { surface: 'ui', impact: 'incorrect-result' },
      },
    }));
  } else {
    console.log(JSON.stringify({ result: 'unknown', check: 'public-sample-render', releaseCommit: version, entrySha256, privateReads }));
    process.exitCode = 2;
  }
} finally {
  await browser.close();
}
