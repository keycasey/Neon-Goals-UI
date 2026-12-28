import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function ListLoadError({ message, retry }: { message: string; retry: () => Promise<void> }) {
  return (
    <Alert className="flex flex-wrap items-center justify-between gap-3 border-destructive/40 bg-card">
      <span>{message}</span>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => void retry()}>
        Retry
      </Button>
    </Alert>
  );
}
