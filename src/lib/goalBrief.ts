import type { Goal } from '@/types/goals';

function excerpt(source: string, max: number) {
  const text = source.replace(/```[\s\S]*?(?:```|$)/gu, ' ')
    .replace(/https?:\/\/[^\s<>"`]+/gu, '[link]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, '[account]')
    .replace(/\b(?:password|passphrase|secret|(?:api|access|auth)[ _-]?key|(?:access|refresh|auth)[ _-]?token)\s*[:=]\s*[^\r\n]+/giu, '[redacted]')
    .replace(/\bBearer\s+[^\s]+/giu, '[redacted]')
    .replace(/^[#>* -]+/gmu, '').replace(/\s+/gu, ' ').trim();
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const start = chars.slice(0, max - 1).join('');
  return (start.includes(' ') ? start.replace(/\s+\S*$/u, '') : start) + '…';
}

export function goalDisplayTitle(goal: Goal) {
  if (!goal.agentCreated) return goal.title;
  return goal.briefOverride?.title ?? goal.generatedBrief?.title ?? (excerpt(goal.title, 90) || 'Agent-created goal');
}

export function goalDisplaySummary(goal: Goal) {
  if (!goal.agentCreated) return goal.description;
  return goal.briefOverride?.summary ?? goal.generatedBrief?.summary ?? excerpt(goal.description, 180);
}

export function goalNeedsInput(goal: Goal) {
  if (!goal.agentCreated) return '';
  // Only surface an explicit label in the source, never an AI-inferred action.
  const source = goal.description.replace(/```[\s\S]*?(?:```|$)/gu, '');
  return excerpt(source.match(/^\s*(?:#{1,6}\s+)?Needs your input:\s*([^\r\n]+)$/imu)?.[1] ?? '', 180);
}
