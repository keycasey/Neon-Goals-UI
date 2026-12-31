import type { ProjectBoardEpic } from '@/features/decisions/workroom-contract';
import { WorkItemDetail, TaskRows } from '@/features/decisions/WorkroomViews';
import { WorkroomContext } from '@/features/decisions/workroom-data';
import { useDemoWorkroom } from '@/features/decisions/demo-workroom';
import { WorkroomProjects } from '@/components/WorkroomProjects';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, PanelsTopLeft } from 'lucide-react';
import { useViewStore } from '@/store/useViewStore';
import { Button } from '@/components/ui/button';
import { demoLaunchGoal } from '@/data/mockGoals';
import { cn } from '@/lib/utils';
import { boardFor, lanes } from '@/features/decisions/fixture';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/useAuthStore';
import { decisionApi } from '@/features/decisions/api';
import { decisionStateLabel, decisionTitle } from '@/features/decisions/decision-state';
import type { Item } from '@/features/decisions/fixture';
import type { DecisionRequest, DecisionWorkItem } from '@/features/decisions/contract';
import { goalsService } from '@/services/goalsService';
import { useGoalsStore } from '@/store/useGoalsStore';
import type { WorkroomGoalItem } from '@/features/decisions/workroom-contract';
import WorkroomEvidence from './WorkroomEvidence';

