import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextApiRequest, NextApiResponse } from "next";

// Vercel Cron sends GET with `Authorization: Bearer $CRON_SECRET`. A cron
// route that is POST-only or ADMIN_KEY-only answers 405/401 forever and the
// job silently never runs (simulate.ts did, so /tools/nba-accuracy stayed
// empty). Every path in vercel.json must get past method + auth checks.

const root = join(__dirname, "..", "..", "..");
const crons: { path: string; schedule: string }[] = JSON.parse(
  readFileSync(join(root, "vercel.json"), "utf8")
).crons;

function routeFile(path: string): string | null {
  for (const ext of ["ts", "js", "tsx", "jsx"]) {
    const f = join(root, "src", "pages", `${path}.${ext}`);
    if (existsSync(f)) return f;
  }
  return null;
}

function fakeRes() {
  const out = { status: 0, headers: {} as Record<string, string> };
  const res = {
    setHeader(k: string, v: string) {
      out.headers[k] = v;
      return res;
    },
    status(c: number) {
      out.status = c;
      return res;
    },
    json() {
      return res;
    },
    end() {
      return res;
    },
  };
  return { res: res as unknown as NextApiResponse, out };
}

describe("vercel.json cron routes", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.CRON_SECRET = "cron-secret-for-test";
    process.env.ADMIN_KEY = "admin-key-for-test";
    delete process.env.POSTGRES_URL;
    delete process.env.ODDS_API_KEY;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = { ...saved };
    vi.restoreAllMocks();
  });

  it("lists at least one cron", () => {
    expect(crons.length).toBeGreaterThan(0);
  });

  for (const { path } of crons) {
    describe(path, () => {
      it("has a route file", () => {
        expect(routeFile(path), `no page file for ${path}`).not.toBeNull();
      });

      it("accepts GET with the cron bearer (not 405/401)", async () => {
        const file = routeFile(path)!;
        const mod = await import(file);
        const { res, out } = fakeRes();
        const req = {
          method: "GET",
          headers: { authorization: "Bearer cron-secret-for-test" },
          query: {},
          body: undefined,
        } as unknown as NextApiRequest;
        await mod.default(req, res);
        expect(out.status).not.toBe(405);
        expect(out.status).not.toBe(401);
      });

      it("rejects GET without the bearer with 401", async () => {
        const file = routeFile(path)!;
        const mod = await import(file);
        const { res, out } = fakeRes();
        const req = {
          method: "GET",
          headers: {},
          query: {},
          body: undefined,
        } as unknown as NextApiRequest;
        await mod.default(req, res);
        expect(out.status).toBe(401);
      });
    });
  }
});

// simulate runs hundreds of Monte Carlo sims per game in series. Without a
// raised maxDuration the host kills it at 10 s on a full slate and no
// prediction row is written, which is how /tools/nba-accuracy can stay empty.
describe("long-running cron routes raise maxDuration", () => {
  it("simulate.ts exports config.maxDuration of at least 30", () => {
    const src = readFileSync(join(root, "src/pages/api/nba/admin/simulate.ts"), "utf8");
    const m = src.match(/export const config\s*=\s*\{\s*maxDuration:\s*(\d+)/);
    expect(m, "simulate.ts has no exported config.maxDuration").not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(30);
  });
});
