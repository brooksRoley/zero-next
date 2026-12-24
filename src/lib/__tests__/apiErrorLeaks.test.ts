import { describe, it, expect, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sendApiError } from "../apiError";

const API_DIR = join(process.cwd(), "src/pages/api");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "__tests__" ? [] : walk(p);
    return /\.(ts|js)$/.test(name) ? [p] : [];
  });
}

// Sites that return text on purpose, with the reason. Keep this list short.
const ALLOWED: Record<string, string> = {
  "db-health.ts": "detail only behind x-admin-key",
  "pente/move.js": "applyMove rule messages ('cell occupied') are for the player",
};

// A response body (json/send/end) that includes `.message` of a caught error.
const LEAK = /\.(?:json|send)\(\s*\{[^}]*?\b(?:e|err|error|updateErr)\w*\.message\b/;
const LEAK_TPL = /\.(?:json|send)\([^)]*\$\{\s*(?:msg|message)\s*\}/;

describe("API routes do not leak internal error text (CLAUDE.md: Errors don't leak internals)", () => {
  const files = walk(API_DIR).map((p) => [p.slice(API_DIR.length + 1), p] as const);

  it("scans a real set of routes", () => {
    expect(files.length).toBeGreaterThan(40);
  });

  it.each(files)("%s", (rel, path) => {
    if (ALLOWED[rel]) return;
    const src = readFileSync(path, "utf8");
    expect(LEAK.test(src), `${rel}: error.message in a response body`).toBe(false);
    expect(LEAK_TPL.test(src), `${rel}: msg interpolated into a response body`).toBe(false);
  });

  it("every allowed exception still exists", () => {
    for (const rel of Object.keys(ALLOWED)) {
      expect(() => statSync(join(API_DIR, rel))).not.toThrow();
    }
  });

  it("sendApiError logs the detail and sends only the generic text", () => {
    const json = vi.fn();
    const res = { status: vi.fn(() => ({ json })) };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    sendApiError(res, 503, new Error('relation "secret_table" does not exist'), "t");
    expect(res.status).toHaveBeenCalledWith(503);
    const body = JSON.stringify(json.mock.calls[0][0]);
    expect(body).not.toContain("secret_table");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
