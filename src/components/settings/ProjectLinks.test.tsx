import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {apiClient} from '@/services/apiClient';
import {ProjectLinks} from './ProjectLinks';

vi.mock('@/store/useAuthStore',()=>({
 useAuthStore:(select:(s:{user:{id:string};isDemoMode:boolean})=>unknown)=>select({user:{id:'owner'},isDemoMode:false}),
}));
const endpoint='/team-access/projects';
const thread='123456789123456789';
const expiresAt=new Date(Date.now()+60*60_000).toISOString();
const claimExpiresAt=new Date(Date.now()+15*60_000).toISOString();
function options(eligible:boolean,active:boolean){
 return {projects:[{id:'project',title:'Fixture',agentGrants:[{
  id:'grant',discordConversationId:thread,expiresAt,revokedAt:null,
  ...(eligible?{claimMemberId:'member'}:{}),...(active?{claimExpiresAt}:{}),
 }]}],agents:[{memberId:'member',conversationId:thread}]};
}
afterEach(()=>{cleanup();vi.restoreAllMocks()});

it('separates claim review, explicit confirmation, and revocation from the read link',async()=>{
 let active=false;
 vi.spyOn(apiClient,'get').mockImplementation(async()=>options(true,active));
 const post=vi.spyOn(apiClient,'post').mockImplementation(async(path,body)=>{
  if(path===endpoint+'/claim/review'){
   expect(body).toEqual({grantId:'grant',projectId:'project',memberId:'member'});
   return {reviewId:'review',grantId:'grant',projectId:'project',title:'Fixture',conversationId:thread,expiresAt:claimExpiresAt,operations:['claim']};
  }
  if(path===endpoint+'/claim/confirm'){
   expect(body).toEqual({reviewId:'review',action:'allow_project_claim'});
   active=true;
  }else if(path===endpoint+'/claim/revoke'){
   expect(body).toEqual({grantId:'grant',projectId:'project',action:'revoke_project_claim'});
   active=false;
  }else throw new Error('Unexpected write');
  return {ok:true};
 });
 const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
 render(<ProjectLinks/>);
 const button=(name:string)=>screen.findByRole('button',{name:new RegExp('^'+name+'$')});
 fireEvent.click(await button('Review claim access'));
 expect(await button('Allow claim access')).toBeVisible();
 expect(screen.getByText(/does not claim a task now/)).toBeVisible();
 fireEvent.click(await button('Cancel'));
 expect(post).toHaveBeenCalledTimes(1);
 fireEvent.click(await button('Review claim access'));
 fireEvent.click(await button('Allow claim access'));
 expect(await screen.findByRole('status')).toHaveTextContent('No task was claimed.');
 fireEvent.click(await button('Revoke claim access'));
 expect(post).toHaveBeenCalledTimes(3);
 fireEvent.click(await button('Revoke claim access'));
 expect(await screen.findByText(/Read access is unchanged/)).toBeVisible();
 expect(confirm).toHaveBeenCalledWith(expect.stringContaining('does not release an existing lease'));
 expect(await button('Unlink conversation')).toBeVisible();
 expect(within(screen.getByRole('region',{name:'Workroom access'})).getByText(/Read access until/)).toBeVisible();
 expect(post.mock.calls.map(([path])=>path)).toEqual([
  endpoint+'/claim/review',endpoint+'/claim/review',endpoint+'/claim/confirm',endpoint+'/claim/revoke',
 ]);
});

it('does not offer claim review on a read-only or unconfigured pilot grant',async()=>{
 vi.spyOn(apiClient,'get').mockResolvedValue(options(false,false));
 render(<ProjectLinks/>);
 expect(await screen.findByRole('button',{name:'Unlink conversation'})).toBeVisible();
 expect(screen.queryByRole('button',{name:'Review claim access'})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Revoke claim access'})).not.toBeInTheDocument();
});

const filingPreview={reviewId:'review',grantId:'grant',projectId:'project',title:'Fixture',
 conversationId:thread,expiresAt,operations:['epic','create']};
function filingOptions(active=false){
 const result=options(false,false);
 Object.assign(result.projects[0].agentGrants[0],active?{canCreateTasks:true}:{creationMemberId:'member'});
 return result;
}
it('requires explicit filing consent and revokes it without unlinking reads',async()=>{
 let active=false;
 vi.spyOn(apiClient,'get').mockImplementation(async()=>filingOptions(active));
 const post=vi.spyOn(apiClient,'post').mockImplementation(async path=>{
  if(path===endpoint+'/creation/review')return filingPreview;
  active=path===endpoint+'/creation/confirm';
  return {ok:true};
 });
 vi.spyOn(window,'confirm').mockReturnValue(true);
 render(<ProjectLinks/>);
 const click=async(name:string)=>fireEvent.click(await screen.findByRole('button',{name}));
 await click('Review filing access');
 expect(await screen.findByText(/file unassigned Work Items/)).toHaveTextContent(thread);
 await click('Cancel');
 expect(post).toHaveBeenCalledTimes(1);
 await click('Review filing access');
 await click('Allow filing access');
 await click('Revoke filing access');
 expect(await screen.findByText(/Read access is unchanged/)).toBeVisible();
 expect(await screen.findByText(/Read access until/)).toBeVisible();
 const review=[endpoint+'/creation/review',{projectId:'project',grantId:'grant',memberId:'member'}];
 expect(post.mock.calls).toEqual([review,review,
  [endpoint+'/creation/confirm',{reviewId:'review',action:'allow_project_creation'}],
  [endpoint+'/creation/revoke',{projectId:'project',grantId:'grant',action:'revoke_project_creation'}]]);
});

it.each([{conversationId:'another'},{grantId:'another'},{projectId:'another'},{operations:['epic','create','assign']}])(
 'rejects a changed filing preview %j',async change=>{
 vi.spyOn(apiClient,'get').mockResolvedValue(filingOptions());
 const post=vi.spyOn(apiClient,'post').mockResolvedValue({...filingPreview,...change});
 render(<ProjectLinks/>);
 fireEvent.click(await screen.findByRole('button',{name:'Review filing access'}));
 expect(await screen.findByRole('status')).toHaveTextContent('Could not verify');
 expect(screen.queryByRole('button',{name:'Allow filing access'})).toBeNull();
 expect(post).toHaveBeenCalledTimes(1);
});
