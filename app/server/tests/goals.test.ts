import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit, prisma } from "./support/helpers";

const post = (body: object) => api().post("/api/goals").set(auth()).send(body);
const put = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const del = (id: string) => api().delete(`/api/goals/${id}`).set(auth());
const list = () => api().get("/api/goals").set(auth());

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

    const all = await list();
    expect(all.status).toBe(200);
    expect(all.body.data).toEqual([res.body.data]);
  });

  it.each([
    ["WEEKLY", 0, "Weekly goal must be between 1 and 7"],
    ["WEEKLY", 8, "Weekly goal must be between 1 and 7"],
    ["WEEKLY", 2.5, "Enter a whole number"],
    ["WEEKLY", undefined, "Enter a whole number"],
    ["WEEKLY", "3", "Enter a whole number"],
    ["MONTHLY", 0, "Monthly goal must be between 1 and 31"],
    ["MONTHLY", 32, "Monthly goal must be between 1 and 31"],
  ])("rejects %s target %s", async (period, targetCount, message) => {
    const res = await post({ habitId, period, targetCount });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ data: null, error: { code: "VALIDATION_ERROR", message } });
    expect((await list()).body.data).toEqual([]);
  });

  it.each([
    ["WEEKLY", 1],
    ["WEEKLY", 7],
    ["MONTHLY", 1],
    ["MONTHLY", 31],
  ])("accepts boundary %s %s", async (period, targetCount) => {
    expect((await post({ habitId, period, targetCount })).status).toBe(201);
  });

  it.each([["DAILY"], [undefined], [null]])("rejects period %s", async (period) => {
    const res = await post({ habitId, period, targetCount: 3 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects an unknown habit and a second goal", async () => {
    const missing = await post({ habitId: "nope", period: "WEEKLY", targetCount: 3 });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("HABIT_NOT_FOUND");

    await post({ habitId, period: "WEEKLY", targetCount: 3 });
    const second = await post({ habitId, period: "MONTHLY", targetCount: 3 });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("GOAL_EXISTS");
  });

  it("updates a goal and validates the resulting goal", async () => {
    const { id } = (await post({ habitId, period: "WEEKLY", targetCount: 3 })).body.data;

    const both = await put(id, { period: "MONTHLY", targetCount: 20 });
    expect(both.status).toBe(200);
    expect(both.body.data).toMatchObject({ id, period: "MONTHLY", targetCount: 20 });

    const invalid = await put(id, { period: "WEEKLY" });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
    expect((await list()).body.data[0]).toMatchObject({ period: "MONTHLY", targetCount: 20 });

    expect((await put(id, { targetCount: 5 })).body.data).toMatchObject({ period: "MONTHLY", targetCount: 5 });
    expect((await put(id, { period: "WEEKLY" })).body.data).toMatchObject({ period: "WEEKLY", targetCount: 5 });
    expect((await put(id, { targetCount: 8 })).status).toBe(400);
  });

  it("deletes a goal", async () => {
    const { id } = (await post({ habitId, period: "WEEKLY", targetCount: 3 })).body.data;
    const res = await del(id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { success: true }, error: null });
    expect((await list()).body.data).toEqual([]);
  });

  it("returns 404 for an unknown goal", async () => {
    for (const res of [await put("nope", { targetCount: 3 }), await del("nope")]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("GOAL_NOT_FOUND");
    }
  });

  it("deletes the goal together with its habit", async () => {
    await post({ habitId, period: "WEEKLY", targetCount: 3 });
    await api().delete(`/api/habits/${habitId}`).set(auth());
    expect(await prisma.goal.count()).toBe(0);
  });

  it("requires a token on every endpoint", async () => {
    const responses = [
      await api().get("/api/goals"),
      await api().post("/api/goals").send({ habitId, period: "WEEKLY", targetCount: 3 }),
      await api().put("/api/goals/x").send({ targetCount: 3 }),
      await api().delete("/api/goals/x"),
    ];
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401]);
  });
});
