/**
 * ANALYTICS_READ_KEY is a read-only credential: GET /api/admin/analytics is
 * the only route that may accept it. These tests fail if another API route
 * starts accepting the read key, or if the admin check starts honouring it.
 */
import { describe, it, expect, afterEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { isValidAdminKey, isValidAnalyticsReadKey } from "src/lib/adminAuth";

const API_DIR = join(process.cwd(), "src/pages/api");
const ALLOWED = ["admin/analytics.ts"];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe("analytics read key scope", () => {
  it("is accepted by GET /api/admin/analytics and no other API route", () => {
    const users = walk(API_DIR)
      .filter((f) => /\.(ts|tsx|js|jsx)$/.test(f))
      .filter((f) => /isValidAnalyticsReadKey|ANALYTICS_READ_KEY|x-analytics-key/.test(readFileSync(f, "utf8")))
      .map((f) => relative(API_DIR, f));
    expect(users).toEqual(ALLOWED);
  });

  describe("adminAuth", () => {
    const original = { admin: process.env.ADMIN_KEY, read: process.env.ANALYTICS_READ_KEY };
    afterEach(() => {
      if (original.admin === undefined) delete process.env.ADMIN_KEY;
      else process.env.ADMIN_KEY = original.admin;
      if (original.read === undefined) delete process.env.ANALYTICS_READ_KEY;
      else process.env.ANALYTICS_READ_KEY = original.read;
    });

    const req = (headers: Record<string, string>) => ({ headers }) as never;

    it("never treats the read key as an admin key", () => {
      process.env.ADMIN_KEY = "admin";
      process.env.ANALYTICS_READ_KEY = "read";
      expect(isValidAdminKey(req({ "x-analytics-key": "read" }))).toBe(false);
      expect(isValidAdminKey(req({ "x-admin-key": "read" }))).toBe(false);
    });

    it("denies everything when ANALYTICS_READ_KEY is unset or empty", () => {
      delete process.env.ANALYTICS_READ_KEY;
      expect(isValidAnalyticsReadKey(req({}))).toBe(false);
      process.env.ANALYTICS_READ_KEY = "";
      expect(isValidAnalyticsReadKey(req({ "x-analytics-key": "" }))).toBe(false);
    });

    it("accepts only the exact key in x-analytics-key", () => {
      process.env.ANALYTICS_READ_KEY = "read";
      expect(isValidAnalyticsReadKey(req({ "x-analytics-key": "read" }))).toBe(true);
      expect(isValidAnalyticsReadKey(req({ "x-analytics-key": "reads" }))).toBe(false);
      expect(isValidAnalyticsReadKey(req({ "x-admin-key": "read" }))).toBe(false);
    });
  });
});
