import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TodayDashboard } from '@/components/today/TodayDashboard';
import { Button } from '@/components/ui/button';
import '@/index.css';

const items = ['Build the landing page', 'Connect the signup form'];
const choices = ['Open signup', 'Invite only'] as const;

function Preview() {
  const [view, setView] = useState<'today' | 'goal' | 'board'>('today');
  const [answer, setAnswer] = useState<typeof choices[number]>();
  const obsolete = new URLSearchParams(location.search).has('superseded');
  const status = obsolete ? 'Superseded · no reply needed' : answer || 'Who can join at launch?';
  const card = 'space-y-4 rounded-2xl border border-primary/30 bg-card p-5';
  const request = (
    <section className={card}>
      <p className="text-sm text-primary">Launch website · Requested by Neon</p>
      <h2 className="font-heading text-xl font-bold" role="status">{status}</h2>
      {!obsolete && !answer && <p>The signup policy determines the page copy and who gets access.</p>}
      {view === 'today' ? (
        <Button onClick={() => setView('goal')}>{obsolete || answer ? 'View decision' : 'Review decision'}</Button>
      ) : (
        <>
          <p className="text-muted-foreground">Affected work: {items.join(' · ')}</p>
          {!obsolete && !answer && (
            <div className="flex flex-wrap gap-3">
              {choices.map(choice => (
                <Button key={choice} onClick={() => setAnswer(previous => previous ?? choice)}>{choice}</Button>
              ))}
            </div>
          )}
          {answer && <p>Two items are ready to resume. Neither is complete.</p>}
          <Button variant="outline" onClick={() => setView('board')}>View in Workroom →</Button>
        </>
      )}
    </section>
  );
  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 md:p-8">
      <p className="text-sm text-accent">NEON / Sample data · No messages sent</p>
      {view !== 'today' && <Button variant="ghost" onClick={() => setView(view === 'board' ? 'goal' : 'today')}>
        ← {view === 'board' ? 'Objective Stack' : 'Today'}
      </Button>}
      <h1 className="font-heading text-3xl font-bold">
        {view === 'today' ? 'Today' : view === 'goal' ? 'Launch website · Objective Stack' : 'Workroom · Launch website'}
      </h1>
      {view === 'today' ? <TodayDashboard decisions={request} /> : view === 'goal' ? request : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={card}>
            <h2 className="font-bold text-primary">{answer ? 'Ready' : 'Waiting for a decision'}</h2>
            <p>{obsolete ? 'Replacement request pending' : status}</p>
            {items.map(item => <p key={item} className="rounded-lg border p-3">{item}</p>)}
          </section>
          <section className={card}>
            <h2 className="font-bold text-accent">Waiting on a teammate</h2>
            <p>Verify domain · awaiting DNS setup</p>
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Preview />);
