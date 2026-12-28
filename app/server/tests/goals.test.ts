import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "./support/helpers";

const post = (body: object) => api().post("/api/goals").set(auth()).send(body);
const put = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const del = (id: string) => api().delete(`/api/goals/${id}`).set(auth());
const list = async () => (await api().get("/api/goals").set(auth())).body.data;

describe("goals API", () => {
  let habitId: string;

  beforeEach(async () => {
    await resetDb();
    habitId = (await createHabit("Run")).id;
  });

  it("creates a goal and lists it", async () => {
    const res = await post({ habitId, period: "WEEKLY", targetCount: 3 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ data: { habitId, period: "WEEKLY", targetCount: 3 }, error: null });
    expect(await list()).toEqual([res.body.data]);
  });

  it.each([
    ["WEEKLY", 0, "Weekly goal must be between 1 and 7"],
    ["WEEKLY", 8, "Weekly goal must be between 1 and 7"],
    ["WEEKLY", 2.5, "Enter a whole number"],
    ["WEEKLY", 8.5, "Enter a whole number"],
    ["WEEKLY", undefined, "Enter a whole number"],
    ["WEEKLY", "3", "Enter a whole number"],
    ["MONTHLY", 0, "Monthly goal must be between 1 and 31"],
    ["MONTHLY", 32, "Monthly goal must be between 1 and 31"],
  ])("rejects %s target %s", async (period, targetCount, message) => {
    const res = await post({ habitId, period, targetCount });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ data: null, error: { code: "VALIDATION_ERROR", message } });
    expect(await list()).toEqual([]);
  });

  it.each([
    ["WEEKLY", 1],
    ["WEEKLY", 7],
    ["MONTHLY", 1],
    ["MONTHLY", 31],
  ])("accepts boundary %s target %s", async (period, targetCount) => {
    expect((await post({ habitId, period, targetCount })).status).toBe(201);
  });

  it.each(["DAILY", "weekly", null, undefined])("rejects period %s", async (period) => {
    const res = await post({ habitId, period, targetCount: 3 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 404 for an unknown habit and 409 for a second goal", async () => {
    const missing = await post({ habitId: "nope", period: "WEEKLY", targetCount: 3 });
    expect([missing.status, missing.body.error.code]).toEqual([404, "HABIT_NOT_FOUND"]);

    await post({ habitId, period: "WEEKLY", targetCount: 3 });
    const second = await post({ habitId, period: "MONTHLY", targetCount: 3 });
    expect([second.status, second.body.error.code]).toEqual([409, "GOAL_EXISTS"]);
  });

  it("updates period and/or target and validates the resulting goal", async () => {
    const { id } = (await post({ habitId, period: "WEEKLY", targetCount: 3 })).body.data;

    const both = await put(id, { period: "MONTHLY", targetCount: 20 });
    expect(both.status).toBe(200);
    expect(both.body.data).toMatchObject({ id, period: "MONTHLY", targetCount: 20 });

    const invalid = await put(id, { period: "WEEKLY" });
    expect([invalid.status, invalid.body.error.code]).toEqual([400, "VALIDATION_ERROR"]);
    expect((await list())[0]).toMatchObject({ period: "MONTHLY", targetCount: 20 });

    expect((await put(id, { targetCount: 5 })).body.data).toMatchObject({ period: "MONTHLY", targetCount: 5 });
    expect((await put(id, { period: "WEEKLY" })).body.data).toMatchObject({ period: "WEEKLY", targetCount: 5 });
  });

  it("deletes a goal; unknown ids return 404", async () => {
    const { id } = (await post({ habitId, period: "WEEKLY", targetCount: 3 })).body.data;
    const res = await del(id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { success: true }, error: null });
    expect(await list()).toEqual([]);

    for (const r of [await del(id), await put(id, { targetCount: 2 })]) {
      expect([r.status, r.body.error.code]).toEqual([404, "GOAL_NOT_FOUND"]);
    }
  });

  it("keeps the goal when the habit is archived and removes it when the habit is deleted", async () => {
    await post({ habitId, period: "WEEKLY", targetCount: 3 });
    await api().put(`/api/habits/${habitId}`).set(auth()).send({ archived: true });
    expect(await list()).toHaveLength(1);
    await api().delete(`/api/habits/${habitId}`).set(auth());
    expect(await list()).toEqual([]);
  });

  it("requires a token", async () => {
    const responses = [
      await api().get("/api/goals"),
      await api().post("/api/goals").send({}),
      await api().put("/api/goals/x").send({}),
      await api().delete("/api/goals/x"),
    ];
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401]);
  });
});
