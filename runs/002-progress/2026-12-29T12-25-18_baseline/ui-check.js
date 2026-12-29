async (page) => {
  // Runs UI1-UI10 plus extra checks. Observations are kept on `page.__out`, because Playwright MCP
  // stops waiting for the script as soon as a confirm dialog opens (the script itself continues).
  const dir = "runs/002-progress/2026-12-29T12-25-18_baseline/screenshots/";
  const out = (page.__out = {});
  const errors = (out.errors = []);
  const step = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await page.request.get("http://localhost:3000/api/health")).ok()) {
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
    const settle = async () => {
      await page.waitForTimeout(400);
      await tid("goal-progress-loading").waitFor({ state: "detached" });
    };
    const state = () =>
      page.evaluate(() => ({
        samePage: window.__m === 1,
        date: document.querySelector("[data-testid=goal-progress-date]")?.value,
        rows: [...document.querySelectorAll("[data-testid^=goal-row-]")].map((r) => r.innerText.replace(/\n+/g, " | ")),
        bars: [...document.querySelectorAll("[role=progressbar]")].map((b) =>
          [b.ariaLabel, b.ariaValueMin, b.ariaValueNow, b.ariaValueMax, b.firstElementChild.style.width].join()
        ),
      }));
    const shot = (n) => page.screenshot({ path: `${dir}${n}.png` });
    const row = (n) => page.locator("[data-testid^=goal-row-]").filter({ hasText: n });
    const logButton = page.getByRole("button", { name: /^(Log|\+ Log Again)$/ });
    const card = page.locator("div.overflow-hidden").filter({ hasText: "Run" }).filter({ has: logButton }).last();
    const submitModal = async (name) => {
      const b = page.getByRole("button", { name, exact: true });
      await b.click();
      await b.waitFor({ state: "detached" });
    };
    const logRun = async () => {
      await card.getByRole("button", { name: /^(Log|\+ Log Again)$/ }).click();
      await submitModal("Log Habit");
      await page.waitForTimeout(200);
    };
    const delRun = async () => {
      await card.getByRole("button", { name: "Del" }).first().click();
      await page.waitForTimeout(500);
    };
    const goals = async () => {
      await nav("Goals");
      await settle();
      return state();
    };
    const setGoal = async (habit, button, period, target) => {
      await row(habit).getByRole("button", { name: button }).click();
      await tid("goal-period").selectOption(period);
      await tid("goal-target").fill(String(target));
      await submitModal("Save");
      await settle();
    };

    await page.getByLabel("Username").fill("test");
    await page.getByLabel("Password").fill("test1234");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    const today = () =>
      page.evaluate(() => {
        const d = new Date();
        return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-");
      });
    out.D = await today();
    await page.evaluate(() => (window.__m = 1));

    out.UI1 = await goals();
    await shot("UI1");
    await setGoal("Run", "Set goal", "WEEKLY", 3);
    out.UI2 = await state();
    await shot("UI2");
    await nav("Today");
    await logRun();
    await logRun();
    out.UI3 = await goals();
    await shot("UI3");
    await nav("Today");
    await logRun();
    out.UI4 = await goals();
    await shot("UI4");
    await nav("Today");
    await logRun();
    out.UI5 = await goals();
    await shot("UI5");
    await nav("Today");
    await delRun();
    out.UI6a = await goals();
    await nav("Today");
    await delRun();
    out.UI6b = await goals();
    await shot("UI6");

    await setGoal("Run", "Edit", "MONTHLY", 4);
    out.UI7a = await state();
    await page.reload();
    await row("Run").waitFor();
    await settle();
    out.UI7b = await state();
    await shot("UI7");

    const [y, m] = out.D.split("-").map(Number);
    const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const date = page.getByLabel("Progress date");
    await date.fill(next);
    await settle();
    out.UI8a = await state();
    await date.fill(out.D);
    await settle();
    out.UI8b = await state();
    await shot("UI8");

    // --- extra checks, while Run still has a goal ---
    const requests = [];
    page.on("request", (r) => r.url().includes("/goals/progress") && requests.push(r.url().split("?")[1]));
    await date.fill("");
    await page.waitForTimeout(500);
    out.xEmptyDate = {
      error: await tid("goal-progress-date-error").innerText(),
      requests: [...requests],
      ...(await state()),
    };
    await shot("extra-invalid-date");
    await date.fill(out.D);
    await settle();

    await nav("Today");
    await card.getByRole("button", { name: "Edit" }).first().click();
    await page.getByLabel("Notes").fill("note");
    await submitModal("Save Changes");
    out.xEditNotes = await goals();

    // Failing progress request: slow 500 responses, then recovery through Retry
    const before = errors.length;
    await page.route("**/api/goals/progress*", async (r) => {
      await new Promise((f) => setTimeout(f, 300));
      await r.fulfill({ status: 500, json: { data: null, error: { code: "X", message: "x" } } });
    });
    await date.fill(next);
    await tid("goal-progress-loading").waitFor();
    out.xLoading = await state();
    await tid("goal-progress-error").waitFor();
    out.xError = { text: await tid("goal-progress-error").innerText(), ...(await state()) };
    await shot("extra-error");
    await setGoal("Read", "Set goal", "WEEKLY", 2);
    out.xGoalSetDuringFailure = await state();
    await page.unroute("**/api/goals/progress*");
    requests.length = 0;
    await tid("goal-progress-error").waitFor();
    await tid("goal-progress-retry").click();
    await settle();
    out.xRetry = { requests: [...requests], ...(await state()) };
    out.expectedErrors = errors.splice(before);
    await row("Read").getByRole("button", { name: "Remove" }).click();
    await settle();
    await date.fill(out.D);
    await settle();

    await row("Run").getByRole("button", { name: "Remove" }).click();
    await settle();
    out.UI9 = await state();
    await shot("UI9");

    await setGoal("Run", "Set goal", "WEEKLY", 2); // so that UI10 also covers the progress layout
    await nav("Today");
    await page.setViewportSize({ width: 390, height: 844 });
    out.UI10 = { goals: await goals() };
    await shot("UI10");
    const overflow = () => page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    out.UI10.overflow = { Goals: await overflow() };
    for (const name of ["Today", "Week", "Month", "Habits"]) {
      await nav(name);
      await page.waitForTimeout(500);
      out.UI10.overflow[name] = await overflow();
      (out.UI10.text ??= {})[name] = (await page.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 120);
      await shot(`UI10-${name.toLowerCase()}`);
    }
    out.dateAtEnd = await today();
  };
  try {
    await step();
  } catch (e) {
    out.failure = e.message;
  }
  out.done = true;
  return out;
}
