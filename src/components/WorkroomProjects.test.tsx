import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiClient } from "@/services/apiClient";
import { useAuthStore } from "@/store/useAuthStore";
import { WorkroomProjects } from "./WorkroomProjects";

const user = (id: string) => ({ id, name: id, email: id + "@example.invalid" });
const project = (title: string) => [{ id: title, title, outcome: "Check behavior", tasks: [] }];
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null, isDemoMode: false });
  vi.restoreAllMocks();
});

it("does not request project data in demo mode", () => {
  const get = vi.spyOn(apiClient, "get");
  useAuthStore.setState({ user: user("demo"), isDemoMode: true });
  render(<WorkroomProjects />);
  expect(get).not.toHaveBeenCalled();
});

it("does not display a late response after switching accounts", async () => {
  let reply!: (value: unknown) => void;
  const first = new Promise(resolve => { reply = resolve; });
  const get = vi.spyOn(apiClient, "get").mockReturnValueOnce(first)
    .mockResolvedValueOnce(project("Second project"));
  useAuthStore.setState({ user: user("first"), isDemoMode: false });
  render(<WorkroomProjects />);
  act(() => useAuthStore.setState({ user: user("second") }));
  await screen.findByText("Second project");
  await act(async () => { reply(project("First private project")); });
  expect(screen.queryByText("First private project")).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

it("does not present malformed data as live status", async () => {
  vi.spyOn(apiClient, "get").mockResolvedValueOnce([{ title: "Malformed" }]);
  useAuthStore.setState({ user: user("owner"), isDemoMode: false });
  render(<WorkroomProjects />);
  await screen.findByText(/Project data is unavailable/);
  expect(screen.queryByText("Malformed")).toBeNull();
});

it("links only canonical Discord source messages without sending a referrer", async () => {
  const sourceUrl = "https://discord.com/channels/123456789012345678/123456789012345679/123456789012345680";
  vi.spyOn(apiClient, "get").mockResolvedValueOnce([
    { ...project("Valid")[0], sourceUrl },
    { ...project("Untrusted host")[0], sourceUrl: sourceUrl.replace("discord.com", "discord.com.example.invalid") },
    { ...project("Query string")[0], sourceUrl: sourceUrl + "?token=bad" },
    { ...project("Newline")[0], sourceUrl: sourceUrl + "\n" },
    { ...project("Legacy")[0] },
  ]);
  useAuthStore.setState({ user: user("owner"), isDemoMode: false });
  render(<WorkroomProjects />);
  const source = await screen.findByRole("link", { name: "Open Discord source for Valid" });
  expect(source.getAttribute("href")).toBe(sourceUrl);
  expect(source.getAttribute("target")).toBe("_blank");
  expect(source.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByText("Legacy")).not.toBeNull();
});

it("keeps project context but renders projected tasks only on the board", async () => {
  const task = { id: "task", title: "Publish", acceptance: "Check", state: "pending", issueNumber: 7 };
  vi.spyOn(apiClient, "get").mockResolvedValueOnce([{
    ...project("Launch")[0], tasks: [task, { ...task, id: "other", title: "Review" }],
  }]);
  useAuthStore.setState({ user: user("owner"), isDemoMode: false });
  const view = render(<WorkroomProjects boardItems={[{ id: "task", project: { id: "Launch" } }]} />);
  await screen.findByText("Launch");
  expect(screen.queryByText("Publish")).toBeNull();
  expect(screen.getByText("Review")).not.toBeNull();
  view.rerender(<WorkroomProjects boardItems={[{ id: "task", project: { id: "Different" } }]} />);
  expect(screen.getByText("Publish")).not.toBeNull();
  view.rerender(<WorkroomProjects />);
  expect(screen.getByText("Publish")).not.toBeNull();
});
