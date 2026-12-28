import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, MessageCircleQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { demoLaunchGoal } from '@/data/mockGoals';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useDecisionFixture, workers } from './fixture';
import { decisionApi } from './api';
import { ApiClientError } from '@/services/apiClient';
import type { DecisionRequest, SubmitDecisionAnswer } from './contract';

import { drafts } from './drafts';

export function DecisionSection({ children, demo }: { children: ReactNode; demo?: boolean }) {
  return <section className="rounded-2xl border border-primary/25 bg-card p-5 pr-[84px] lg:pr-5" aria-labelledby="decision-heading">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h3 id="decision-heading" className="flex items-center gap-2 font-heading text-lg font-semibold">
        <MessageCircleQuestion className="h-5 w-5 shrink-0 text-primary" /> Decisions for you
      </h3>
      {demo && <span className="text-xs text-muted-foreground">Workroom preview · Sample data</span>}
    </div>
    <div className="space-y-3">{children}</div>
  </section>;
}

export function DecisionReview() {
  const requests = useDecisionFixture(state => state.requests);
  const [params] = useSearchParams();
  return <DecisionSection demo>
    {requests.map(request => <RequestCard key={request.id} requestId={request.id} initial={request}
      linked={params.get('decision') === request.id} />)}
  </DecisionSection>;
}

