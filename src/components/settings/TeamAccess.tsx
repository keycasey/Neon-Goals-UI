import { DiscordIdentities } from './DiscordIdentities';
import { TeamPreview } from './TeamPreview';
import { useEffect, useState } from 'react';
import { apiClient } from '@/services/apiClient';
import { Button } from '@/components/ui/button';

type Summary = {
  membershipManagement?: boolean;
  teamCount: number;
  memberships: number;
  orchestrators: number;
  withReadGrant: number;
  withWriteGrant: number;
  sharedGoals: number;
  teamToolsEnabled: boolean;
};

function isSummary(data: unknown): data is Summary {
  if (!data || typeof data !== 'object') return false;
  const s = data as Summary;
  return typeof s.teamToolsEnabled === 'boolean'
    && [s.teamCount, s.memberships, s.orchestrators, s.withReadGrant, s.withWriteGrant, s.sharedGoals]
      .every(n => Number.isSafeInteger(n) && n >= 0)
    && Math.max(s.orchestrators, s.withReadGrant, s.withWriteGrant) <= s.memberships
    && (s.teamCount > 0 || (s.memberships === 0 && s.sharedGoals === 0));
}

export function TeamAccess() {
  const [state, setState] = useState<Summary | 'loading' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void apiClient.get<unknown>('/team-access').then(
      data => { if (active) setState(isSummary(data) ? data : 'error'); },
      () => { if (active) setState('error'); },
    );
    return () => { active = false; };
  }, [attempt]);

  return (
    <section aria-label="Team access" className="border-t pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-heading font-bold">Team access</h4>
        {state !== 'loading' && <Button variant="outline" disabled={busy} onClick={() => {
          setNotice('');
          setState('loading');
          setAttempt(n => n + 1);
        }}>{state === 'error' ? 'Retry team access' : 'Refresh'}</Button>}
      </div>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {state === 'loading' ? <p role="status">Loading team access…</p>
        : state === 'error' ? <p role="alert">Could not load team access.</p>
        : state.teamCount === 0 ? <p>No Neon teams yet. Connecting a personal app does not share goals with agents.</p>
        : <>
          <p className="text-sm">{state.teamToolsEnabled
            ? 'Team tools are enabled. This does not confirm agents are connected.'
            : 'Team tools are off. Agents cannot use these permissions.'}</p>
          <dl className="grid gap-2 text-sm">
            {Object.entries({
              Teams: state.teamCount,
              Memberships: state.memberships,
              Orchestrators: state.orchestrators,
              'Shared goals': state.sharedGoals,
              'Read grants': state.withReadGrant,
              'Write grants': state.withWriteGrant,
            }).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">Each grant type counts a membership once. Write access includes reading. Agents only see goals shared with their team, subject to assignment.</p>
          <DiscordIdentities />
          <TeamPreview manage={state.membershipManagement === true} busy={busy} onPending={() => { setBusy(true); setNotice('Updating membership…'); }}
            onResult={message => {
              setNotice(message);
              setBusy(false);
              setState('loading');
              setAttempt(n => n + 1);
            }} />
        </>}
    </section>
  );
}
