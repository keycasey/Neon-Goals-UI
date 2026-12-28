import { createContext, useContext } from "react";
import type { Item } from "./fixture";
import type { DecisionRequest } from "./contract";
export const phases = ["To do", "In progress", "Review", "Done"] as const;
type Phase = (typeof phases)[number];
export type Task = { id: string; parent: string; title: string; phase: Phase };
export type WorkroomData = {
  sample: boolean;
  workers: { id: string; name: string; capacity: number; portrait?: string }[];
  items: Item[];
  requests: DecisionRequest[];
  acceptance: Record<string, string>;
  edit: (id: string, patch: Partial<Pick<Item, "workerId" | "lane">>) => void;
  epics: { id: string; title: string; summary: string; criteria: string[]; itemIds: Set<string> }[];

  tasks: Task[];
  messages: Record<string, string[]>;
  move: (id: string, phase: Phase) => void;
  comment: (id: string, text: string) => void;
};

type OwnerProjection = Omit<WorkroomData, "move" | "edit" | "comment"> & {
  sample: false; move?: never; edit?: never; comment?: never;
};
export const WorkroomContext = createContext<WorkroomData | OwnerProjection | null>(null);
export function useWorkroom() {
  const value = useContext(WorkroomContext);
  if (!value) throw Error("Missing Workroom data");
  return value;
}
