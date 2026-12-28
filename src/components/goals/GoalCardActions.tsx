import { Archive, ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import type { Goal } from '@/types/goals';
import { cn } from '@/lib/utils';

interface GoalCardActionsProps {
  goal: Pick<Goal, 'id' | 'status'>;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onSync?: (id: string) => void;
  buyUrl?: string;
}

const controlClass = 'inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-foreground transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function GoalCardActions({ goal, onArchive, onDelete, onSync, buyUrl }: GoalCardActionsProps) {
  return (
    <div role="group" aria-label="Goal actions" className="ml-auto flex max-w-full flex-wrap justify-end gap-1">
      {buyUrl !== undefined && (
        <a href={buyUrl} target="_blank" rel="noopener noreferrer" aria-label="Buy" title="Buy"
          onClick={event => event.stopPropagation()} className={cn(controlClass, 'hover:text-primary')}>
          <ExternalLink className="size-4" />
        </a>
      )}
      {onSync && (
        <button type="button" aria-label="Sync" title="Sync" className={cn(controlClass, 'hover:text-primary')}
          onClick={event => { event.stopPropagation(); onSync(goal.id); }}>
          <RefreshCw className="size-4" />
        </button>
      )}
      {goal.status !== 'archived' && (
        <button type="button" aria-label="Archive" title="Archive" className={cn(controlClass, 'hover:text-warning')}
          onClick={event => { event.stopPropagation(); onArchive(goal.id); }}>
          <Archive className="size-4" />
        </button>
      )}
      <button type="button" aria-label="Delete" title="Delete" className={cn(controlClass, 'hover:text-destructive')}
        onClick={event => { event.stopPropagation(); onDelete(goal.id); }}>
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
