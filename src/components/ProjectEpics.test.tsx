import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/services/apiClient";
import { ProjectEpics } from "./ProjectEpics";

const epic = { id: "a", projectId: "one", key: "TRUST", title: "Trust", summary: "Safety", criteria: ["Verify"] };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("lists only this project's Epics and hides writes without permission", () => {
  render(<ProjectEpics projectId="one" initial={[epic, {...epic, id: "b", projectId: "two", title: "Foreign"}]} canCreate={false}/>);
  expect(screen.getByText("TRUST · Trust")).toBeTruthy();
  expect(screen.queryByText(/Foreign/)).toBeNull();
  expect(screen.queryByText("New Epic")).toBeNull();
});

it("keeps the draft on a mismatched response and confirms only the selected project", async () => {
  const post = vi.spyOn(apiClient, "post").mockResolvedValueOnce({...epic, projectId: "two"}).mockResolvedValueOnce(epic);
  render(<ProjectEpics projectId="one" initial={[]} canCreate/>);
  fireEvent.click(screen.getByText("Epics (0)"));
  fireEvent.click(screen.getByText("Set up Trust"));
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Save Epic"));
  await screen.findByText(/Save not confirmed/);
  expect(screen.queryByText("TRUST · Trust")).toBeNull();
  expect(post).toHaveBeenCalledWith("/workroom/projects/one/epics", expect.objectContaining({key:"TRUST"}));
  fireEvent.click(screen.getByText("Save Epic"));
  await screen.findByText(/TRUST saved/);
  expect(screen.queryByText("Set up Trust")).toBeNull();
});
