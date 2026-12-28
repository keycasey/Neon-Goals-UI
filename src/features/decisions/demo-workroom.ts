import { create } from "zustand";
import { useDecisionFixture, workers } from "./fixture";
import type { Task, WorkroomData } from "./workroom-data";
const initial: Task[] = [
  { id: "headline", parent: "copy", title: "Draft the headline", phase: "To do" },
  { id: "cta", parent: "copy", title: "Write the signup prompt", phase: "To do" },
  { id: "layout", parent: "landing", title: "Check the mobile layout", phase: "Review" },
  { id: "hero", parent: "landing", title: "Build the hero section", phase: "Done" },
  { id: "signup", parent: "landing", title: "Wire up the launch CTA", phase: "To do" },
  { id: "checks", parent: "checklist", title: "List smoke tests", phase: "In progress" },
  { id: "deploy", parent: "checklist", title: "Confirm rollback steps", phase: "Review" },
  { id: "url", parent: "preview", title: "Test the preview link", phase: "To do" },
  { id: "audience", parent: "brief", title: "Define the audience", phase: "Done" },
  { id: "scope", parent: "brief", title: "Document launch constraints", phase: "Done" },
];

const launchIds = new Set(["copy", "landing", "checklist", "preview", "analytics", "brief"]);
const useDemo = create<Pick<WorkroomData, "tasks" | "messages" | "move" | "comment">>((set) => ({
  tasks: initial,
  messages: {},
  move: (id, phase) =>
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, phase } : t)) })),
  comment: (id, text) =>
    set((s) => ({ messages: { ...s.messages, [id]: [...(s.messages[id] ?? []), text] } })),
}));

const acceptance: Record<string, string> = {
  copy: "The headline names the audience and the primary button explains the next step.",
  landing: "The approved layout works at phone and desktop widths with no broken links.",
  checklist: "Each launch check has an owner, a pass condition and a rollback step.",
  preview: "The preview loads over HTTPS and the main call to action works on both screen sizes.",
  analytics: "Each metric has a source, a target and a reporting cadence.",
  brief: "The brief identifies the target audience and what is outside the first release.",
};

const epic = {
  id: "site-launch",
  title: "Site launch",
  itemIds: launchIds,
  summary: "Publish a mobile-friendly landing page and verify the release.",
  criteria: [
    "The page reflects the approved launch scope.",
    "The preview works on phone and desktop.",
    "The release checklist and success metrics are documented.",
  ],
};
export function useDemoWorkroom(): WorkroomData {
  const { items, requests, edit } = useDecisionFixture();
  return { ...useDemo(), workers, items, requests, edit, acceptance, epics: [epic], sample: true };
}

export function resetDemoWorkroom() {
  useDecisionFixture.getState().reset();
  useDemo.setState(useDemo.getInitialState());
}
