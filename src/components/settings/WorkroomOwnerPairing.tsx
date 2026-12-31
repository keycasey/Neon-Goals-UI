import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/useAuthStore';

const endpoint = '/team-access/projects/pilot/pairing';
const waiting = z.strictObject({
  transactionId:z.string().uuid(),
  phrase:z.string().regex(/^[a-f0-9]{4}(?:-[a-f0-9]{4}){3}$/),
  scopeLabel:z.literal('Private Workroom pilot'),
  expiresAt:z.string().datetime(),
});
const completed = z.strictObject({ paired:z.literal(true) });
type PairingView = z.infer<typeof waiting>;

export function WorkroomOwnerPairing() {
  const owner = useAuthStore(s => !s.isDemoMode && s.user?.id);
  return owner ? <OwnerPairingPanel key={owner}/> : null;
}

function OwnerPairingPanel() {
  const [view,setView] = useState<PairingView>();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [paired,setPaired] = useState(false);
  const submitted = useRef<string | undefined>(undefined);
  const fallbackActive = useRef(false);
  useEffect(()=>{
    if (!view || busy) return;
    const {transactionId,expiresAt} = view;
    const deadline = Date.parse(expiresAt);
    const controller = new AbortController();
    let timer: number;
    const current = () => !controller.signal.aborted && !fallbackActive.current;
    const expiry = window.setTimeout(()=>{
      if (!current() || submitted.current === transactionId) return;
      controller.abort();
      setView(undefined);
      setMessage('This request expired. Start again to get a new phrase.');
    },Math.max(0,deadline-Date.now()));
    async function check() {
      if (!current() || Date.now()>=deadline || submitted.current===transactionId) return;
      try {
        const result = z.strictObject({confirmed:z.boolean()}).parse(
          await apiClient.post(endpoint+'/confirmation',{transactionId},true,controller.signal));
        if (!current() || Date.now()>=deadline) return;
        if (!result.confirmed) {
          timer = window.setTimeout(check,2000);
          return;
        }
      } catch {
        if (current()) setMessage('Could not check Discord confirmation. Pairing has not been submitted.');
        return;
      }
      submitted.current = transactionId;
      setView(undefined);
      setBusy(true);
      setMessage('Finishing pairing…');
      try {
        completed.parse(await apiClient.post(endpoint+'/complete',{
          action:'complete_owner_pairing',transactionId,
        }));
        setPaired(true);
        setMessage('Owner paired. No team, worker, or project access was created.');
      } catch {
        setMessage('Pairing result unknown. Check your connection status before trying again.');
      }
    }
    timer = window.setTimeout(check,1000);
    return ()=>{controller.abort();window.clearTimeout(timer);window.clearTimeout(expiry);};
  },[view,busy]);

  async function begin() {
    setBusy(true);setMessage('');
    try {
      const response = waiting.parse(await apiClient.post(endpoint+'/start',{action:'start_owner_pairing'}));
      if (Date.parse(response.expiresAt)<=Date.now()) throw new Error();
      setView(response);
    }catch {
      setMessage('Discord linking is unavailable right now. You can keep using Workroom without linking.');
    }finally {setBusy(false);}
  }

  async function fallback() {
    if (!view || Date.parse(view.expiresAt)<=Date.now()) return;
    if (submitted.current) return;
    fallbackActive.current = true;
    setBusy(true);
    try {
      const tabKey = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
        .replaceAll('+','-').replaceAll('/','_').slice(0,43);
      sessionStorage.setItem('workroom.oauth.tab',tabKey);
      const response = z.strictObject({url:z.string()}).parse(await apiClient.post(endpoint+'/settings',{
        action:'start',tabKey,transactionId:view.transactionId,
      }));
      const url = new URL(response.url);
      if (url.origin !== 'https://discord.com' || url.pathname !== '/oauth2/authorize'
        || url.searchParams.get('scope') !== 'identify' || url.username || url.password) throw new Error();
      window.location.assign(url.href);
    } catch { fallbackActive.current = false; setMessage('Discord verification unavailable.'); setBusy(false); }
  }

  return <section aria-label="Link your Discord account" className="space-y-3 border-t pt-4 text-sm">
    <h4 className="font-heading font-bold">Link your Discord account</h4>
    <p>Workroom is already part of Neon. This optional step verifies your Discord identity. It does not grant project access or sign agents in.</p>
    {message && <p role="status">{message}</p>}
    {view ? <div className="space-y-2 rounded-lg border p-3">
      <p>Private Discord account verification</p>
      <p><strong>Comparison phrase:</strong><br/><code className="whitespace-nowrap">{view.phrase}</code></p>
      <p>Open the pairing button in the Discord bot’s direct message. Confirm only if the phrases match. Keep this page open to finish automatically.</p>
      <p>Never post this phrase in a channel or send it to anyone.</p>
      {import.meta.env.VITE_WORKROOM_SETTINGS_OAUTH_ENABLED === 'true' &&
        <Button variant="outline" disabled={busy} onClick={()=>void fallback()}>No DM? Verify with Discord</Button>}
    </div> : !paired && !submitted.current && <Button variant="outline" disabled={busy} onClick={()=>void begin()}>Link Discord account</Button>}
  </section>;
}
