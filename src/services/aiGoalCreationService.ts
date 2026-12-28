import { apiClient } from './apiClient';
import type { Goal } from '@/types/goals';

export interface GoalCreationResponse {
  content: string;
  goalCreated: boolean;
  goal?: Goal;
  goalPreview?: string;
  awaitingConfirmation?: boolean;
  proposalType?: 'confirm_edit_cancel' | 'accept_decline';
}

export const aiGoalCreationService = {
  /**
   * Start goal creation session with OpenAI thread
   */
  async startSession() {
    return apiClient.post('/ai/goal-creation/start');
  },

  /**
   * Send message in goal creation flow
   */
  async chat(message: string, signal?: AbortSignal): Promise<GoalCreationResponse> {
    return apiClient.post('/ai/goal-creation/chat', { message }, true, signal);
  },

  /**
   * Confirm and create the goal (user clicked "Looks good!")
   */
  async confirmGoal(): Promise<GoalCreationResponse> {
    return apiClient.put('/ai/goal-creation/confirm');
  },

  /**
   * Cancel goal creation and delete the thread
   */
  async cancelSession() {
    return apiClient.delete('/ai/goal-creation/cancel');
  },

  /**
   * Clear the goal creation session (keeps thread)
   */
  async clearSession() {
    return apiClient.delete('/ai/goal-creation/session');
  },
};

/**
 * Service for continuing conversations about existing goals
 */
export interface GoalChatResponse {
  content: string;
}

export const aiGoalChatService = {
  /**
   * Send message to continue conversation about a goal
   */
  async chat(goalId: string, message: string): Promise<GoalChatResponse> {
    return apiClient.post<GoalChatResponse>(`/ai/goal-chat/${goalId}`, { message });
  },
};
