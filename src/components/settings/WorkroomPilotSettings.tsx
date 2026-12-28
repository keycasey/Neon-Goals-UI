import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/useAuthStore';
import { WorkroomOwnerPairing } from './WorkroomOwnerPairing';

const endpoint='/team-access/projects/pilot';
const setup=z.strictObject({setupAvailable:z.literal(true),teamPrepared:z.boolean()});
const teamAck=z.strictObject({teamPrepared:z.literal(true)});
const workerAck=z.strictObject({workerPrepared:z.literal(true)});
type Setup=z.infer<typeof setup>;

export function WorkroomPilotSettings(){
  const owner=useAuthStore(s=>!s.isDemoMode&&s.user?.id);
  return owner?<PilotPhase key={owner}/>:null;
}

function PilotPhase(){
  const [state,setState]=useState<Setup|null>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [worker,setWorker]=useState(false);
  useEffect(()=>{
    let current=true;
    void apiClient.get(endpoint+'/setup-status').then(
      response=>{if(current){const parsed=setup.safeParse(response);setState(parsed.success?parsed.data:null);}},
      ()=>{if(current)setState(null);},
    );
    return ()=>{current=false;};
  },[]);
  if(state===undefined)return null;
  if(state===null)return <WorkroomOwnerPairing/>;

  async function act(step:'team'|'worker'){
    setBusy(true);setError('');
    try{
      const reply=await apiClient.post(endpoint+'/'+step,{action:'prepare_pilot_'+step});
      if(step==='team'){
        teamAck.parse(reply);
        setState({setupAvailable:true,teamPrepared:true});
      }else{
        workerAck.parse(reply);
        setWorker(true);
      }
    }catch{
      setError(step==='worker'
        ?'Worker not verified. Wait for the operator to verify the private Discord lookup, then try again.'
        :'Team setup was not verified. Check with the operator before continuing.');
    }finally{
      setBusy(false);
    }
  }

  return <section aria-label="Workroom pilot setup" className="space-y-3 border-t pt-4 text-sm">
    <h4 className="font-heading font-bold">Workroom pilot setup</h4>
    <p>Prepare the paired owner’s team and its verified Discord worker. This grants no project access.</p>
    {error&&<p role="status">{error}</p>}
    {!state.teamPrepared?<Button variant="outline" disabled={busy} onClick={()=>void act('team')}>Prepare pilot team</Button>:
      worker?<p role="status">Worker prepared. No project access was granted.</p>:
      <div className="space-y-2">
        <p>Team prepared. Confirm the private Discord lookup with the operator before preparing the worker.</p>
        <Button variant="outline" disabled={busy} onClick={()=>void act('worker')}>Prepare Discord worker</Button>
      </div>}
  </section>;
}
