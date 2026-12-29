import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/services/apiClient';
import { callbackInput } from '@/workroomCallback';

const endpoint = '/team-access/projects/pilot/pairing/settings';
const ready = z.strictObject({
  transactionId:z.string().uuid(), confirmation:z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  validUntilMs:z.number().int(),
});
const failed = 'Could not verify this request. Return to Settings in the original Neon session.';
const token = localStorage.getItem('auth_token');
const sameSession = () => !!token && token === localStorage.getItem('auth_token');

export function WorkroomCallback() {
  const [pending,setPending] = useState<z.infer<typeof ready>>();
  const [message,setMessage] = useState('Checking your Discord account…');
  useEffect(()=>{
    if (!callbackInput || !sameSession()) { setMessage(failed); return; }
    let active = true;
    void apiClient.post(endpoint,{ action:'exchange', ...callbackInput }).then(value=>{
      const result = ready.parse(value);
      if (!sameSession() || result.validUntilMs <= Date.now()) throw new Error();
      if (active) {
        setPending(result);
        setMessage('Discord account verified. Pair this Neon account with the private Workroom pilot? This grants no project access.');
      }
    }).catch(()=>{ if (active) setMessage(failed); });
    return ()=>{ active=false; };
  },[]);
  useEffect(()=>{
    if (!pending) return;
    const expire = ()=>{ setPending(undefined); setMessage(failed); };
    const timer = window.setTimeout(expire,Math.max(0,pending.validUntilMs-Date.now()));
    const changed = ()=>{ if (!sameSession()) expire(); };
    window.addEventListener('storage',changed);
    return ()=>{ window.clearTimeout(timer); window.removeEventListener('storage',changed); };
  },[pending]);
  async function confirm() {
    setPending(undefined);
    if (!pending || !sameSession() || pending.validUntilMs <= Date.now()) { setMessage(failed); return; }
    setMessage('Confirming pairing…');
    try {
      z.strictObject({paired:z.literal(true)}).parse(await apiClient.post(endpoint,{
        action:'confirm',transactionId:pending.transactionId,confirmation:pending.confirmation,
      }));
      setMessage('Owner paired. No team, worker, or project access was created.');
    } catch { setMessage('Pairing could not be confirmed. Check the pairing status before trying again.'); }
  }
  return <main className="mx-auto max-w-md space-y-5 px-5 py-12">
    <h1 className="font-heading text-xl font-bold">Workroom owner pairing</h1>
    <p role="status">{message}</p>
    {pending && <Button onClick={()=>void confirm()}>Confirm pairing</Button>}
    <a className="block underline" href="/settings">Return to Settings</a>
  </main>;
}
