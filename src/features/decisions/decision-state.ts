import type { DecisionRequest } from './contract';

/** Title shown for a linked decision. */
export function decisionTitle(request: DecisionRequest | undefined): string {
  return request?.prompt.trim() || 'Linked decision';
}

/**
 * Human state of a linked decision. The Workroom board carries decision ids
 * only, so the owner-facing state comes from the decision request itself.
 */
export function decisionStateLabel(request: DecisionRequest | undefined): string {
  if (!request) return 'State unavailable';
  if (request.status === 'superseded') return 'Superseded';
  if (request.status === 'answered') {
    const option = request.options.find(candidate => candidate.id === request.answer.optionId);
    return `Answered · ${option?.label ?? request.answer.optionId}`;
  }
  return 'Needs your decision';
}
