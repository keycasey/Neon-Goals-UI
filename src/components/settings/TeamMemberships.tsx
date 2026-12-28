import { useEffect, useState } from 'react';
import { z } from 'zod';
import { ApiClientError, apiClient } from '@/services/apiClient';
import { Button } from '@/components/ui/button';

const member = z.object({
  memberId: z.string().min(1), teamId: z.string().min(1),
  role: z.enum(['worker', 'orchestrator']),
  expectedVersion: z.number().int().nonnegative().safe(),
  assignedGoals: z.number().int().nonnegative().safe(),
});
type Membership = z.infer<typeof member>;

type Props = {
  busy: boolean;
  onPending: () => void;
  onResult: (message: string) => void;
  label: (teamId: string, memberId: string) => string | undefined;
};

export function TeamMemberships({ busy, onPending, onResult, label }: Props) {
  const [rows, setRows] = useState<Membership[] | 'error' | null>(null);
  const [selected, setSelected] = useState<string>();
  useEffect(() => {
    let active = true;
    void apiClient.get<unknown>('/team-access/members').then(data => {
      const result = member.array().safeParse(data);
      if (active) setRows(result.success ? result.data : 'error');
    }, () => { if (active) setRows('error'); });
    return () => { active = false; };
  }, []);

  async function revoke(row: Membership) {
    if (busy || selected !== row.memberId) return;
    onPending();
    try {
      const response = await apiClient.post<{ revoked: boolean }>('/team-access/revoke',
        { memberId: row.memberId, expectedVersion: row.expectedVersion, confirm: true });
      if (response?.revoked !== true) throw new Error();
      onResult('Team access revoked. Assignments and history were kept.');
    } catch (error) {
      onResult(error instanceof ApiClientError && error.status === 409
        ? 'Membership changed. Review the updated list.'
        : 'Revocation not confirmed. Check the refreshed membership list before trying again.');
    }
  }

  if (!rows) return <p role="status">Loading active memberships…</p>;
  if (rows === 'error') return <p role="alert">Could not load memberships. Refresh team access to try again.</p>;
  if (!rows.length) return null;
  return <section aria-label="Active memberships" className="border-t pt-3 space-y-2 text-sm">
    <h5 className="font-semibold">Active memberships</h5>
    {rows.map(row => <div key={row.memberId} className="space-y-2 rounded-lg border p-3 break-words">
      <p className="font-medium">{label(row.teamId, row.memberId) ?? 'No verified conversation label'}</p>
      <p className="text-xs text-muted-foreground break-all">Team {row.teamId}<br />Member {row.memberId}</p>
      <p>{row.role === 'worker' ? 'Worker' : 'Orchestrator'} · Assigned goals: {row.assignedGoals}</p>
      {selected === row.memberId ? <>
        <p>Revoke this membership? All its current grants stop working for new requests. Assignments, history and Discord identity stay. Rejoining requires a new grant.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={busy} onClick={() => void revoke(row)}>Confirm revocation</Button>
          <Button variant="outline" disabled={busy} onClick={() => setSelected(undefined)}>Keep access</Button>
        </div>
      </> : <Button variant="outline" disabled={busy} onClick={() => setSelected(row.memberId)}>Revoke team access</Button>}
    </div>)}
  </section>;
}