export default function Workroom() {
  const [params] = useSearchParams();
  const demo = useAuthStore(state => state.isDemoMode);
  const owner = useAuthStore(state => state.user?.id);
  if (params.get('view') === 'evidence') return <WorkroomEvidence />;
  return demo ? <DemoBoard /> : owner ? <OwnerBoard key={owner} owner={owner} /> : null;
}
const statusLane: Record<DecisionWorkItem['status'], Item['lane']> = {
  ready: 'Ready', in_progress: 'In progress', blocked: 'Waiting', completed: 'Done',
};
const goalStatusLane: Record<WorkroomGoalItem['status'], Item['lane']> = {
  backlog: 'Ready', active: 'In progress', ready_to_review: 'Ready to review', completed: 'Done',
};
function DemoBoard() {
  const data = useDemoWorkroom();
  return <WorkroomContext.Provider value={data}>
    <Board items={data.items} roster={data.workers} decisions={data.requests} demo />
  </WorkroomContext.Provider>;
}
function OwnerBoard({ owner }: { owner: string }) {
  const board = useQuery({ queryKey: ['workroom-board', owner], queryFn: decisionApi.board, retry: false });
  // The board carries decision ids only; titles and states come from the
  // owner's decisions so each card link can name the request it opens.
  const decisions = useQuery({ queryKey: ['decisions', owner, 'list'], queryFn: decisionApi.list, retry: false });
  return <Board
    linkedEpics={board.data?.linkedEpics}
    decisions={decisions.data}
    decisionsPending={decisions.isPending}
    decisionsFailed={decisions.isError}
    onReviewChange={async (id, status) => {
      await goalsService.update(id, { status });
      await Promise.all([board.refetch(), useGoalsStore.getState().fetchGoals()]);
    }}
    items={[...(board.data?.items.map(item => ({
      id: item.id, title: item.title, workerId: item.assignedWorkerId ?? undefined,
      points: item.points ?? 0,
      ...('projectId' in item ? {project: { id: item.projectId, epicId: item.epicId, pickupAcknowledged: item.pickupAcknowledged, estimated: item.points != null, title: item.projectTitle, issueNumber: item.issueNumber }, note: item.acceptance} : {}),
      lane: statusLane[item.status], decisionIds: item.decisionRequestIds,
    })) ?? []), ...(board.data?.goalItems ?? []).map(goal => ({
      id: goal.id, title: goal.title, points: 0, lane: goalStatusLane[goal.status], goalStatus: goal.status,
    }))]}
    roster={board.data?.workers.map(worker => ({
      id: worker.workerId, name: worker.displayName, portraitUrl: worker.portraitUrl, capacity: worker.capacityPoints,
    })) ?? []}
    loading={board.isPending} retry={board.isError ? () => void board.refetch() : undefined} />;
}
type Worker = { id: string; name: string; capacity: number; portrait?: string; portraitUrl?: string | null };
function Board({ items, roster, linkedEpics, demo, loading, retry, decisions, decisionsPending, decisionsFailed, onReviewChange }: {
  linkedEpics?: ProjectBoardEpic[];
  items: Item[]; roster: Worker[]; demo?: boolean; loading?: boolean; retry?: () => void;
  onReviewChange?: (id: string, status: 'active' | 'ready_to_review') => Promise<void>;
  decisions?: DecisionRequest[]; decisionsPending?: boolean; decisionsFailed?: boolean;
}) {
  const sidebarOpen = useViewStore(state => state.sidebarOpen);
  const [params] = useSearchParams();
  const [detailId, setDetailId] = useState<string>();
  const detail = demo && detailId && {id: detailId};
  const [taskView, setTaskView] = useState(false);
  const [filterIds, setSelected] = useState<string[]>([]);
  // A refresh can remove the last item assigned to a worker. Forget vanished
  // filters so the board cannot stay empty or reapply one when they return.
  const selected = filterIds.filter(id => roster.some(worker => worker.id === id));
  if (!loading && !retry && selected.length !== filterIds.length) {
    setSelected(selected);
  }
  const projectsEnabled = !demo && import.meta.env.VITE_WORKROOM_PROJECTS_ENABLED === "true";
  const focus = params.get('item');
  const { visible, used, total, percent } = boardFor(items, selected, roster);
  const target = useRef<HTMLElement>(null);
  const { key } = useLocation();
  const focusedLane = visible.find(item => item.id === focus)?.lane;
  useEffect(() => {
    if (!focusedLane || loading || retry) return;
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView({ block: 'center' });
  // Retry is a callback recreated on error renders; only availability matters.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, focus, focusedLane, loading, !!retry]);
  if (!demo && detailId && !loading && !retry && items.some(i => i.id === detailId && i.project)) {
    const projectItems = items.filter(i => i.project);
    const epics = (linkedEpics ?? []).map(e => ({
      ...e, title: e.key + ' · ' + e.title,
      itemIds: new Set(projectItems.filter(i => i.project?.id === e.projectId && i.project.epicId === e.id).map(i => i.id)),
    })).filter(e => e.itemIds.size > 0);
    return <WorkroomContext.Provider value={{
      sample: false, items: projectItems, epics, workers: roster, tasks: [], messages: {}, requests: [],
      acceptance: Object.fromEntries(projectItems.map(i => [i.id, i.note ?? 'Not provided'])),
    }}>
      <WorkItemDetail item={{ id: detailId }} onClose={() => setDetailId(undefined)} />
    </WorkroomContext.Provider>;
  }
  if (detail) return <WorkItemDetail item={detail} onClose={()=>setDetailId(undefined)}/>;
  return <main className={cn('min-h-screen bg-background pt-20 text-foreground lg:pl-12', sidebarOpen && 'lg:pl-[280px]')}>
    <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6">
      <Link to="/?today" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={16} /> Today</Link>
      <header className="mb-6 mt-5 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/15 via-card to-accent/10 p-5 sm:p-7">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-primary"><PanelsTopLeft size={16} /> {demo ? "Workroom · Sample data" : "Workroom"}</p>
        <h1 className="mt-2 font-heading text-3xl font-bold">{demo ? demoLaunchGoal.title : "Work items"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Team execution, separate from your personal decisions and tasks.</p>
      </header>
      {loading ? <p role="status">Loading Workroom…</p>
        : retry ? <p role="alert">Could not load Workroom. <Button size="sm" variant="outline" onClick={retry}>Retry</Button></p>
        : projectsEnabled && !items.length && !roster.length && !focus
          ? <p className="text-sm text-muted-foreground" role="status">No goal-linked work items yet.</p>
          : <>
      {!items.length && <p className="mb-4" role="status">No work items yet.</p>}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-4">
        <div role="group" aria-label="Filter by worker" className="flex min-w-0 max-w-full flex-wrap gap-2">
          <Button size="sm" variant={!selected.length ? 'secondary' : 'outline'} aria-pressed={!selected.length} onClick={() => setSelected([])}>All workers</Button>
          {roster.map(worker => <Button key={worker.id} size="sm" className="h-auto min-h-9 min-w-0 max-w-full whitespace-normal py-2" variant={selected.includes(worker.id) ? 'secondary' : 'outline'}
            aria-pressed={selected.includes(worker.id)} onClick={() => setSelected(current => current.includes(worker.id)
              ? current.filter(id => id !== worker.id) : [...current, worker.id])}>
            <span aria-hidden className="shrink-0 text-primary">{worker.portraitUrl ? <img alt="" src={worker.portraitUrl} className="h-5 w-5 rounded-full" /> : worker.portrait ?? worker.name.slice(0, 1)}</span><span className="min-w-0 text-left [overflow-wrap:anywhere]">{worker.name}</span>
          </Button>)}
        </div>
        <div className="min-w-40" aria-live="polite">
          {total > 0 ? (
            <>
              <p className="text-sm font-semibold">{used} / {total} pts · {percent}%</p>
              <p className="text-xs text-muted-foreground">Assigned unfinished capacity</p>
              <progress className="mt-1 h-2 w-full accent-primary" aria-label="Assigned unfinished capacity" max={100} value={Math.min(100, percent)} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{roster.length ? 'Capacity not configured' : 'No workers on this board yet.'}</p>
          )}
        </div>
      </div>
      {visible.some(item=>item.project && !item.project.estimated) && <p className="mb-3 text-sm text-muted-foreground">Unestimated project work is excluded from the displayed total.</p>}
      {focus && !visible.some(item => item.id === focus) && <p role="status" className="mb-3 text-sm text-muted-foreground">
        {items.some(item => item.id === focus) ? 'The linked item is hidden by your worker filter.' : 'This linked work item is unavailable.'}
      </p>}
      {demo && <>
        <div role="group" aria-label="Board view" className="mb-3 flex items-center gap-2">
          <Button size="sm" variant={!taskView?'secondary':'outline'} aria-pressed={!taskView} onClick={()=>setTaskView(false)}>Work items</Button>
          <Button size="sm" variant={taskView?'secondary':'outline'} aria-pressed={taskView} onClick={()=>setTaskView(true)}>Tasks</Button>
          <span className="text-xs text-muted-foreground">Changes reset on reload</span>
        </div>
        <TaskRows active={taskView} items={visible} open={setDetailId}/>

      </>}
      {!taskView && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Work item Kanban">
        {lanes.map(lane => {
          const group = visible.filter(item => item.lane === lane);
          return <section key={lane} aria-label={lane} className="min-w-0 rounded-xl border bg-muted/30 p-3">
            <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">{lane}
              <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{group.length}</span></h2>
            <div className="space-y-2">
              {!group.length && <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">No items</p>}
              {group.map(item => {
                const worker = roster.find(worker => worker.id === item.workerId);
                return <article key={item.id} data-work-item-id={item.id} ref={focus === item.id ? target : undefined} tabIndex={focus === item.id ? -1 : undefined} aria-label={item.title} className={cn('relative scroll-mt-24 [overflow-wrap:anywhere] rounded-lg border bg-card p-3', focus === item.id && 'border-primary ring-1 ring-primary')}>
                  {focus === item.id && <p className="mb-1 text-xs font-medium text-primary">Linked work item</p>}
                  {item.project && <p className="mb-1 text-xs text-primary">{item.project.title}{item.project.issueNumber != null && <> · GitHub issue #{item.project.issueNumber}</>}</p>}
                  <h3 className="text-sm font-medium">{item.goalStatus ? <Link className="hover:underline" to={`/goals/${encodeURIComponent(item.id)}`}>{item.title}</Link> : demo || item.project ? <button className="text-left after:absolute after:inset-0 hover:underline" onClick={()=>setDetailId(item.id)}>{item.title}</button> : item.title}</h3>
                  {item.goalStatus && onReviewChange && (item.goalStatus === 'active' || item.goalStatus === 'ready_to_review') &&
                    <ReviewControl id={item.id} reviewing={item.goalStatus === 'ready_to_review'} save={onReviewChange} />}
                  {!item.goalStatus && <p className="mt-1 text-xs text-muted-foreground"><span aria-hidden>{worker?.portrait} </span>{worker?.name ?? 'Unassigned'} · {item.project && !item.project.estimated ? 'Not estimated' : item.points + ' pts'}</p>}
                  {item.project?.pickupAcknowledged !== undefined && <p className="mt-2 text-xs font-medium text-primary">
                    {item.project.pickupAcknowledged ? 'Pickup acknowledged' : 'Awaiting pickup'}
                  </p>}
                  {item.note && <p className="mt-2 text-xs text-muted-foreground">{item.note}</p>}
                  {(item.decisionIds ?? (item.waitsFor ? [item.waitsFor] : [])).map(id => {
                    const request = decisions?.find(candidate => candidate.id === id);
                    const title = request ? decisionTitle(request) : 'Linked decision';
                    const state = request ? decisionStateLabel(request)
                      : decisionsPending ? 'Loading decision state' : decisionsFailed ? 'Decision state unavailable' : 'Linked decision';
                    const obsolete = request?.status === 'superseded';
                    return <Link key={id} className="relative mt-2 block text-xs underline"
                      aria-label={`${title} · ${state}`}
                      to={`/?decision=${encodeURIComponent(id)}`}>
                      <span className={cn('font-medium', obsolete ? 'text-muted-foreground' : 'text-primary')}>{title}</span>
                      <span className="text-muted-foreground"> · {state}</span>
                    </Link>;
                  })}
                </article>;
              })}
            </div>
          </section>;
        })}
      </div>}
      </>}
      {projectsEnabled && <WorkroomProjects boardItems={retry ? [] : items} />}
      {demo && <Link to="/workroom?view=evidence" className="mt-6 inline-block text-sm text-muted-foreground underline">Waveshare evidence sample</Link>}
    </div>
  </main>;
}

function ReviewControl({ id, reviewing, save }: {
  id: string;
  reviewing: boolean;
  save: (id: string, status: 'active' | 'ready_to_review') => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return <div className="mt-2">
    <Button size="sm" variant="outline" disabled={busy} className="h-auto whitespace-normal text-xs"
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        try { await save(id, reviewing ? 'active' : 'ready_to_review'); }
        catch { setFailed(true); }
        finally { setBusy(false); }
      }}>{busy ? 'Saving…' : reviewing ? 'Return to in progress' : 'Mark ready to review'}</Button>
    {failed && <p role="alert" className="mt-1 text-xs text-destructive">Could not update goal status.</p>}
  </div>;
}
