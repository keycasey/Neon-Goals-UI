import { create } from 'zustand';
import { demoLaunchGoal } from '@/data/mockGoals';
import type { DecisionRequest, DecisionWorkItem, SubmitDecisionAnswer } from './contract';

export const workers = [
  { id: 'neon', name: 'Neon', portrait: '✦', capacity: 20 },
  { id: 'chad', name: 'Chad', portrait: '◈', capacity: 20 },
];
export const lanes = ['Ready', 'In progress', 'Waiting', 'Ready to review', 'Done'] as const;
type Lane = typeof lanes[number];
export type Item = { id: string; title: string; workerId?: string; points: number; lane: Lane; goalStatus?: 'backlog' | 'active' | 'ready_to_review' | 'completed'; waitsFor?: string; decisionIds?: string[]; note?: string; project?: { id: string; estimated?: boolean; pickupAcknowledged?: boolean; epicId?: string; title: string; issueNumber: number | null } };

const launchDecision = 'launch-scope';
const templateDecision = 'launch-scope-draft';

const initialItems: Item[] = [
  { id: 'copy', title: 'Draft homepage copy', workerId: 'neon', points: 3, lane: 'Ready' },
  { id: 'landing', title: 'Build the landing page', workerId: 'neon', points: 5, lane: 'Waiting', waitsFor: launchDecision, decisionIds: [launchDecision, templateDecision] },
  { id: 'checklist', title: 'Prepare the launch checklist', workerId: 'chad', points: 3, lane: 'Waiting', waitsFor: launchDecision, decisionIds: [launchDecision] },
  { id: 'preview', title: 'Verify the preview URL', workerId: 'chad', points: 2, lane: 'Waiting', note: 'Waiting on Neon’s preview build. Nothing for you to do.' },
  { id: 'analytics', title: 'Outline launch metrics', points: 2, lane: 'Ready' },
  { id: 'brief', title: 'Write the launch brief', workerId: 'chad', points: 2, lane: 'Done' },
];

const siteRequest = {
  id: launchDecision, goalId: demoLaunchGoal.id, version: 1,
  requester: { workerId: 'neon', displayName: 'Neon', portraitUrl: null },
  prompt: 'What should the first launch include?',
  reason: 'The landing page and launch checklist need one scope before work can resume.',
  options: [{ id: 'landing-only', label: 'Landing page only' }, { id: 'signup', label: 'Landing page + signup' }],
  createdAt: '2026-12-27T04:00:00.000Z',
  affectedWork: initialItems.filter(item => item.waitsFor === launchDecision).map(item =>
    ({ id: item.id, title: item.title, status: 'blocked' as const })),
};

const initialRequests: DecisionRequest[] = [
  { ...siteRequest, status: 'pending', answer: null, supersededById: null },
  { ...siteRequest, id: templateDecision, version: 2, prompt: 'Pick a launch template',
    reason: 'Replaced by the launch scope decision.',
    options: [{ id: 'product', label: 'Product showcase' }, { id: 'waitlist', label: 'Waitlist signup' }],
    createdAt: '2026-12-26T18:00:00.000Z',
    affectedWork: siteRequest.affectedWork.filter(item => item.id === 'landing'),
    status: 'superseded', answer: null, supersededById: siteRequest.id },
];

const workStatus: Record<Lane, DecisionWorkItem['status']> = {
  Ready: 'ready', 'In progress': 'in_progress', Waiting: 'blocked', 'Ready to review': 'in_progress', Done: 'completed',
};

type AnswerResult =
  | { status: 200; request: DecisionRequest }
  | { status: 400 | 404 | 409 };
type FixtureState = {
  reset: () => void;
  requests: DecisionRequest[];
  items: Item[];
  edit: (id: string, patch: Partial<Pick<Item, "lane" | "workerId">>) => void;
  notices: { requestId: string; workerId: string }[];
  answer: (id: string, input: SubmitDecisionAnswer) => AnswerResult;
};

// Nonpersistent owner-demo adapter with the Service's answer contract. The
// outbox is simulated; no worker is contacted and no live request is sent.
export const createDecisionFixture = () => {
  const submissions = new Map<string, SubmitDecisionAnswer>();
  return create<FixtureState>((set, get) => ({
    requests: initialRequests,
    items: initialItems,
    notices: [],
    reset() {
      submissions.clear();
      set({ items: initialItems, requests: initialRequests, notices: [] });
    },
    edit(id, patch) {
      const {items,requests}=get();
      const item=items.find(i=>i.id===id);
      if(!item || (item.waitsFor && patch.lane)) return;
      const updated={...item,...patch};
      set({
        items:items.map(i=>i.id===id?updated:i),
        requests:requests.map(r=>({...r,affectedWork:r.affectedWork.map(w=>w.id===id?{...w,status:workStatus[updated.lane]}:w)})),
      });
    },
    answer(id, input) {
      const state = get();
      const request = state.requests.find(request => request.id === id);
      if (!request) return { status: 404 };
      const previous = submissions.get(id);
      if (previous && previous.version === input.version && previous.optionId === input.optionId &&
          previous.idempotencyKey === input.idempotencyKey) return { status: 200, request };
      if (request.status !== 'pending' || request.version !== input.version) return { status: 409 };
      if (!input.idempotencyKey.trim() || !request.options.some(option => option.id === input.optionId)) return { status: 400 };
      const items = state.items.map(item => item.waitsFor === id && item.lane === 'Waiting'
        ? { ...item, lane: 'Ready' as const, waitsFor: undefined }
        : item);
      const updated: DecisionRequest = {
        ...request, status: 'answered', version: request.version + 1,
        answer: { optionId: input.optionId, answeredAt: new Date().toISOString() },
      };
      const requests = state.requests.map(entry => {
        const record = entry.id === id ? updated : entry;
        return { ...record, affectedWork: record.affectedWork.map(work => {
          const item = items.find(item => item.id === work.id);
          return item ? { ...work, status: workStatus[item.lane] } : work;
        }) };
      });
      const result = requests.find(entry => entry.id === id) ?? updated;
      submissions.set(id, { ...input });
      set({ requests, items, notices: [...state.notices, { requestId: id, workerId: request.requester.workerId }] });
      return { status: 200, request: result };
    },
  }));
};

export const useDecisionFixture = createDecisionFixture();

export function boardFor(items: Item[], selectedWorkerIds: string[], roster: {id: string; capacity: number}[] = workers) {
  const selected = roster.filter(worker => !selectedWorkerIds.length || selectedWorkerIds.includes(worker.id));
  const assigned = new Set(selected.map(worker => worker.id));
  const unique = [...new Map(items.map(item => [item.id, item])).values()];
  const used = unique.reduce((sum, item) =>
    item.workerId && assigned.has(item.workerId) && item.lane !== 'Done' ? sum + item.points : sum, 0);
  const total = selected.reduce((sum, worker) => sum + worker.capacity, 0);
  return {
    visible: selectedWorkerIds.length ? unique.filter(item => item.workerId && assigned.has(item.workerId)) : unique,
    used, total, percent: total ? Math.round(100 * used / total) : 0,
  };
}
