import { useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Goal, GoalBrief } from '@/types/goals';
import { goalDisplaySummary, goalDisplayTitle, goalNeedsInput } from '@/lib/goalBrief';
import { goalsService } from '@/services/goalsService';
import { useGoalsStore } from '@/store/useGoalsStore';
import { useAuthStore } from '@/store/useAuthStore';

export function GoalBriefDetails({ goal, showHumanDescription = true }: { goal: Goal; showHumanDescription?: boolean }) {
  if (!goal.agentCreated) return showHumanDescription ? <p className="text-lg text-muted-foreground">{goal.description}</p> : null;
  return <AgentBrief key={goal.id} goal={goal} />;
}

function AgentBrief({ goal }: { goal: Goal }) {
  const fetchGoals = useGoalsStore(state => state.fetchGoals);
  const demo = useAuthStore(state => state.isDemoMode);
  const [draft, setDraft] = useState<GoalBrief | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const summary = goalDisplaySummary(goal);
  const inputNeeded = goalNeedsInput(goal);

  async function save(brief: GoalBrief | null) {
    setSaving(true);
    setError('');
    try {
      await goalsService.setBrief(goal.id, brief);
      setDraft(null);
      await fetchGoals();
    } catch {
      setError('Could not save the brief. Try again.');
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft?.title.trim() || !draft.summary.trim()) {
      setError('Enter a title and a summary.');
      return;
    }
    void save({ title: draft.title.trim(), summary: draft.summary.trim() });
  }

  return (
    <div className="mt-2 space-y-3 [overflow-wrap:anywhere]">
      {summary && <p className="text-lg text-muted-foreground">{summary}</p>}
      {inputNeeded && <p className="text-sm"><strong>Needs your input:</strong> {inputNeeded}</p>}
      <details className="rounded-lg border border-border/60 p-3">
        <summary className="cursor-pointer text-sm font-medium">Full details</summary>
        <div className="mt-3 space-y-2 text-sm [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
          <p><strong>Original title:</strong> {goal.title}</p>
          <ReactMarkdown skipHtml disallowedElements={['img', 'a']} unwrapDisallowed remarkPlugins={[remarkGfm]}>{goal.description || 'No description provided.'}</ReactMarkdown>
        </div>
      </details>
      {!demo && (draft ? (
        <form className="max-w-xl space-y-2" onSubmit={submit}>
          <label className="block text-sm">Display title
            <input className="mt-1 block w-full rounded border border-border bg-background p-2" maxLength={90} required
              value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="block text-sm">Summary
            <input className="mt-1 block w-full rounded border border-border bg-background p-2" maxLength={280} required
              value={draft.summary} onChange={e => setDraft({ ...draft, summary: e.target.value })} />
          </label>
          <div className="flex flex-wrap gap-3 text-sm">
            <button className="rounded border border-border px-3 py-2" type="submit" disabled={saving}>Save brief</button>
            <button className="rounded px-2 py-2" type="button" disabled={saving} onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
            {goal.briefOverride && <button className="rounded px-2 py-2" type="button" disabled={saving} onClick={() => void save(null)}>Reset brief</button>}
          </div>
        </form>
      ) : <button className="rounded border border-border px-3 py-2 text-sm" type="button" disabled={saving}
        onClick={() => setDraft({ title: goalDisplayTitle(goal), summary })}>Edit brief</button>)}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
