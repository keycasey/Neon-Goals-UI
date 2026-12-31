import { useEffect, useState } from 'react';
import { z } from 'zod';
import { apiClient } from '@/services/apiClient';
import { Button } from '@/components/ui/button';

const snowflake = z.string().regex(/^[1-9][0-9]{16,19}$/);
const roster = z.array(z.object({
  guildId: snowflake, conversationId: snowflake, role: z.enum(['worker', 'orchestrator']),
}));

function IdentityList() {
  const [rows, setRows] = useState<z.infer<typeof roster> | 'error' | null>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    void apiClient.get<unknown>('/team-access/discord-identities').then(data => {
      const result = roster.safeParse(data);
      if (active) setRows(result.success ? result.data : 'error');
    }, () => { if (active) setRows('error'); });
    return () => { active = false; };
  }, []);
  if (!rows) return <p role="status">Loading Discord identities…</p>;
  if (rows === 'error') return <p role="alert">Could not load identities. Close and reopen to retry.</p>;
  if (!rows.length) return <p>No Discord identities enrolled.</p>;
  const matches = rows.filter(row => (row.conversationId + ' ' + row.role).includes(query.trim().toLowerCase()));
  return <div className="space-y-2 text-sm">
    <p>{rows.length} enrolled. Sessions in the same channel or thread share one identity. Enrollment alone does not give tool access.</p>
    <input type="search" aria-label="Filter Discord identities" placeholder="Channel or thread ID, or role"
      className="w-full rounded-md border bg-background px-3 py-2" value={query} onChange={e => setQuery(e.target.value)} />
    {!matches.length && <p>No matching identities.</p>}
    <ul className="max-h-80 overflow-y-auto divide-y">
      {matches.map(({ guildId, conversationId, role }) => <li key={guildId + ':' + conversationId}
        className="flex flex-wrap items-center justify-between gap-2 py-2">
        <a className="underline tabular-nums" target="_blank" rel="noopener noreferrer"
          href={'https://discord.com/channels/' + guildId + '/' + conversationId}>Discord · {conversationId}</a>
        <span>{role === 'orchestrator' ? 'Orchestrator' : 'Worker'}</span>
      </li>)}
    </ul>
  </div>;
}

export function DiscordIdentities() {
  const [open, setOpen] = useState(false);
  return <div className="space-y-2">
    <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? 'Hide Discord identities' : 'Show Discord identities'}
    </Button>
    {open && <IdentityList />}
  </div>;
}
