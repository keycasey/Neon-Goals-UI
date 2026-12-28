import { test, expect } from "@playwright/test";
import { loginDemo } from "./helpers";

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
]) {
  const form = viewport.width > 800 ? "desktop" : "mobile";
  test(`Workroom WI detail and task rows on ${form}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    page.on("dialog", (dialog) => dialog.dismiss());
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      const user = {
        id: "fixture-owner",
        email: "fixture@example.invalid",
        name: "Fixture owner",
      };
      if (url.pathname.endsWith("/api/auth/demo"))
        return route.fulfill({ json: { access_token: "fixture-only", user } });
      if (url.pathname.endsWith("/api/auth/me"))
        return route.fulfill({ json: user });
      if (url.pathname.startsWith("/api/")) return route.fulfill({ json: [] });
      return url.origin ===
        new URL(info.project.use.baseURL ?? "http://localhost:8080").origin
        ? route.continue()
        : route.abort();
    });
    await loginDemo(page);
    const switchTo = async (destination: string) => {
      await page.getByRole("button", { name: "Account menu" }).click();
      await page
        .getByRole("link", { name: "Switch to " + destination })
        .click();
    };
    await switchTo("Workroom");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const capture = async (name: string) => {
      await page.waitForTimeout(350);
      await page.screenshot({ path: info.outputPath(name + ".png") });
    };
    await button("Tasks").click();
    await expect(page.getByRole("row")).toHaveCount(7);
    await expect(
      page.getByLabel("Status: Build the landing page"),
    ).toBeDisabled();
    await page
      .getByLabel("Status: Draft homepage copy")
      .selectOption("In progress");
    await page.getByLabel("Assignee: Draft homepage copy").selectOption("chad");
    const row = page
      .getByRole("row")
      .filter({ has: button("Draft homepage copy") });
    const card = row.locator('[data-task="headline"]');
    const phase = () => card.evaluate((el) => el.closest("td")?.dataset.phase);
    await expect(row.locator("td select")).toHaveCount(0);
    await card.scrollIntoViewIfNeeded();
    if (form === "desktop") {
      await card.dragTo(
        page
          .locator("tr")
          .filter({ has: button("Build the landing page") })
          .locator('td[data-phase="Review"]'),
      );
      expect(await phase()).toBe("To do");
      await card.dragTo(row.locator('td[data-phase="In progress"]'));
    } else {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      const box = (await card.boundingBox())!;
      const y = box.y + 12;
      const touch = (
        type: "touchStart" | "touchMove" | "touchEnd",
        x: number,
      ) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
      await touch("touchStart", box.x + 22);
      await touch("touchMove", viewport.width - 31);
      await expect(row.locator('td[data-phase="In progress"]')).toHaveAttribute(
        "data-over",
        "true",
        { timeout: 2500 },
      );
      await touch("touchEnd", 0);
    }
    await expect.poll(phase).toBe("In progress");
    await card.press("ArrowRight");
    await expect.poll(phase).toBe("Review");
    await expect(card).toBeFocused();
    await card.press("ArrowLeft");
    await expect.poll(phase).toBe("In progress");
    await page
      .getByRole("region", { name: "Task Kanban" })
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await capture("rows");
    if (form === "mobile") {
      const grid = page.getByRole("region", { name: "Task Kanban" });
      const pinned = button("Draft homepage copy");
      const left = (await pinned.boundingBox())!.x;
      await grid.evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      await expect
        .poll(() => grid.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(200);
      expect((await pinned.boundingBox())!.x).toBeCloseTo(left, 0);
    }
    await button("Draft homepage copy").click();
    const dialog = page.getByRole("region", { name: "Draft homepage copy" });
    await expect(
      dialog.getByLabel("Assignee: Draft homepage copy"),
    ).toHaveValue("chad");
    if (form === "mobile")
      await dialog.getByRole("button", { name: "Open chat" }).click();
    await dialog
      .getByLabel("Comment")
      .fill("Can we lead with the benefit instead of the feature list?");
    await dialog.getByText("Post comment").click();
    await capture("detail");
    if (form === "mobile")
      await dialog.getByRole("button", { name: "Close chat" }).click();
    await dialog.getByText("Epic · Site launch").click();
    await expect(page.getByText(/2 \/ 17 points complete/)).toBeVisible();
    await capture("epic");
    const epic = page.getByRole("region", { name: "Site launch" });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    if (form === "mobile") await epic.getByLabel("Open chat").click();
    await expect(epic.getByText(/Can we lead/)).toHaveCount(0);
    await epic
      .getByLabel("Comment", { exact: true })
      .fill("Launch notes belong to this Epic.");
    await epic.getByText("Post comment").click();
    await expect(epic.getByText(/Launch notes/)).toBeVisible();
    if (form === "mobile") await epic.getByLabel("Close chat").click();
    await page.getByRole("tab", { name: "Work items (6)" }).click();
    await expect(
      page.getByRole("region", { name: "Site launch" }).getByRole("listitem"),
    ).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await dialog.getByText("Draft the headline").click();
    await expect(
      page.getByRole("heading", { name: "Draft the headline" }),
    ).toBeVisible();
    await button("Back").click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await card.click();
    await expect(page.getByRole("heading", { name: "Draft the headline" })).toBeVisible();
    await button("Back").click();
    await expect.poll(phase).toBe("In progress");
    await button("Work items").click();
    await button("Chad").click();
    await expect(page.getByText(/8 \/ 20 pts/)).toBeVisible();
    await button("Draft homepage copy").click();
    if (form === "mobile")
      await dialog.getByRole("button", { name: "Open chat" }).click();
    await expect(dialog.getByText(/Can we lead/)).toBeVisible();
    await page.keyboard.press("Escape");
    await switchTo("Goals");
    await expect(page).toHaveURL("/");
    await switchTo("Workroom");
    await button("Tasks").click();
    await expect(page.getByLabel("Status: Draft homepage copy")).toHaveValue(
      "In progress",
    );
    await expect.poll(phase).toBe("In progress");
    await expect(page.getByLabel("Assignee: Draft homepage copy")).toHaveValue(
      "chad",
    );
    await button("Account menu").click();
    await page.getByRole("button", { name: /^Sign Out/i }).click();
    await page.getByRole("button", { name: "Start with Demo Mode" }).click();
    await page.waitForURL("/");
    await switchTo("Workroom");
    await button("Tasks").click();
    await expect
      .soft(page.getByLabel("Status: Draft homepage copy"))
      .toHaveValue("Ready", { timeout: 1000 });
    await expect.poll(phase).toBe("To do");
    await expect
      .soft(page.getByLabel("Assignee: Draft homepage copy"))
      .toHaveValue("neon", { timeout: 1000 });
    await button("Draft homepage copy").click();
    if (form === "mobile")
      await dialog.getByRole("button", { name: "Open chat" }).click();
    await expect(dialog.getByLabel("Comment")).toBeVisible();
    await expect(dialog.getByText(/Can we lead/)).toHaveCount(0, {
      timeout: 1000,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
