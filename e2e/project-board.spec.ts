import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Run against a local VITE_WORKROOM_PROJECTS_ENABLED=true build and a disposable owner response.
const snapshot = process.env.WORKROOM_BOARD_TEST_JSON;
for (const width of [1440,390]) {
  test('project task retains its ID and assignee across reload at '+width, async ({page,context,baseURL})=>{
    test.skip(!snapshot, 'Requires the isolated project board response');
    const board=JSON.parse(readFileSync(snapshot!, 'utf8'));
    const item=board.items[0];
    expect(item.status).toBe('in_progress');
    const agent=board.workers.find(w=>w.workerId===item.assignedWorkerId);
    const profile={id:'mock-owner',name:'Local owner',email:'mock@example.invalid'};
    await page.setViewportSize({width,height:900});
    await context.addInitScript(user=>{
      localStorage.setItem('auth_token','mock-signed-in');
      localStorage.setItem('goals-auth-storage',JSON.stringify({state:{user,isDemoMode:false},version:0}));
    },profile);
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.pathname==='/api/auth/me') return route.fulfill({json:profile});
      if(url.pathname==='/api/workroom/board' && url.search==='?projects=1') return route.fulfill({json:board});
      if(url.pathname.startsWith('/api/')) return route.fulfill({json:[]});
      return url.origin===new URL(baseURL!).origin ? route.continue():route.abort();
    });
    await page.goto('/workroom?item='+encodeURIComponent(item.id));
    for(const n of [0,1]){
      if(n) await page.reload();
      const card=page.getByRole('article',{name:item.title,exact:true});
      await expect(card).toHaveCount(1);
      await expect(card).toHaveAttribute('data-work-item-id',item.id);
      await expect(page.getByRole('region',{name:'In progress'}).getByRole('article',{name:item.title})).toHaveCount(1);
      await expect(card).toContainText(agent.displayName);
      await expect(card).toContainText('Not estimated');
      await expect(card).toContainText(item.projectTitle);
      const worker=page.getByRole('button',{name:agent.displayName,exact:true});
      await worker.click();
      await expect(worker).toHaveAttribute('aria-pressed','true');
      await expect(card).toBeVisible();
      await expect(page.getByText('Capacity not configured')).toBeVisible();
    }
  });
}
