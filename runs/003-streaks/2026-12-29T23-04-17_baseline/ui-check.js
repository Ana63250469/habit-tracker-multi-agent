async (page) => {
  // Runs UI1-UI8 plus extra checks. Observations are kept on `page.__out`, because Playwright MCP
  // stops waiting for the script as soon as a confirm dialog opens (the script itself continues).
  const dir = "runs/003-streaks/2026-12-29T23-04-17_baseline/screenshots/";
  const out = (page.__out = {});
  const errors = (out.errors = []);
  const run = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await page.request.get("http://localhost:3000/api/health")).ok()) {
          await page.goto("http://localhost:5173/login");
          await page.evaluate(() => localStorage.clear());
          await page.goto("http://localhost:5173/login");
          break;
        }
      } catch {}
      await page.waitForTimeout(1000);
    }
    page.on("pageerror", (e) => errors.push("pageerror " + e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("dialog", (d) => {
      (out.dialogs ??= []).push(d.message());
      d.accept();
    });

    const tid = (id) => page.getByTestId(id);
    const nav = (name) => page.getByRole("link", { name }).filter({ visible: true }).first().click();
    const row = (n) => page.locator("[data-testid^=goal-row-]").filter({ hasText: n });
    const date = page.getByLabel("Progress date");
    const settle = async () => {
      await page.waitForTimeout(400);
      await tid("goal-progress-loading").waitFor({ state: "detached" });
    };
    const state = () =>
      page.evaluate(() => ({
        noReload: window.__m === 1,
        date: document.querySelector("[data-testid=goal-progress-date]")?.value,
        rows: [...document.querySelectorAll("[data-testid^=goal-row-]")].map((r) => r.innerText.replace(/\n+/g, " | ")),
        streaks: [...document.querySelectorAll("[data-testid^=goal-streak-]")].map((s) => s.innerText),
      }));
    const shot = (n) => page.screenshot({ path: `${dir}${n}.png` });
    const submitModal = async (name) => {
      const b = page.getByRole("button", { name, exact: true });
      await b.click();
      await b.waitFor({ state: "detached" });
    };
    const setGoal = async (habit, button, period, target) => {
      await row(habit).getByRole("button", { name: button }).click();
      await tid("goal-period").selectOption(period);
      await tid("goal-target").fill(String(target));
      await submitModal("Save");
      await settle();
    };
    const goals = async () => {
      await nav("Goals");
      await settle();
      if ((await date.inputValue()) !== out.D) await date.fill(out.D);
      await settle();
      return state();
    };
    const today = () =>
      page.evaluate(() => {
        const d = new Date();
        return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-");
      });
    // The Week page shows Sunday-Saturday, so going back n pages keeps D's weekday in the same column
    const weekCell = async (habit, weeksBack) => {
      await nav("Goals"); // leaving Week first resets it to the current week
      await nav("Week");
      for (let i = 0; i < weeksBack; i++) await page.getByRole("button", { name: "←" }).click();
      await page.waitForTimeout(500);
      const weekday = new Date(`${out.D}T00:00:00Z`).getUTCDay();
      return page.locator("div.grid.border-b").filter({ hasText: habit }).getByRole("button").nth(weekday);
    };
    const addEntry = async (habit, weeksBack) => {
      const response = page.waitForResponse((r) => r.url().endsWith("/api/entries") && r.request().method() === "POST");
      await (await weekCell(habit, weeksBack)).click();
      await submitModal("Log Habit");
      (out.logged ??= []).push(`${habit} ${(await (await response).json()).data.date}`);
    };

    await page.getByLabel("Username").fill("test");
    await page.getByLabel("Password").fill("test1234");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    out.D = await today();
    await page.evaluate(() => (window.__m = 1));

    await goals();
    await setGoal("Run", "Set goal", "WEEKLY", 1);
    out.UI1 = await state();
    await shot("UI1");

    await addEntry("Run", 1);
    await addEntry("Run", 2);
    out.UI2 = await goals();
    await shot("UI2");

    await addEntry("Run", 0);
    out.UI3 = await goals();
    await shot("UI3");

    const weekBefore = new Date(`${out.D}T00:00:00Z`);
    weekBefore.setUTCDate(weekBefore.getUTCDate() - 7);
    await date.fill(weekBefore.toISOString().slice(0, 10));
    await settle();
    out.UI4 = await state();
    await shot("UI4");

    await (await weekCell("Run", 1)).click();
    const deleted = page.waitForResponse((r) => r.request().method() === "DELETE");
    await page.getByRole("button", { name: "Del" }).click();
    out.UI5delete = (await deleted).status();
    await page.locator("div.fixed.inset-0").click({ position: { x: 5, y: 5 } });
    out.UI5 = await goals();
    await shot("UI5");

    await setGoal("Run", "Edit", "WEEKLY", 2);
    out.UI6 = await state();
    await shot("UI6");

    await setGoal("Read", "Set goal", "MONTHLY", 1);
    out.UI7before = await state();
    await addEntry("Read", 0);
    out.UI7 = await goals();
    await shot("UI7");

    // --- extra checks, while both habits have goals ---
    await date.fill("");
    await page.waitForTimeout(300);
    out.xInvalidDate = await state();
    await date.fill(out.D);
    await settle();
    const before = errors.length;
    await page.route("**/api/goals/progress*", async (r) => {
      await new Promise((f) => setTimeout(f, 300));
      await r.fulfill({ status: 500, json: { data: null, error: { code: "X", message: "x" } } });
    });
    await date.fill("2026-10-10");
    await tid("goal-progress-loading").waitFor();
    out.xLoading = await state();
    await tid("goal-progress-error").waitFor();
    out.xError = await state();
    await page.unroute("**/api/goals/progress*");
    await tid("goal-progress-retry").click();
    await settle();
    out.xRetry = await state();
    out.expectedErrors = errors.splice(before);
    await date.fill(out.D);
    await settle();
    await page.setViewportSize({ width: 390, height: 844 });
    out.xMobileWidth = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    await shot("extra-mobile");
    await page.setViewportSize({ width: 1280, height: 720 });

    await row("Run").getByRole("button", { name: "Remove" }).click();
    await settle();
    out.UI8 = await state();
    await shot("UI8");
    out.dateAtEnd = await today();
  };
  try {
    await run();
  } catch (e) {
    out.failure = e.message;
  }
  out.done = true;
  return out;
}
