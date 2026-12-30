import { useEffect, useState } from 'react';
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
  useEffect(()=>{
    if (!view) return;
    const timer = window.setTimeout(()=>{
      setView(undefined);
      setMessage('Pairing expired. Ask the operator to open a new window.');
    },Math.max(0,Date.parse(view.expiresAt)-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[view]);

  async function begin() {
    setBusy(true);setMessage('');
    try {
      const response = waiting.parse(await apiClient.post(endpoint+'/begin',{action:'begin_owner_pairing'}));
      if (Date.parse(response.expiresAt)<=Date.now()) throw new Error();
      setView(response);
    }catch {
      setMessage('Pairing is unavailable. Check that the operator has opened a pairing window.');
    }finally {setBusy(false);}
  }

  async function fallback() {
    if (!view || Date.parse(view.expiresAt)<=Date.now()) return;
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
    } catch { setMessage('Discord verification unavailable.'); setBusy(false); }
  }

  async function finish() {
    if (!view || Date.parse(view.expiresAt)<=Date.now()) return;
    setBusy(true);setMessage('');
    try {
      completed.parse(await apiClient.post(endpoint+'/complete',{
        action:'complete_owner_pairing',transactionId:view.transactionId,
      }));
      setView(undefined);setPaired(true);
      setMessage('Owner paired. No team, worker, or project access was created.');
    }catch {
      setMessage('Could not verify pairing. Check that you confirmed the matching phrase privately in Discord.');
    }finally {setBusy(false);}
  }

  return <section aria-label="Workroom owner pairing" className="space-y-3 border-t pt-4 text-sm">
    <h4 className="font-heading font-bold">Workroom owner pairing</h4>
    <p>Pair this Neon session with the private Workroom Discord pilot. This does not grant project access.</p>
    {message && <p role="status">{message}</p>}
    {view ? <div className="space-y-2 rounded-lg border p-3">
      <p>{view.scopeLabel}</p>
      <p><strong>Comparison phrase:</strong><br/><code className="whitespace-nowrap">{view.phrase}</code></p>
      <p>Open the pairing button in the Discord bot’s direct message. Confirm only if the phrases match, then return here to finish.</p>
      <p>Never post this phrase in a channel or send it to anyone.</p>
      <Button disabled={busy} onClick={()=>void finish()}>The phrases match. Finish pairing</Button>
      {import.meta.env.VITE_WORKROOM_SETTINGS_OAUTH_ENABLED === 'true' &&
        <Button variant="outline" disabled={busy} onClick={()=>void fallback()}>No DM? Verify with Discord</Button>}
    </div> : !paired && <Button variant="outline" disabled={busy} onClick={()=>void begin()}>Begin owner pairing</Button>}
  </section>;
}
