import {useState,useEffect} from 'react';
import {ApiClientError,apiClient} from '@/services/apiClient';
import {Button} from '@/components/ui/button';
import {useAuthStore} from '@/store/useAuthStore';
import {z} from 'zod';

const endpoint='/team-access/projects';
const options=z.object({
 projects:z.array(z.object({id:z.string(),title:z.string(),agentGrants:z.array(z.object({
 id:z.string(),discordConversationId:z.string(),expiresAt:z.string(),revokedAt:z.string().nullable(),
 creationMemberId:z.string().optional(),canCreateTasks:z.boolean().optional(),
 claimMemberId:z.string().optional(),claimExpiresAt:z.string().optional()
 }))})),
 agents:z.array(z.object({memberId:z.string(),conversationId:z.string()}))
});
const readPreview=z.object({reviewId:z.string(),projectId:z.string(),title:z.string(),conversationId:z.string(),expiresAt:z.string(),operations:z.tuple([z.literal('list'),z.literal('get')])});

const claimPreview=readPreview.extend({grantId:z.string(),operations:z.tuple([z.literal('claim')])});
const creationPreview=claimPreview.extend({operations:z.tuple([z.literal('epic'),z.literal('create')])});
type Review={kind:'creation';data:z.infer<typeof creationPreview>}|{kind:'read';data:z.infer<typeof readPreview>}|{kind:'claim';data:z.infer<typeof claimPreview>};

