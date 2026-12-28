import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/useAuthStore';
import { DecisionReview, DecisionSection, RequestCard } from './DecisionReview';
import { decisionApi } from './api';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function ConnectedDecisions() {
  const demo = useAuthStore(state => state.isDemoMode);
  const owner = useAuthStore(state => state.user?.id);
  return demo ? <DecisionReview /> : owner ? <OwnerDecisions key={owner} owner={owner} /> : null;
}

function OwnerDecisions({ owner }: { owner: string }) {
  const [params] = useSearchParams();
  const focused = params.get('decision');
  const list = useQuery({ queryKey: ['decisions', owner, 'list'], queryFn: decisionApi.list, retry: false });
  // The detail endpoint can still succeed when the list is rate-limited.
  // Keep the same keyed card through retries so a dismissed dialog stays closed.
  const cards = new Map(list.data?.map(request => [request.id, request] as const));
  const ids = [...cards.keys()];
  if (focused && !cards.has(focused)) ids.push(focused);

  return <DecisionSection>
    {list.isPending && <p role="status">Loading decisions…</p>}
    {list.isError && <p role="alert">Could not load decisions. <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Retry</Button></p>}
    {list.isSuccess && !ids.length && <p>No decisions yet.</p>}
    {ids.map(id => <RequestCard key={id} initial={cards.get(id)} requestId={id}
      owner={owner} linked={id === focused} />)}
  </DecisionSection>;
}
