import { test, expect } from '@playwright/test';
import type { DecisionRequest, SubmitDecisionAnswer } from '../src/features/decisions/contract';
import { loginDemo } from './helpers';

for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const form = viewport.width > 800 ? 'desktop' : 'mobile';
  test(`launch decision and Workroom stay linked on ${form}`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    page.on('dialog', dialog => dialog.dismiss());
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const user = { id: 'fixture-owner', email: 'fixture@example.invalid', name: 'Fixture owner' };
      if (url.pathname.endsWith('/api/auth/demo')) return route.fulfill({ json: { access_token: 'fixture-only', user } });
      if (url.pathname.endsWith('/api/auth/me')) return route.fulfill({ json: user });
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
      return url.origin === new URL(info.project.use.baseURL ?? 'http://localhost:8080').origin
        ? route.continue() : route.abort();
    });
    await loginDemo(page);
    await expect(page.getByText(/Superseded/)).toBeVisible();
    if (form === 'mobile') {
      const explanation = await page.getByText('Replaced by the launch scope decision.').boundingBox();
      const fab = await page.getByRole('button', { name: 'Open chat' }).boundingBox();
      expect(explanation).not.toBeNull();
      expect(fab).not.toBeNull();
      expect(explanation!.x + explanation!.width).toBeLessThanOrEqual(fab!.x);
    }
    await expect(page.getByRole('button', { name: 'Review decision' })).toHaveCount(1);
    const commitment = page.getByRole('checkbox').first();
    const checkedBefore = await commitment.count() ? await commitment.isChecked() : undefined;
    await page.getByRole('button', { name: 'Review decision' }).click();
    const initialReview = page.getByRole('dialog');
    const draft = initialReview.getByRole('radio', { name: 'Landing page + signup' });
    await draft.check();
    await initialReview.getByRole('link', { name: 'Build the landing page' }).click();
    const linkedItem = page.getByRole('article', { name: 'Build the landing page' });
    await expect(linkedItem).toBeFocused();
    await expect(linkedItem).toBeInViewport();
    await page.goBack();
    await page.getByRole('button', { name: 'Review decision' }).click();
    await expect(draft).toBeChecked();
    await initialReview.getByRole('link', { name: 'Build the landing page' }).click();
    const waiting = page.getByRole('region', { name: 'Waiting' });
    await expect(waiting.getByText('Build the landing page')).toBeVisible();
    await waiting.getByRole('article', { name: 'Build the landing page' })
      .getByRole('link', { name: /What should the first launch include\?/ }).click();
    const review = page.getByRole('dialog');
    await expect(review.getByRole('heading', { name: 'What should the first launch include?' })).toBeFocused();
    await expect(draft).toBeChecked();
    await expect(review.getByRole('button', { name: 'Record decision' })).toBeEnabled();
    await review.getByRole('radio', { name: 'Landing page only' }).check();
    await page.screenshot({ path: info.outputPath(`today-${form}.png`), animations: 'disabled' });
    await review.getByRole('button', { name: 'Record decision' }).click();
    await expect(review.getByText('Decision recorded in the preview.')).toBeVisible();
    await expect(review.getByRole('button', { name: 'Record decision' })).toHaveCount(0);
    await review.getByRole('button', { name: 'Close review' }).click();
    if (checkedBefore !== undefined) expect(await commitment.isChecked()).toBe(checkedBefore);
    await page.getByRole('link', { name: 'View Workroom' }).click();
    const ready = page.getByRole('region', { name: 'Ready' });
    await expect(ready.getByText('Build the landing page')).toBeVisible();
    await expect(ready.getByText('Prepare the launch checklist')).toBeVisible();
    await expect(page.getByText('Linked work item')).toBeVisible();
    await expect(page.getByText('Nothing for you to do.', { exact: false })).toBeVisible();
    await expect(page.getByText('13 / 40 pts · 33%')).toBeVisible();
    await page.getByRole('button', { name: 'Neon', exact: true }).click();
    await expect(page.getByText('8 / 20 pts · 40%')).toBeVisible();
    await expect(ready.getByText('Prepare the launch checklist')).toHaveCount(0);
    await page.getByRole('button', { name: 'All workers' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: info.outputPath(`workroom-${form}.png`), fullPage: true, animations: 'disabled' });
  });
}

