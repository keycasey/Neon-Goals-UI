import type { SubmitDecisionAnswer } from './contract';

// Navigation-only memory, isolated by owner, request ID and reviewed version.
export const drafts = new Map<string, { choice: string; submission?: SubmitDecisionAnswer }>();
export function clearDecisionDrafts() { drafts.clear(); }
