import { useState, type FormEvent } from "react";
import { epicSchema, type Epic } from "./projectEpicSchema";
import { apiClient, ApiClientError } from "@/services/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const trust = {
  key: "TRUST", title: "Trust", summary: "Safety, privacy and reliability fixes.",
  criteria: "Verify each fix against the reported failure.\nRecord regression coverage before closing.",
};
const blank = { key: "", title: "", summary: "", criteria: "" };

export function ProjectEpics({ projectId, initial, canCreate }: {
  projectId: string; initial: Epic[]; canCreate: boolean;
}) {
  const [epics, setEpics] = useState(() => initial.filter(e => e.projectId === projectId));
  const [draft, setDraft] = useState<typeof blank | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  function start(value: typeof blank | null) { setNotice(""); setDraft(value); }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy || !canCreate) return;
    const input = { key: draft.key.trim(), title: draft.title.trim(), summary: draft.summary.trim(),
      criteria: draft.criteria.split("\n").map(line => line.trim()).filter(Boolean) };
    if (!input.title || !input.summary || !input.criteria.length || input.criteria.length > 30
      || input.criteria.some(line => line.length > 1000)) {
      setNotice("Enter a title, summary and 1–30 criteria of up to 1,000 characters each."); return;
    }
    setBusy(true);
    setNotice("");
    try {
      const epic = epicSchema.parse(await apiClient.post<unknown>(
        "/workroom/projects/" + encodeURIComponent(projectId) + "/epics", input));
      if (epic.projectId !== projectId || epic.key !== input.key) throw new Error("Unexpected Epic");
      setEpics(list => [...list.filter(e => e.id !== epic.id), epic]);
      setDraft(null);
      setNotice(epic.key + " saved. It will appear on the board with its first work item.");
    } catch (error) {
      setNotice(error instanceof ApiClientError && error.status === 409
        ? "That key is already in use. Check the existing Epic or choose another key."
        : "Save not confirmed. Refresh to check the project before trying again.");
    } finally { setBusy(false); }
  }
  return <details className="my-3 rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-medium">Epics ({epics.length})</summary>
    {epics.map(e => <div className="mt-3" key={e.id}>
      <strong>{e.key} · {e.title}</strong><p>{e.summary}</p>
      <ul className="list-disc pl-5">{e.criteria.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </div>)}
    {canCreate && (draft ? <form onSubmit={submit}>
      <fieldset disabled={busy} className="mt-3 grid min-w-0 gap-3">
        <label>Epic key<Input required pattern="[A-Z0-9][A-Z0-9_\-]{0,99}" maxLength={100}
          value={draft.key} onChange={e => setDraft({...draft, key: e.target.value.toUpperCase()})}/></label>
        <label>Title<Input required maxLength={160} value={draft.title} onChange={e => setDraft({...draft, title: e.target.value})}/></label>
        <label>Summary<Textarea required maxLength={2000} value={draft.summary} onChange={e => setDraft({...draft, summary: e.target.value})}/></label>
        <label>Acceptance criteria (one per line)<Textarea required value={draft.criteria} onChange={e => setDraft({...draft, criteria: e.target.value})}/></label>
        <div className="flex flex-wrap gap-2"><Button type="submit">{busy ? "Saving…" : "Save Epic"}</Button>
          <Button type="button" variant="ghost" onClick={() => start(null)}>Cancel</Button></div>
      </fieldset>
    </form> : <div className="mt-3 flex flex-wrap gap-2">
      <Button size="sm" onClick={() => start(blank)}>New Epic</Button>
      {!epics.some(e => e.key === "TRUST") && <Button size="sm" variant="outline" onClick={() => start(trust)}>Set up Trust</Button>}
    </div>)}
    {notice && <p role="status" className="mt-2">{notice}</p>}
  </details>;
}
