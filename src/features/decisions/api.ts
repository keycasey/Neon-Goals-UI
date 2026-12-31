import { apiClient } from '@/services/apiClient';
import type { DecisionRequest, SubmitDecisionAnswer } from './contract';
import type { WorkroomBoard } from './workroom-contract';

const path = '/decision-requests';
const detail = (id: string) => `${path}/${encodeURIComponent(id)}`;
export const decisionApi = {
  list: () => apiClient.get<DecisionRequest[]>(path),
  detail: (id: string) => apiClient.get<DecisionRequest>(detail(id)),
  answer: (id: string, input: SubmitDecisionAnswer) => apiClient.post<DecisionRequest>(`${detail(id)}/answer`, input),
  board: () => apiClient.get<WorkroomBoard>(import.meta.env.VITE_WORKROOM_PROJECTS_ENABLED === 'true' ? '/workroom/board?goals=1&projects=1' : '/workroom/board?goals=1'),
};
