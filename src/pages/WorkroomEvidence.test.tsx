import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import Workroom from "./WorkroomEvidence";

it("separates simulated evidence from receipts, wakes, unknowns and hardware gates", () => {
  render(<MemoryRouter><Workroom /></MemoryRouter>);
  for (const text of ["Verified in simulation", "Receipt only", "Wake confirmed", "Unknown", "Needs a device"]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getByText(/Sample data/)).toBeTruthy();
  expect(screen.getByText(/not active work/)).toBeTruthy();
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link").getAttribute("href")).toBe("/");
  expect(screen.queryByRole("button")).toBeNull();
  const filter = screen.getByRole("checkbox");
  fireEvent.click(filter);
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  expect(screen.queryByText("Screen layout")).toBeNull();
  expect(screen.getByText("Relay test")).toBeTruthy();
  fireEvent.click(filter);
  expect(screen.getAllByRole("listitem")).toHaveLength(5);
});