export function RequestCard({ initial, requestId, linked, owner }: {
  initial?: DecisionRequest; requestId: string; linked: boolean; owner?: string;
}) {
  const { key: navigation } = useLocation();
  const client = useQueryClient();
  const demoAnswer = useDecisionFixture(state => state.answer);
  const [open, setOpen] = useState(linked && initial?.status !== 'superseded');
  const article = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!linked) return;
    article.current?.scrollIntoView({ block: 'center' });
    if (initial?.status === 'superseded') article.current?.focus({ preventScroll: true });
    else setOpen(true);
    // A navigation, not a data refresh, opens the review.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, navigation]);
  const detailKey = ['decisions', owner, 'detail', requestId];
  const detail = useQuery({ queryKey: detailKey, queryFn: () => decisionApi.detail(requestId), enabled: !!owner && open, retry: false, refetchOnMount: 'always' });
  const request = owner ? detail.data ?? initial : initial;
  const reviewed = owner ? (detail.isSuccess && !detail.isFetching ? detail.data : undefined) : request;
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [conflictVersion, setConflictVersion] = useState<number>();
  const [, redraw] = useState(0);
  const draftKey = JSON.stringify([owner ?? null, requestId, reviewed?.version]);
  const choice = drafts.get(draftKey)?.choice ?? '';
  const value = request?.options.find(option => option.id === request.answer?.optionId)?.label;
  const savedChoice = reviewed?.status === 'answered'
    ? reviewed.options.find(option => option.id === reviewed.answer.optionId)?.label ?? reviewed.answer.optionId
    : undefined;
  const status = request?.status === 'superseded' ? 'Superseded' : request?.status === 'answered' ? 'Answered' : 'Needs your decision';
  const requester = request?.requester;
  const portrait = !owner && workers.find(worker => worker.id === requester?.workerId)?.portrait;
  const work = request?.affectedWork ?? [];
  const workLink = (id: string) => `/workroom?item=${encodeURIComponent(id)}`;
  async function record() {
    if (!reviewed || reviewed.status !== 'pending' || reviewed.version === conflictVersion || !choice || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFeedback('');
    const input = drafts.get(draftKey)?.submission ?? { optionId: choice, version: reviewed.version, idempotencyKey: crypto.randomUUID() };
    drafts.set(draftKey, { choice, submission: input });
    const refresh = () => Promise.all([
      client.invalidateQueries({ queryKey: ['decisions', owner] }),
      client.invalidateQueries({ queryKey: ['workroom-board', owner] }),
    ]);
    try {
      if (owner) {
        const result = await decisionApi.answer(requestId, input);
        client.setQueryData(detailKey, result);
        drafts.delete(draftKey);
        setFeedback('Decision recorded.');
        await refresh();
      } else {
        const result = demoAnswer(requestId, input);
        if (result.status === 200) {
          drafts.delete(draftKey);
          setFeedback('Decision recorded in the preview.');
        } else if (result.status === 400) setFeedback('Choose an available answer.');
        else {
          setConflictVersion(reviewed.version);
          drafts.delete(draftKey);
          setFeedback('This request is no longer current.');
        }
      }
    } catch (error) {
      if (error instanceof ApiClientError && [404, 409].includes(error.status)) {
        setConflictVersion(reviewed.version);
        drafts.delete(draftKey);
        setFeedback('This request is no longer current. Check the refreshed decision.');
        await refresh();
      } else if (owner) {
        // The POST may already have committed. Reconcile through reads only;
        // retain the submission key for an explicit retry of a pending choice.
        await refresh();
        const latest = client.getQueryData<DecisionRequest>(detailKey);
        if (latest && (latest.status !== 'pending' || latest.version !== reviewed.version)) {
          drafts.delete(draftKey);
        }
      } else setFeedback('Could not confirm the answer. Review the request and retry.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return <article ref={article} tabIndex={-1} className="rounded-xl border bg-background/70 p-4 scroll-m-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        {requester && <p className="text-xs font-medium text-muted-foreground">
          <span aria-hidden>{requester.portraitUrl ? <img src={requester.portraitUrl} alt="" className="inline h-5 w-5 rounded-full" /> : portrait} </span>
          {requester.displayName} · {!owner && request?.goalId === demoLaunchGoal.id && <>{demoLaunchGoal.title} · </>}{status}
        </p>}
        <h4 className="mt-1 font-medium">{request?.prompt ?? 'Linked decision'}</h4>
        <p className="mt-1 text-sm text-muted-foreground">{value ?? request?.reason}</p>
        {value && <p className="mt-1 text-sm text-primary" role="status">Decision recorded. Linked work is not marked done.</p>}
        {request?.supersededById && <Link className="mt-2 inline-block text-sm text-primary underline"
          to={`/?decision=${encodeURIComponent(request.supersededById)}`}>Review replacement</Link>}
      </div>
      {(open || request?.status !== 'superseded') && (value && !open && work.length
        ? <Link className="inline-flex items-center gap-1 text-sm text-primary underline" to={workLink(work[0].id)}>View Workroom <ArrowUpRight size={14} /></Link>
        : <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm">Review decision</Button></DialogTrigger>
          <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-xl sm:max-w-lg"
            onOpenAutoFocus={event => { event.preventDefault(); title.current?.focus({ preventScroll: true }); }}>
            <DialogHeader className="pr-6 text-left">
              <DialogTitle ref={title} tabIndex={-1}>{request?.prompt ?? 'Linked decision'}</DialogTitle>
              <DialogDescription>{requester?.displayName ? `${requester.displayName}. ` : ''}{request?.reason ?? 'Review the linked request.'}</DialogDescription>
            </DialogHeader>
            {owner && detail.isFetching && <p role="status">Loading current decision…</p>}
            {owner && detail.isError && <p role="alert">{detail.error instanceof ApiClientError && detail.error.status === 404
              ? 'This decision is unavailable.' : 'Could not load the decision.'} <Button size="sm" variant="outline" onClick={() => void detail.refetch()}>Retry</Button></p>}
            {savedChoice !== undefined && <div className="rounded-lg border p-3 text-sm">
              <h5 className="font-medium">Answered</h5>
              <p>Saved choice: {savedChoice}</p>
            </div>}
            {!!work.length && <div className="rounded-lg border p-3 text-sm">
              <h5 className="font-medium">Affected Workroom items</h5>
              <ul className="mt-2 space-y-1">{work.map(item => <li key={item.id}>
                <Link className="text-primary underline" to={workLink(item.id)}>{item.title}</Link>
              </li>)}</ul>
            </div>}
            {reviewed?.status === 'superseded' && <div className="space-y-2">
              <p role="status">This request was superseded. No answer was recorded.</p>
              <Link className="inline-flex min-h-11 items-center text-primary underline"
                to={`/?decision=${encodeURIComponent(reviewed.supersededById)}`}
                onClick={() => setOpen(false)}>Review replacement</Link>
            </div>}
            <p className="text-sm text-muted-foreground">Recording an answer does not complete a task or your goal.</p>
            {reviewed?.status === 'pending' && reviewed.version !== conflictVersion && <form className="space-y-3" onSubmit={event => {
              event.preventDefault();
              void record();
            }}>
              <fieldset disabled={busy} className="space-y-2">
                <legend className="mb-2 text-sm font-medium">Your answer</legend>
                {reviewed.options.map(option => <label key={option.id} className="flex min-h-11 items-center gap-3 rounded-lg border px-3 text-sm">
                  <input type="radio" name="decision-choice" checked={choice === option.id} onChange={() => {
                    drafts.set(draftKey, { choice: option.id });
                    redraw(n => n + 1);
                  }} />
                  {option.label}
                </label>)}
              </fieldset>
              <Button type="submit" disabled={!choice || busy}>{busy ? 'Recording…' : 'Record decision'}</Button>
            </form>}
            {owner && !busy && reviewed?.status === 'pending' && drafts.get(draftKey)?.submission && (
              <p role="status" className="text-sm text-muted-foreground">
                Could not confirm the answer. This decision is still pending. Review your choice before retrying.
              </p>
            )}
            {feedback && reviewed?.status !== 'superseded' && <p role="status" className="text-sm text-primary">{feedback}</p>}
            {(value || savedChoice !== undefined) && <Button variant="outline" onClick={() => setOpen(false)}>Close review</Button>}
          </DialogContent>
        </Dialog>)}
    </div>
  </article>;
}