test('signed-in empty and failed reads do not render demo decisions or items', async ({ page, baseURL }) => {
  const ui = new URL(baseURL!).origin;
  let failing = true;
  await page.addInitScript(() => localStorage.setItem('auth_token', 'mock-signed-in'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: { id: 'mock-owner', name: 'Local owner', email: 'mock@example.test' } });
    if (url.pathname === '/api/goals') {
      const now = new Date().toISOString();
      return route.fulfill({ json: [{
        id: 'taskless-action', type: 'action', title: 'Taskless action', description: '',
        status: 'active', createdAt: now, updatedAt: now,
      }] });
    }
    if (url.pathname === '/api/decision-requests' || url.pathname === '/api/workroom/board') {
      if (failing) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
      return route.fulfill({ json: url.pathname.endsWith('/board') ? { items: [], workers: [] } : [] });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === ui ? route.continue() : route.abort();
  });
  await page.goto('/?today');
  await expect(page.getByText('Could not load decisions.')).toBeVisible();
  await expect(page.getByText('Taskless action').first()).toBeVisible();
  expect(await page.getByText(/Sample data/).count()).toBe(0);
  failing = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('No decisions yet.')).toBeVisible();
  failing = true;
  await page.goto('/workroom');
  await expect(page.getByText('Could not load Workroom.')).toBeVisible();
  expect(await page.getByText(/Sample data/).count()).toBe(0);
  failing = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('No work items yet.')).toBeVisible();
});

test('signed-in review shows the saved choice after a stale submission and reload', async ({ page, context, baseURL }) => {
  const ui = new URL(baseURL!).origin;
  const decisionId = 'website-homepage';
  const endpoint = `/api/decision-requests/${decisionId}`;
  const decisionUrl = `/?decision=${decisionId}`;
  const now = new Date().toISOString();
  const pending: DecisionRequest = {
    id: decisionId, goalId: 'launch-a-website', status: 'pending', version: 1,
    requester: { workerId: 'worker-1', displayName: 'Neon', portraitUrl: null },
    prompt: 'What should the homepage include?', reason: 'Unblock the homepage.',
    options: [{ id: 'minimal', label: 'Minimal' }, { id: 'full', label: 'Full' }],
    affectedWork: [{ id: 'build-homepage', title: 'Build homepage', status: 'blocked' }],
    createdAt: now, answer: null, supersededById: null,
  };
  test.setTimeout(60_000);
  let saved: DecisionRequest = pending;
  const user = { id: 'mock-owner', name: 'Local owner', email: 'mock@example.test' };
  await context.addInitScript(profile => {
    localStorage.setItem('auth_token', 'mock-signed-in');
    localStorage.setItem('goals-auth-storage', JSON.stringify({ state: { user: profile, isDemoMode: false }, version: 0 }));
  }, user);
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname === '/api/decision-requests') return route.fulfill({ json: [saved] });
    if (url.pathname === endpoint) return route.fulfill({ json: saved });
    if (url.pathname === `${endpoint}/answer` && request.method() === 'POST') {
      const input = request.postDataJSON() as SubmitDecisionAnswer;
      if (saved.status !== 'pending' || input.version !== saved.version) {
        return route.fulfill({ status: 409, json: { message: 'Stale version' } });
      }
      saved = { ...pending, status: 'answered', version: 2, answer: { optionId: input.optionId, answeredAt: now } };
      return route.fulfill({ json: saved });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === ui ? route.continue() : route.abort();
  });
  const secondTab = await context.newPage();
  await Promise.all([page.goto(decisionUrl), secondTab.goto(decisionUrl)]);
  const firstReview = page.getByRole('dialog');
  const secondReview = secondTab.getByRole('dialog');
  await secondReview.getByRole('radio', { name: 'Full' }).check();
  await firstReview.getByRole('radio', { name: 'Minimal' }).check();
  await firstReview.getByRole('button', { name: 'Record decision' }).click();
  await expect(firstReview.getByText('Saved choice: Minimal')).toBeVisible();

  await secondReview.getByRole('button', { name: 'Record decision' }).click();
  await expect(secondReview.getByText('This request is no longer current. Check the refreshed decision.')).toBeVisible();
  await expect(secondReview.getByRole('heading', { name: 'Answered' })).toBeVisible();
  await expect(secondReview.getByText('Saved choice: Minimal')).toBeVisible();
  await expect(secondReview.getByRole('radio')).toHaveCount(0);

  await secondTab.reload();
  await expect(secondReview.getByRole('heading', { name: 'Answered' })).toBeVisible();
  await expect(secondReview.getByText('Saved choice: Minimal')).toBeVisible();
  await expect(secondReview.getByRole('link', { name: 'Build homepage' })).toBeVisible();
  await expect(secondReview.getByRole('button', { name: 'Record decision' })).toHaveCount(0);
});

