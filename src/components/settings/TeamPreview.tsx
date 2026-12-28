import { TeamMemberships } from './TeamMemberships';
import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { ApiClientError, apiClient } from '@/services/apiClient';
import { Button } from '@/components/ui/button';

const count = z.number().int().nonnegative().safe();
const agent = z.object({
  memberId: z.string().min(1).optional(),
  reviewId: z.string().uuid().optional(),
  displayName: z.string().regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'_-]{0,79}$/u).optional().catch(undefined),
  conversationId: z.string().regex(/^\d{17,20}$/),
  membership: z.enum(['new', 'enrolled', 'revoked']),
  currentRole: z.enum(['worker', 'orchestrator']).nullable(),
  assignedGoals: count,
  workerGoals: count,
  orchestratorGoals: count,
}).refine(a => a.assignedGoals <= a.workerGoals && a.workerGoals <= a.orchestratorGoals
  && (a.membership === 'enrolled') === (a.currentRole !== null));
const teamId = z.string().min(1);
const preview = z.array(z.discriminatedUnion('status', [
  z.object({ teamId, status: z.literal('unavailable') }),
  z.object({ teamId, status: z.literal('ready'), agents: z.array(agent) }),
])).min(1);

type Controls = { manage?: boolean; busy?: boolean; onPending?: () => void; onResult?: (message: string) => void };

function Enrollment({ candidate, busy, onPending, onResult }: Controls & { candidate: z.infer<typeof agent> }) {
  const [editing, setEditing] = useState(false);
  const [starred, setStarred] = useState(false);
  if (!candidate.reviewId || candidate.membership === 'enrolled' || !onResult || !onPending) return null;
  if (!editing) return <Button disabled={busy} variant="outline" onClick={() => setEditing(true)}>Review enrollment</Button>;
  const role = starred ? 'orchestrator' : 'worker';
  const confirm = async () => {
    if (busy) return;
    onPending();
    try {
      const receipt = await apiClient.post<{ enrolled: boolean; role: string }>('/team-access/enroll',
        { reviewId: candidate.reviewId, role, confirm: true });
      if (receipt?.enrolled !== true || receipt.role !== role) throw new Error();
      onResult('Enrolled as ' + role + '. No new grants issued or goals shared.');
    } catch (error) {
      onResult(error instanceof ApiClientError && error.status === 409
        ? 'Review expired or changed. Open a fresh preview.'
        : 'Enrollment not confirmed. Check the refreshed membership before trying again.');
    }
  };
  return <div className="space-y-3 border-t pt-3">
    <Button variant="outline" disabled={busy} aria-pressed={starred} onClick={() => setStarred(!starred)}>
      <span aria-hidden="true">{starred ? '★' : '☆'}</span> Orchestrator
    </Button>
    <p>{starred ? 'With a write grant, this agent could edit and reassign every shared goal on this team.'
      : 'With a write grant, this worker could edit its assigned goals and unassigned goals on this team.'}</p>
    <p>Enrollment alone does not issue a grant or share personal goals.</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy} onClick={() => void confirm()}>Enroll as {role}</Button>
      <Button variant="outline" disabled={busy} onClick={() => { setEditing(false); setStarred(false); }}>Cancel</Button>
    </div>
  </div>;
}

function Review(controls: Controls) {
  const [teams, setTeams] = useState<z.infer<typeof preview> | 'loading' | 'error'>('loading');
  useEffect(() => {
    let active = true;
    void apiClient.get<unknown>('/team-access/preview').then(data => {
      const parsed = preview.safeParse(data);
      if (active) setTeams(parsed.success ? parsed.data : 'error');
    }, () => { if (active) setTeams('error'); });
    return () => { active = false; };
  }, []);
  const memberships = controls.manage && controls.onPending && controls.onResult &&
    <TeamMemberships busy={!!controls.busy} onPending={controls.onPending} onResult={controls.onResult}
      label={(teamId, memberId) => {
        const team = Array.isArray(teams) && teams.find(t => t.teamId === teamId);
        const match = team && team.status === 'ready' && team.agents.find(a => a.memberId === memberId);
        return match ? [match.displayName, 'Discord ' + match.conversationId].filter(Boolean).join(' · ') : undefined;
      }} />;
  return <>
    {memberships}
    {teams === 'loading' ? <p role="status">Checking agent identities…</p> :
    teams === 'error' ? <p role="alert">Could not load the preview. Refresh team access and try again.</p> : (
    <div className="space-y-3 text-sm">
      <p>Comparing roles does not grant access or share goals.</p>
      {teams.map(team => <div key={team.teamId} className="space-y-2">
        {teams.length > 1 && <h5 className="break-all font-medium">Team {team.teamId}</h5>}
        {team.status === 'unavailable'
          ? <p role="status">Agent identities could not be verified. Existing permissions are unchanged.</p>
          : team.agents.length === 0
            ? <p>No linked agents for this team.</p>
            : team.agents.map(a => (
              <article key={a.conversationId} className="rounded-lg border p-3 space-y-2">
                <h5 className="font-medium break-words">
                  {a.displayName && <bdi className="block text-base">{a.displayName}</bdi>}
                  <span className={a.displayName ? 'text-xs text-muted-foreground' : undefined}>
                    Discord conversation {a.conversationId}
                  </span>
                </h5>
                <p className="text-muted-foreground">{a.membership === 'new' ? 'Not enrolled'
                  : a.membership === 'revoked' ? 'Membership revoked' : 'Current role: ' + a.currentRole}</p>
                {a.membership === 'revoked' && a.assignedGoals > 0 &&
                  <p>Rejoining keeps prior assignments ({a.assignedGoals}). Old grants stay inactive.</p>}
                <p>Goals visible with a new grant:</p>
                <div className="flex flex-wrap justify-between gap-2 font-medium">
                  <span>Worker: {a.workerGoals}</span><span>Orchestrator: {a.orchestratorGoals}</span>
                </div>
                <Enrollment candidate={a} {...controls} />
              </article>
            ))}
      </div>)}
    </div>
  )}</>;
}

export function TeamPreview(controls: Controls) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    <Button variant="outline" disabled={controls.busy} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {open ? 'Hide preview' : 'Preview agent access'}
    </Button>
    <div id={id} hidden={!open}>{open && <Review {...controls} />}</div>
  </>;
}
