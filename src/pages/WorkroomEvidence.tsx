import { useState } from "react";
import { useViewStore } from "@/store/useViewStore";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";

const checks = [
  ["Verified in simulation", "Screen layout", "A sample frame fits the emulator. Physical display still unverified."],
  ["Receipt only", "Relay test", "The test runner accepted the job. No result has arrived."],
  ["Wake confirmed", "Delivery recheck", "A follow-up is registered. It has not run yet."],
  ["Needs a device", "Physical button", "When the firmware is ready, press the button once to verify capture."],
  ["Unknown", "Battery life", "No measurement yet. No worker assumed active."],
] as const;

export default function WorkroomEvidence() {
  const sidebarOpen = useViewStore(state => state.sidebarOpen);
  const [unresolved, setUnresolved] = useState(false);
  const remaining = checks.filter(([state]) => state !== "Verified in simulation");
  const visible = unresolved ? remaining : checks;
  return <main className={cn("min-h-screen overflow-y-auto bg-background pt-20 text-foreground lg:pl-12", sidebarOpen && "lg:pl-[280px]")}>
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link className="text-sm underline" to="/">← Today</Link>
      <p className="mt-10 text-xs uppercase tracking-widest text-muted-foreground">Workroom · Read-only demo · Sample data</p>
      <h1 className="mt-2 text-3xl font-semibold">Waveshare</h1>
      <p className="mt-3">Capture a voice note on the handheld and confirm delivery in Discord.</p>
      <section className="my-6 rounded-xl border border-amber-500/50 p-5">
        <h2 className="font-semibold">Sample next step: verify the relay result</h2>
        <p>Software checks can proceed without the device. No action is needed in this example.</p>
      </section>
      <h2 className="font-semibold">Evidence · {checks.length - remaining.length} of {checks.length} checks verified in simulation</h2>
      <label className="my-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={unresolved} onChange={event => setUnresolved(event.target.checked)} />
        Show unresolved checks only ({remaining.length})
      </label>
      <ul className="divide-y">{visible.map(([state,title,note]) =>
        <li key={title} className="py-4">
          <div className="flex flex-wrap justify-between gap-2"><strong>{title}</strong><span className="text-sm text-muted-foreground">{state}</span></div>
          <p className="mt-1 text-sm">{note}</p>
        </li>)}</ul>
      <details className="mt-6"><summary>Earlier evidence · not active work</summary>
        <p className="py-3">The wristwatch layout was superseded by the handheld design.</p>
      </details>
      <details className="mt-6">
        <summary>Report a Workroom bug</summary>
        <div className="space-y-2 py-3 text-sm">
          <p>Agents and users: report ordinary bugs under Issues in the public GitHub repository <code>keycasey/Neon-Goals-UI</code>. Search for duplicates first, then include the build, sanitized steps, and expected versus actual behavior.</p>
          <p>For suspected data leaks or access-control problems, notify the project owner in the authorized project thread instead. Never include credentials, private links, or raw logs in a public report.</p>
        </div>
      </details>
    </div>
  </main>;
}
