import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { GripVertical } from "lucide-react";
import { phases, type Task, useWorkroom } from "./workroom-data";

export function TaskCard({ task, open }: { task: Task; open: () => void }) {
  const moved = useRef(false);
  const { move } = useWorkroom();
  const [preview, setPreview] = useState<{ x: number; y: number }>();
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    frame: number;
    target?: HTMLTableCellElement;
  }>();
  function cancel() {
    const current = drag.current;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    current.target?.removeAttribute("data-over");
    drag.current = undefined;
    setPreview(undefined);
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
      cancel();
    };
  }, []);
  function destination(button: HTMLButtonElement, x: number, y: number) {
    const cell = document.elementFromPoint(x, y)?.closest("td");
    return cell && cell.parentElement === button.closest("tr")
      ? cell
      : undefined;
  }
  function track(e: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== e.pointerId) return;
    const button = e.currentTarget;
    if (
      !current.frame &&
      Math.hypot(e.clientX - current.x, e.clientY - current.y) < 5
    )
      return;
    moved.current = true;
    current.x = e.clientX;
    current.y = e.clientY;
    setPreview({ x: current.x, y: current.y });
    if (current.frame) return;
    const grid = button.closest<HTMLElement>('[role="region"]')!;
    const pinned = button.closest("tr")!.querySelector("th")!;
    function tick() {
      const d = drag.current;
      if (!d) return;
      const rect = grid.getBoundingClientRect();
      const left = pinned.getBoundingClientRect().right;
      if (
        d.y >= rect.top &&
        d.y <= rect.bottom &&
        d.x >= left &&
        d.x <= rect.right
      ) {
        if (d.x > rect.right - 34) grid.scrollLeft += 8;
        else if (d.x < left + 34) grid.scrollLeft -= 8;
      }
      const cell = destination(button, d.x, d.y);
      if (cell !== d.target) {
        d.target?.removeAttribute("data-over");
        cell?.setAttribute("data-over", "true");
        d.target = cell;
      }
      d.frame = requestAnimationFrame(tick);
    }
    tick();
  }
  return (
    <>
      <button
        type="button"
        data-task={task.id}
        title="Drag to another status or use left and right arrow keys"
        className={
          "mb-2 flex w-full touch-none select-none items-start gap-1 rounded-lg border bg-card p-2 text-left shadow-sm hover:border-primary focus-visible:ring-2 focus-visible:ring-primary " +
          (preview ? "opacity-40" : "cursor-grab")
        }
        onClick={(e) => {
          if (!moved.current || e.detail === 0) open();
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || drag.current) return;
          moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            frame: 0,
          };
        }}
        onPointerMove={track}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onPointerUp={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          const cell = drag.current.frame
            ? destination(e.currentTarget, e.clientX, e.clientY)
            : undefined;
          cancel();
          const phase = phases.find((p) => p === cell?.dataset.phase);
          if (phase && phase !== task.phase) move?.(task.id, phase);
        }}
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight"].includes(e.key) || drag.current)
            return;
          e.preventDefault();
          const phase =
            phases[
              phases.indexOf(task.phase) + (e.key === "ArrowRight" ? 1 : -1)
            ];
          if (!phase) return;
          const row = e.currentTarget.closest("tr");
          move?.(task.id, phase);
          requestAnimationFrame(() =>
            row
              ?.querySelector<HTMLButtonElement>(
                '[data-task="' + CSS.escape(task.id) + '"]',
              )
              ?.focus(),
          );
        }}
      >
        <GripVertical
          aria-hidden
          className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
        />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {task.title}
          <span className="sr-only">
            , {task.phase}. Use left or right arrow to change status.
          </span>
        </span>
      </button>
      {preview &&
        createPortal(
          <div
            aria-hidden
            className="pointer-events-none fixed z-50 w-36 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-primary bg-card p-2 text-sm shadow-xl"
            style={{ left: preview.x, top: preview.y }}
          >
            {task.title}
          </div>,
          document.body,
        )}
    </>
  );
}