test('Workroom cards distinguish current and obsolete linked decisions', async ({ page, context, baseURL }) => {
  const ui = new URL(baseURL!).origin;
  const now = new Date().toISOString();
  const pending: DecisionRequest = {
    id: 'website-homepage', goalId: 'launch-a-website', status: 'pending', version: 1,
    requester: { workerId: 'neon-design', displayName: 'Neon', portraitUrl: null },
    prompt: 'Which homepage direction should we ship?', reason: 'Design and build are waiting.',
    options: [{ id: 'editorial', label: 'Editorial' }, { id: 'minimal', label: 'Minimal' }],
    affectedWork: [{ id: 'build-homepage', title: 'Build homepage', status: 'blocked' }],
    createdAt: now, answer: null, supersededById: null,
  };
  const obsolete: DecisionRequest = {
    ...pending, id: 'website-homepage-obsolete', version: 2, status: 'superseded',
    prompt: 'Obsolete: choose a splash page', supersededById: 'website-homepage',
  };
  const answered: DecisionRequest = {
    ...pending, id: 'website-homepage-answered', version: 2, status: 'answered',
    answer: { optionId: 'editorial', answeredAt: now },
  };
  const user = { id: 'mock-owner', name: 'Local owner', email: 'mock@example.test' };
  await context.addInitScript(profile => {
    localStorage.setItem('auth_token', 'mock-signed-in');
    localStorage.setItem('goals-auth-storage', JSON.stringify({ state: { user: profile, isDemoMode: false }, version: 0 }));
  }, user);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    if (url.pathname === '/api/decision-requests') return route.fulfill({ json: [pending, obsolete, answered] });
    if (url.pathname === '/api/workroom/board') return route.fulfill({ json: {
      items: [
        { id: 'build-homepage', title: 'Build homepage', goalId: 'launch-a-website', points: 8,
          assignedWorkerId: 'neon-build', status: 'blocked',
          decisionRequestIds: ['website-homepage', 'website-homepage-obsolete', 'website-homepage-answered'] },
      ],
      workers: [{ workerId: 'neon-build', displayName: 'Neon', portraitUrl: null,
        assignedUnfinishedPoints: 8, capacityPoints: 16 }],
    } });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
    return url.origin === ui ? route.continue() : route.abort();
  });
  await page.goto('/workroom');
  const card = page.getByRole('article', { name: 'Build homepage' });
  const links = card.getByRole('link');
  await expect(links).toHaveCount(3);
  await expect(links.nth(0)).toHaveText('Which homepage direction should we ship? · Needs your decision');
  await expect(links.nth(1)).toHaveText('Obsolete: choose a splash page · Superseded');
  await expect(links.nth(2)).toHaveText('Which homepage direction should we ship? · Answered · Editorial');
  await expect(links.nth(0)).toHaveAttribute('aria-label', 'Which homepage direction should we ship? · Needs your decision');
  await expect(links.nth(1)).toHaveAttribute('aria-label', 'Obsolete: choose a splash page · Superseded');
  await expect(links.nth(2)).toHaveAttribute('aria-label', 'Which homepage direction should we ship? · Answered · Editorial');
  await expect(links.nth(1)).toHaveAttribute('href', '/?decision=website-homepage-obsolete');
  await expect(links.nth(2)).toHaveAttribute('href', '/?decision=website-homepage-answered');
  await expect(links.nth(0)).toHaveAttribute('href', '/?decision=website-homepage');
  await page.screenshot({ path: 'test-results/workroom-linked-decisions.png', fullPage: true, animations: 'disabled' });
});
