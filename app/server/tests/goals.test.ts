import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "./support/helpers";

const post = (body: object) => api().post("/api/goals").set(auth()).send(body);
const put = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const list = async () => (await api().get("/api/goals").set(auth())).body.data;

describe("goals API", () => {
  let habitId: string;

  beforeEach(async () => {
    await resetDb();
    habitId = (await createHabit("Run")).id;
  });

  it("creates and lists a goal", async () => {
    const res = await post({ habitId, period: "WEEKLY", targetCount: 3 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ data: { habitId, period: "WEEKLY", targetCount: 3 }, error: null });
    expect(await list()).toEqual([res.body.data]);
  });

  it.each([
    ["WEEKLY", 0],
    ["WEEKLY", 8],
    ["WEEKLY", 2.5],
    ["WEEKLY", "3"],
    ["WEEKLY", undefined],
    ["MONTHLY", 0],
    ["MONTHLY", 32],
    ["DAILY", 1],
    [undefined, 1],
  ])("rejects period %s with target %s", async (period, targetCount) => {
    const res = await post({ habitId, period, targetCount });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ data: null, error: { code: "VALIDATION_ERROR" } });
    expect(await list()).toEqual([]);
  });

  it.each([
    ["WEEKLY", 1],
    ["WEEKLY", 7],
    ["MONTHLY", 1],
    ["MONTHLY", 31],
  ])("accepts boundary %s %s", async (period, targetCount) => {
    expect((await post({ habitId, period, targetCount })).status).toBe(201);
  });

  it("returns 404 for an unknown habit and 409 for a second goal", async () => {
    const missing = await post({ habitId: "nope", period: "WEEKLY", targetCount: 1 });
    expect([missing.status, missing.body.error.code]).toEqual([404, "HABIT_NOT_FOUND"]);

    await post({ habitId, period: "WEEKLY", targetCount: 1 });
    const second = await post({ habitId, period: "MONTHLY", targetCount: 1 });
    expect([second.status, second.body.error.code]).toEqual([409, "GOAL_EXISTS"]);
  });

  it("updates a goal and validates the result", async () => {
    const { id } = (await post({ habitId, period: "WEEKLY", targetCount: 3 })).body.data;
    const res = await put(id, { period: "MONTHLY", targetCount: 20 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ period: "MONTHLY", targetCount: 20 });

    expect((await put(id, { period: "WEEKLY" })).status).toBe(400);
    expect((await list())[0]).toMatchObject({ period: "MONTHLY", targetCount: 20 });

    expect((await put(id, { targetCount: 5 })).status).toBe(200);
    expect((await put(id, { period: "WEEKLY" })).status).toBe(200);
  });

  it("deletes a goal and returns 404 for unknown ids", async () => {
    const { id } = (await post({ habitId, period: "WEEKLY", targetCount: 3 })).body.data;
    const res = await api().delete(`/api/goals/${id}`).set(auth());
    expect([res.status, res.body.data]).toEqual([200, { success: true }]);
    expect(await list()).toEqual([]);

    const again = await api().delete(`/api/goals/${id}`).set(auth());
    expect([again.status, again.body.error.code]).toEqual([404, "GOAL_NOT_FOUND"]);
    const update = await put(id, { targetCount: 2 });
    expect([update.status, update.body.error.code]).toEqual([404, "GOAL_NOT_FOUND"]);
  });

  it("keeps the goal when the habit is archived and removes it when deleted", async () => {
    await post({ habitId, period: "WEEKLY", targetCount: 3 });
    await api().put(`/api/habits/${habitId}`).set(auth()).send({ archived: true });
    expect(await list()).toHaveLength(1);
    await api().delete(`/api/habits/${habitId}`).set(auth());
    expect(await list()).toEqual([]);
  });

  it("requires authentication", async () => {
    const responses = await Promise.all([
      api().get("/api/goals"),
      api().post("/api/goals").send({}),
      api().put("/api/goals/x").send({}),
      api().delete("/api/goals/x"),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401]);
  });
});
