import { Landmark } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FinanceGoal } from '@/types/goals';

// Keep one emoji (including joined emoji, flags and keycaps), not arbitrary text,
// in the icon slot. Linked accounts can use the same field for an institution name.
const pictograph = String.raw`\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?`;
const emoji = new RegExp(String.raw`^(?:${pictograph}(?:\u200D${pictograph})*|\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3)$`, 'u');

export function FinanceInstitutionIcon({ value, className }: { value?: string; className?: string }) {
  const icon = value?.trim() ?? '';
  return (
    <div aria-hidden="true" className={cn('flex shrink-0 items-center justify-center overflow-hidden bg-gradient-sunset leading-none', className)}>
      {emoji.test(icon) ? icon : <Landmark className="size-[55%]" />}
    </div>
  );
}

export function FinanceInstitutionName({ goal, className }: {
  goal: Pick<FinanceGoal, 'institutionIcon' | 'accountName'>;
  className?: string;
}) {
  const raw = goal.institutionIcon?.trim() ?? '';
  const account = goal.accountName?.trim() ?? '';
  // 'wallet' is a legacy icon token, not an institution label.
  const institution = !emoji.test(raw) && raw !== 'wallet' && raw.toLowerCase() !== account.toLowerCase() ? raw : '';
  if (!institution && !account) return null;
  return (
    <p className={cn('text-muted-foreground [overflow-wrap:anywhere]', className)}>
      {institution && <span>{institution}</span>}
      {institution && account && ' · '}
      {account && <span>{account}</span>}
    </p>
  );
}