export function ProjectLinks(){
 const owner=useAuthStore(s=>s.isDemoMode?undefined:s.user?.id);
 return owner?<Panel key={owner}/>:null;
}
function Panel(){
 const [data,setData]=useState<z.infer<typeof options>>();
 const [review,setReview]=useState<Review>();
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [version,refresh]=useState(0);
 const [project,setProject]=useState('');
 const [agent,setAgent]=useState('');
 useEffect(()=>{
  let current=true;
  apiClient.get(endpoint).then(v=>options.parse(v)).then(v=>{if(current)setData(v)}).catch(e=>{
    if(current&&!(e instanceof ApiClientError&&e.status===404))setMessage('Could not load Workroom access.');
  });
  return ()=>{current=false};
 },[version]);
 function reload(){setReview(undefined);setData(undefined);setAgent('');setProject('');refresh(v=>v+1)}
 async function submit(action:'review'|'confirm'|'revoke'|'claim/review'|'claim/confirm'|'claim/revoke'|'creation/review'|'creation/confirm'|'creation/revoke',body:object){
  setBusy(true);setMessage('');
  try{
   const value=await apiClient.post(endpoint+'/'+action,body);
   if(action==='review')setReview({kind:'read',data:readPreview.parse(value)});
   else if(action==='claim/review')setReview({kind:'claim',data:claimPreview.parse(value)});
   else if(action==='creation/review'){
    const preview=creationPreview.parse(value);
    const project=data?.projects.find(p=>p.id===preview.projectId);
    const grant=project?.agentGrants.find(g=>g.id===preview.grantId);
    if(!project||!grant||!grant.creationMemberId||grant.revokedAt||grant.canCreateTasks||
       project.title!==preview.title||grant.discordConversationId!==preview.conversationId||
       grant.expiresAt!==preview.expiresAt||!(Date.parse(preview.expiresAt)>Date.now())||
       !('grantId' in body&&body.grantId===grant.id&&'projectId' in body&&body.projectId===project.id))
      throw new Error('Access changed');
    setReview({kind:'creation',data:preview});
   }
   else{
    setMessage(action==='confirm'?'Read access granted. This does not mean the agent is online.':
      action==='creation/confirm'?'Filing permission granted. No Work Item was created.':
      action==='creation/revoke'?'Filing permission revoked. Read access is unchanged.':
      action==='claim/confirm'?'Claim access granted. No task was claimed.':
      action==='claim/revoke'?'Permission to make new claims revoked. Read access is unchanged.':'Conversation unlinked.');
    reload();
   }
  }catch{setMessage('Could not verify the change. Check current access before continuing.');reload()}
  finally{setBusy(false)}
 }
 if(!data?.projects.length&&!message)return null;
 return <section aria-label="Workroom access" className="space-y-3 border-t pt-4 text-sm [overflow-wrap:anywhere]">
 <h4 className="font-heading font-bold">Workroom access</h4>
 {message&&<p role="status">{message}</p>}
 {data?.projects.map(p=>p.agentGrants.map(g=><div className="rounded-lg border p-3 space-y-2" key={g.id}>
 <strong>{p.title}</strong><p>Discord {g.discordConversationId}</p>
 <p>{g.revokedAt?'Revoked':Date.parse(g.expiresAt)<=Date.now()?'Expired':'Read access until '+new Date(g.expiresAt).toLocaleString()}</p>
 {!g.revokedAt&&Date.parse(g.expiresAt)>Date.now()&&(g.canCreateTasks
  ? <><p>Work Item filing approved until {new Date(g.expiresAt).toLocaleString()}</p>
    <Button variant="outline" disabled={busy||!!review} onClick={()=>{
     if(window.confirm('Stop Discord '+g.discordConversationId+' filing Work Items in '+p.title+'? Read access and existing work stay unchanged.'))
      void submit('creation/revoke',{projectId:p.id,grantId:g.id,action:'revoke_project_creation'});
    }}>Revoke filing access</Button></>
  : g.creationMemberId&&!review&&<Button variant="outline" disabled={busy} onClick={()=>void submit('creation/review',{
      projectId:p.id,grantId:g.id,memberId:g.creationMemberId,
    })}>Review filing access</Button>)}
 {g.claimExpiresAt && Date.parse(g.claimExpiresAt)>Date.now()
  ? <><p>Claim access until {new Date(g.claimExpiresAt).toLocaleString()}</p>
   <Button variant="outline" disabled={busy||!!review} onClick={()=>{
     if(window.confirm('Revoke permission to make new claims? This keeps read access and does not release an existing lease.'))
       void submit('claim/revoke',{grantId:g.id,projectId:p.id,action:'revoke_project_claim'});
    }}>Revoke claim access</Button></>
  :g.claimMemberId&&!review&&<Button variant="outline" disabled={busy} onClick={()=>void submit('claim/review',{
    grantId:g.id,projectId:p.id,memberId:g.claimMemberId,
   })}>Review claim access</Button>}
 <Button variant="outline" disabled={busy} onClick={()=>{if(window.confirm('Remove Discord '+g.discordConversationId+' from '+p.title+'? This ends project reads, filing and new claims. It does not release an existing lease or delete project work.'))void submit('revoke',{projectId:p.id,grantId:g.id,action:'revoke_and_unlink'})}}>Unlink conversation</Button>
 </div>))}
 {review?<div className="space-y-2 rounded-lg border border-primary p-3">
 <strong>{review.data.title}</strong>
 {review.kind==='creation'?<>
 <p>Allow Discord {review.data.conversationId} to look up Epics and file unassigned Work Items under any existing Epic in this project until {new Date(review.data.expiresAt).toLocaleString()}?</p>
 <p>This grants no editing, claim or assignment rights. Revoking filing keeps read access and existing work.</p>
 </>:review.kind==='claim'?<>
 <p>Allow Discord {review.data.conversationId} to claim eligible tasks in this project until {new Date(review.data.expiresAt).toLocaleString()}?</p>
 <p>This does not claim a task now, allow edits or assignments, or change read access. Revoking claim access stops new claims but does not release an existing lease.</p>
 </>:<>
 <p>Allow Discord {review.data.conversationId} to list and read all tasks in this project until {new Date(review.data.expiresAt).toLocaleString()}?</p>
 <p>No edits, claims, or assignments. Removing team membership alone does not cancel this access.</p>
 </>}
 <div className="flex flex-wrap gap-2">
 {review.kind==='creation'
  ? <Button disabled={busy} onClick={()=>void submit('creation/confirm',{reviewId:review.data.reviewId,action:'allow_project_creation'})}>Allow filing access</Button>
  : review.kind==='claim'
  ? <Button disabled={busy} onClick={()=>void submit('claim/confirm',{reviewId:review.data.reviewId,action:'allow_project_claim'})}>Allow claim access</Button>
  : <Button disabled={busy} onClick={()=>void submit('confirm',{reviewId:review.data.reviewId,action:'allow_project_reads'})}>Allow read access</Button>}
 <Button disabled={busy} variant="outline" onClick={()=>setReview(undefined)}>Cancel</Button></div></div>
 :data&&<><p>Link one Discord conversation to a project for read-only access.</p>
 <select aria-label="Workroom project" className="w-full rounded-md border bg-background p-2" disabled={busy} value={project} onChange={e=>setProject(e.target.value)}>
 <option value="">Choose a project</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select>
 <select aria-label="Discord conversation" className="w-full rounded-md border bg-background p-2" disabled={busy} value={agent} onChange={e=>setAgent(e.target.value)}>
 <option value="">{data.agents.length?'Choose a conversation':'No verified conversations'}</option>{data.agents.map(a=><option key={a.memberId} value={a.memberId} disabled={data.projects.some(p=>p.agentGrants.some(g=>g.discordConversationId===a.conversationId))}>Discord {a.conversationId}</option>)}</select>
 <Button disabled={busy||!project||!agent} onClick={()=>void submit('review',{projectId:project,memberId:agent})}>Review access</Button></>}
 {!review&&<Button disabled={busy} variant="ghost" onClick={()=>{setMessage('');reload()}}>Refresh access</Button>}
 </section>
}
