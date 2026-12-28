import { TaskCard } from "./TaskCard";
import { phases, useWorkroom } from "./workroom-data";
import { useState } from "react";
import { ObjectFrame } from "@/components/layout/ObjectFrame";
import { useViewStore } from "@/store/useViewStore";
import { ArrowLeft, MessageCircle, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lanes, type Item } from "./fixture";

function EpicDetail({ id, open }: { id: string; open: (id: string) => void }) {
  const { items, requests, epics, workers, sample } = useWorkroom();
  const epic = epics.find((e) => e.id === id);
  if (!epic) return null;
  const itemIds = epic.itemIds;
  const scope = items.filter((i) => itemIds.has(i.id));
  const incomplete = scope.some(i => i.project && !i.project.estimated);
  const total = scope.reduce((n, i) => n + i.points, 0);
  const done = scope.reduce(
    (n, i) => n + (i.lane === "Done" ? i.points : 0),
    0,
  );
  return (
    <div className="space-y-5">
      <p>{epic.summary}</p>
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="work">Work items ({scope.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-4 text-sm">
          <div className="rounded-lg bg-muted p-3">
            {incomplete ? "Point total unavailable · missing estimates" : <>
            {done} / {total} points complete · {total - done} remaining
            <progress
              className="mt-2 block w-full accent-primary"
              aria-label="Epic progress"
              value={done}
              max={total || 1}
            /></>}
          </div>
          <h3 className="font-semibold">Acceptance criteria</h3>
          <ul className="list-disc space-y-1 pl-5">
            {epic.criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {sample && <h3 className="font-semibold">Timeline</h3>}
          {requests
            .filter((r) => r.affectedWork.some((w) => itemIds.has(w.id)))
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .map((r) => (
              <p key={r.id}>
                <time dateTime={r.createdAt}>{r.createdAt.slice(0, 10)}</time> ·
                Requested: {r.prompt}
              </p>
            ))}
        </TabsContent>
        <TabsContent value="work">
          <ul className="divide-y">
            {scope.map((i) => (
              <li key={i.id} className="py-2 text-sm">
                <button
                  className="font-semibold hover:underline"
                  onClick={() => open(i.id)}
                >
                  {i.title}
                </button>
                <div className="text-xs text-muted-foreground">
                  {i.lane} ·{" "}
                  {workers.find((w) => w.id === i.workerId)?.name ??
                    "Unassigned"}{" "}
                  · {i.project && !i.project.estimated ? "Not estimated" : i.points + " pts"}
                </div>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </div>
  );
}

const control = "min-h-8 min-w-0 rounded-md border bg-background px-1 text-xs";
function Fields({ item: i }: { item: Item }) {
  const { edit, workers } = useWorkroom();
  if (!edit) return <div className="space-y-1 text-sm">
    {i.project?.pickupAcknowledged !== undefined && <p className="font-medium text-primary">
      {i.project.pickupAcknowledged ? "Pickup acknowledged" : "Awaiting pickup"}
    </p>}
    <p>{i.project?.title}{i.project?.issueNumber != null && " · GitHub issue #" + i.project.issueNumber}</p>
    <p>{i.lane} · {workers.find(w => w.id === i.workerId)?.name ?? "Unassigned"}</p>
  </div>;
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      <label className="text-xs">
        Status
        <select
          className={control + " block w-full"}
          aria-label={"Status: " + i.title}
          disabled={!!i.waitsFor}
          value={i.lane}
          onChange={(e) => edit(i.id, { lane: e.target.value as Item["lane"] })}
        >
          {lanes.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <label className="text-xs">
        Assignee
        <select
          className={control + " block w-full"}
          aria-label={"Assignee: " + i.title}
          value={i.workerId ?? ""}
          onChange={(e) =>
            edit(i.id, { workerId: e.target.value || undefined })
          }
        >
          <option value="">Unassigned</option>
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      {i.waitsFor && (
        <span className="text-xs text-muted-foreground sm:col-span-2">
          Needs a decision
        </span>
      )}
    </div>
  );
}

function ItemContent({
  item,
  open,
}: {
  item: Item;
  open: (id: string) => void;
}) {
  const { tasks, acceptance, epics } = useWorkroom();
  const epic = epics.find((e) => e.itemIds.has(item.id));
  const children = tasks.filter((t) => t.parent === item.id);
  return (
    <section className="min-w-0 space-y-4">
      {epic && (
        <button
          className="text-primary hover:underline"
          onClick={() => open("epic:" + epic.id)}
        >
          Epic · {epic.title}
        </button>
      )}
      <Fields item={item} />
      {!item.project && item.note && <p>{item.note}</p>}
      <h3 className="font-semibold">Acceptance criteria</h3>
      <p>{acceptance[item.id]}</p>
      {!item.project && <><h3 className="font-semibold">Tasks · {children.length}</h3>
      {!children.length && <p>No tasks yet.</p>}
      <ul className="divide-y">
        {children.map((t) => (
          <li key={t.id} className="flex justify-between gap-2 py-2">
            <button
              className="text-left hover:underline"
              onClick={() => open("task:" + t.id)}
            >
              {t.title}
            </button>
            <span className="shrink-0 text-muted-foreground">{t.phase}</span>
          </li>
        ))}
      </ul></>}
    </section>
  );
}
function Chatter({ objectKey }: { objectKey: string }) {
  const { messages, comment, sample } = useWorkroom();
  if (!comment) return <section aria-label="Chatter" className="space-y-3 p-5">
    <h3 className="font-semibold">Chatter</h3>
    <p className="text-sm text-muted-foreground">Comments are not connected for project work yet.</p>
  </section>;
  return (
    <section
      aria-label="Chatter"
      className="flex h-full min-w-0 flex-col gap-4 overflow-y-auto bg-card p-5"
    >
      <h3 className="font-semibold">Chatter</h3>
      {sample && (
        <p className="text-xs text-muted-foreground">
          Demo comments stay here until reload. No agent is notified.
        </p>
      )}
      <div role="log" className="flex-1 min-h-24 space-y-2 overflow-auto">
        {(messages[objectKey] ?? []).map((text, n) => (
          <p
            key={n}
            className="rounded-lg bg-muted p-3 [overflow-wrap:anywhere]"
          >
            <strong className="block text-xs text-primary">You</strong>
            {text}
          </p>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const text = String(
            new FormData(e.currentTarget).get("comment") ?? "",
          ).trim();
          if (text) {
            comment(objectKey, text);
            e.currentTarget.reset();
          }
        }}
      >
        <textarea
          name="comment"
          aria-label="Comment"
          placeholder="Add a comment…"
          className="w-full rounded-lg border bg-background p-2"
          maxLength={2000}
        />
        <button
          type="submit"
          className="mt-2 rounded-md bg-primary px-3 py-2 text-primary-foreground"
        >
          Post comment
        </button>
      </form>
    </section>
  );
}

function focusTitle(el: HTMLHeadingElement | null) {
  el?.focus({ preventScroll: true });
}
export function WorkItemDetail({
  item,
  onClose,
}: {
  item: Pick<Item, "id">;
  onClose: () => void;
}) {
  const { items, epics, tasks, sample } = useWorkroom();
  const [stack, setStack] = useState<string[]>([item.id]);
  const [chat, setChat] = useState(false);
  const sidebar = useViewStore((s) => s.sidebarOpen);
  const key = stack[stack.length - 1];
  const wi = items.find((i) => i.id === key);
  const epic = epics.find((e) => "epic:" + e.id === key);
  const action = tasks.find((t) => "task:" + t.id === key);
  const title = wi?.title ?? epic?.title ?? action?.title ?? "Item unavailable";
  const open = (id: string) => {
    setChat(false);
    setStack((s) => [...s, id]);
  };
  function back() {
    if (chat) setChat(false);
    else if (stack.length > 1) setStack((s) => s.slice(0, -1));
    else onClose();
  }
  return (
    <ObjectFrame>
      <section
        aria-label={title}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.defaultPrevented) {
            e.stopPropagation();
            e.preventDefault();
            back();
          }
        }}
        className={
          "flex h-full min-w-0 " + (sidebar ? "lg:ml-[280px]" : "lg:ml-12")
        }
      >
        <div className="flex min-w-0 flex-1 flex-col">
          <nav className="flex items-center gap-3 border-b px-5 py-4 text-sm">
            <button
              className="flex items-center gap-2 text-primary"
              onClick={back}
            >
              <ArrowLeft size={18} />
              Back
            </button>
            <button
              className="text-muted-foreground hover:underline"
              onClick={onClose}
            >
              Workroom
            </button>
            <span className="truncate">/ {title}</span>
          </nav>
          <article
            key={key}
            className="scrollbar-neon min-h-0 flex-1 overflow-y-auto px-5 pb-24 pt-8 lg:px-8"
          >
            <div className="mx-auto max-w-3xl space-y-6 [overflow-wrap:anywhere]">
              <header>
                <p className="text-xs font-medium uppercase tracking-widest text-primary">
                  {sample ? "Demo · " : ""}
                  {wi
                    ? wi.project && !wi.project.estimated ? "Work item · Not estimated" : "Work item · " + wi.points + " pts"
                    : epic
                      ? "Epic"
                      : action ? "Action" : "Workroom"}
                </p>
                <h1
                  tabIndex={-1}
                  ref={focusTitle}
                  className="mt-2 font-heading text-3xl font-bold outline-none"
                >
                  {title}
                </h1>
              </header>
              {wi && <ItemContent item={wi} open={open} />}
              {epic && <EpicDetail id={epic.id} open={open} />}
              {action && (
                <>
                  <p>{action.phase}</p>
                  <button
                    className="text-primary"
                    onClick={() => open(action.parent)}
                  >
                    Work item ·{" "}
                    {items.find((i) => i.id === action.parent)?.title}
                  </button>
                </>
              )}
            </div>
          </article>
        </div>
        <button
          aria-label="Open chat"
          className="absolute bottom-6 right-6 rounded-full bg-primary p-4 text-primary-foreground lg:hidden"
          onClick={() => setChat(true)}
        >
          <MessageCircle />
        </button>
        <aside
          className={
            (chat ? "absolute inset-0 z-10" : "hidden") +
            " border-l lg:static lg:block lg:w-[32vw] lg:max-w-[416px]"
          }
        >
          <button
            className="absolute right-4 top-4 lg:hidden"
            aria-label="Close chat"
            onClick={() => setChat(false)}
          >
            <X />
          </button>
          <Chatter key={key} objectKey={key} />
        </aside>
      </section>
    </ObjectFrame>
  );
}

export function TaskRows({
  items,
  active,
  open,
}: {
  items: Item[];
  active: boolean;
  open: (id: string) => void;
}) {
  const { tasks } = useWorkroom();
  if (!active) return null;
  return (
    <div
      className="max-h-[70dvh] overflow-auto rounded-xl border"
      role="region"
      aria-label="Task Kanban"
      tabIndex={0}
    >
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr>
            {["Work item", ...phases].map((name, index) => (
              <th
                scope="col"
                key={name}
                className={
                  "sticky top-0 border-b bg-muted p-3 " +
                  (index === 0 ? "left-0 z-30 w-40 sm:w-64" : "z-20 w-44")
                }
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((i) => {
            const children = tasks.filter((t) => t.parent === i.id);
            return (
              <tr key={i.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-r bg-card p-3 font-normal"
                >
                  <button
                    className="block text-left font-semibold hover:underline"
                    onClick={() => open(i.id)}
                  >
                    {i.title}
                  </button>
                  <div className="mb-2 text-xs text-muted-foreground">
                    {i.points} pts ·{" "}
                    {children.length
                      ? children.filter((t) => t.phase === "Done").length +
                        "/" +
                        children.length +
                        " tasks done"
                      : "No tasks"}
                  </div>
                  <Fields item={i} />
                </th>
                {phases.map((p) => (
                  <td
                    key={p}
                    data-phase={p}
                    className="data-[over=true]:bg-primary/20 data-[over=true]:ring-2 data-[over=true]:ring-inset data-[over=true]:ring-primary border-b border-r bg-muted/30 p-2 align-top"
                  >
                    {children
                      .filter((t) => t.phase === p)
                      .map((t) => (
                        <TaskCard
                          key={t.id}
                          task={t}
                          open={() => open("task:" + t.id)}
                        />
                      ))}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && <p className="p-4">No work items match this filter.</p>}
    </div>
  );
}
