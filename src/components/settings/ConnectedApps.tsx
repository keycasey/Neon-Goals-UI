import { ProjectLinks } from './ProjectLinks';
import { WorkroomPilotSettings } from './WorkroomPilotSettings';
import { TeamAccess } from './TeamAccess';
import { useEffect, useState } from 'react';
import { apiClient } from '@/services/apiClient';
import { Button } from '@/components/ui/button';

type Connection = {
  id: string;
  name: string;
  scopes: string[];
  lastUsedAt: string | null;
  refreshExpiresAt: string | null;
};

export function ConnectedApps() {
  const [apps, setApps] = useState<Connection[] | null>(null);
  const [error, setError] = useState('');
  const [revoking, setRevoking] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void apiClient.get<Connection[]>('/oauth/connections').then(
      (data) => { if (active) setApps(data); },
      () => { if (active) setError('Could not load connected apps.'); },
    );
    return () => { active = false; };
  }, [attempt]);

  async function revoke(app: Connection) {
    if (!window.confirm(`Revoke access for ${app.name}? The app will need to reconnect.`)) return;
    setRevoking(app.id);
    setError('');
    try {
      await apiClient.delete(`/oauth/connections/${encodeURIComponent(app.id)}`);
      setApps((current) => current?.filter(({ id }) => id !== app.id) ?? null);
    } catch {
      setError('Could not revoke access. Try again.');
    } finally {
      setRevoking(null);
    }
  }

  return (
    <section className="glass-card rounded-2xl p-6 neon-border space-y-4">
      <h3 className="font-heading text-lg font-bold">Connected Apps</h3>
      <p className="text-sm text-muted-foreground">
        Manage access granted to MCP apps. New connections stay authorized until you revoke them.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {apps === null && !error && <p role="status">Loading connected apps…</p>}
      {apps === null && error && <Button onClick={() => { setError(''); setAttempt(attempt + 1); }}>Retry</Button>}
      {apps?.length === 0 && <p>No connected apps.</p>}
      {!!apps?.length && <ul className="space-y-3">
        {apps.map((app) => <li key={app.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <div className="min-w-0 break-words">
            <p className="font-medium">{app.name}</p>
            <p className="text-sm text-muted-foreground">{app.scopes.map((scope) => ({
              'goals:read': 'Read goals',
              'goals:write': 'Manage goals',
            }[scope] ?? scope)).join(', ')}</p>
            <p className="text-sm text-muted-foreground">
              {app.lastUsedAt ? `Last used ${new Date(app.lastUsedAt).toLocaleDateString()}` : 'Not yet used'}
              {' · '}
              {app.refreshExpiresAt ? `Legacy expiry: ${new Date(app.refreshExpiresAt).toLocaleDateString()}` : 'No scheduled expiry'}
            </p>
          </div>
          <Button variant="outline" disabled={revoking !== null} onClick={() => void revoke(app)}>
            {revoking === app.id ? 'Revoking…' : 'Revoke'}
          </Button>
        </li>)}
      </ul>}
      <TeamAccess />
      {import.meta.env.VITE_WORKROOM_OWNER_PAIRING_ENABLED === "true" && (
        <details className="border-t pt-4">
          <summary className="cursor-pointer font-medium">Optional Discord setup</summary>
          <WorkroomPilotSettings />
        </details>
      )}
      {import.meta.env.VITE_WORKROOM_PROJECTS_ENABLED === "true" && <ProjectLinks />}
    </section>
  );
}
