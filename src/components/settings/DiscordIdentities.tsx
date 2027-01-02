import { useEffect, useState } from 'react';
import { z } from 'zod';
import { apiClient } from '@/services/apiClient';
import { Button } from '@/components/ui/button';

const snowflake = z.string().regex(/^[1-9][0-9]{16,19}$/);
const profile = z.object({
  displayName: z.string().min(1).max(80),
  avatarUrl: z.union([
    z.string().regex(/^https:\/\/cdn\.discordapp\.com\/avatars\/[1-9][0-9]{16,19}\/(?:a_)?[a-f0-9]{32}\.(?:png|webp|gif)$/),
    z.string().regex(/^https:\/\/goals\.keycasey\.com\/gang\/[a-f0-9]{64}\/parent\.png$/),
  ]),
});
const roster = z.array(z.object({
  guildId: snowflake, conversationId: snowflake, profiles: z.array(profile).optional(),
  subagents: z.array(profile).optional(), role: z.enum(['worker', 'orchestrator']),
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
  const needle = query.trim().toLowerCase();
  const identities = rows.flatMap(row => {
    const profiles: Array<z.infer<typeof profile> | null> = row.profiles?.length ? row.profiles : [null];
    return [
      ...profiles.map(agent => ({ ...row, agent, subagent: false })),
      ...(row.subagents ?? []).map(agent => ({ ...row, agent, subagent: true, role: 'worker' as const })),
    ];
  });
  const matches = identities.filter(({ agent, conversationId, role, subagent }) =>
    [agent?.displayName, conversationId, role, subagent ? 'subagent' : undefined].some(value => value?.toLowerCase().includes(needle)));
  return <div className="space-y-2 text-sm">
    <p>{identities.filter(row => row.agent).length} assigned agents across {rows.length} enrolled conversations.
      Subagents are always workers. Enrollment alone does not give tool access.</p>
    <input type="search" aria-label="Filter Discord identities" placeholder="Agent name, channel or thread ID, or role"
      className="w-full rounded-md border bg-background px-3 py-2" value={query} onChange={e => setQuery(e.target.value)} />
    {!matches.length && <p>No matching identities.</p>}
    <ul className="max-h-80 overflow-y-auto divide-y">
      {matches.map(({ guildId, conversationId, role, agent, subagent }) => <li
        key={[guildId, conversationId, subagent, agent?.displayName].join(':')}
        className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div className="flex items-center gap-2">
          {agent && <img src={agent.avatarUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
            className="size-9 rounded-full object-cover" />}
          <div>
            <div className="font-medium">{agent?.displayName ?? 'Awaiting agent profile'}</div>
            <a className="underline tabular-nums" target="_blank" rel="noopener noreferrer"
              href={'https://discord.com/channels/' + guildId + '/' + conversationId}>Discord · {conversationId}</a>
          </div>
        </div>
        <span>{subagent ? 'Subagent · Worker' : role === 'orchestrator' ? 'Orchestrator' : 'Worker'}</span>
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
