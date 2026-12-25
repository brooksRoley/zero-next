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

// Response bodies that return error text on purpose, with the reason. Keep this list short.
// Each entry names the exact expression allowed, so the rest of the file is still checked.
const ALLOWED: Record<string, { expr: string; why: string }> = {
  "db-health.ts": { expr: "message", why: "detail only behind x-admin-key" },
  "pente/move.js": { expr: "e.message", why: "applyMove rule messages ('cell occupied') are for the player" },
};

/** The text between the parenthesis at `open` and its match. */
function callArgs(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}

/**
 * Expressions carrying caught-error text that reach a response body. Follows a caught
 * error (`catch (e)`, `.catch((e) =>`, Supabase's `{ error: updateErr }`) through variables
 * assigned from it, into `.json()`, `.send()`, `.end()`, and arrays built with `.push()`.
 */
function leaks(source: string): string[] {
  const src = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const errors = new Set<string>();
  for (const m of src.matchAll(/\bcatch\s*\(\s*\(?\s*(\w+)/g)) errors.add(m[1]);
  for (const m of src.matchAll(/\{[^{}]*\berror\s*:\s*(\w+)[^{}]*\}\s*=\s*await/g)) errors.add(m[1]);
  if (/\{[^{}]*\berror\b(?!\s*:)[^{}]*\}\s*=\s*await/.test(src)) errors.add("error");
  errors.delete("async");
  if (errors.size === 0) return [];

  const names = [...errors].join("|");
  // e.message, (e as Error).message, e?.stack, String(e), `${e}`
  const text = `\\(?\\b(?:${names})\\b(?:\\s+as\\s+[\\w.]+\\s*\\))?\\??\\.(?:message|stack|details|hint)\\b|String\\(\\s*(?:${names})\\s*\\)|\\$\\{\\s*(?:${names})\\s*\\}`;
  const tainted = new Set<string>();
  for (const m of src.matchAll(/\b(?:const|let|var)\s+(\w+)[^=;\n]*=\s*([^;\n]*(?:\n\s*[?:.][^;\n]*)*)/g)) {
    if (new RegExp(text).test(m[2])) tainted.add(m[1]);
  }

  const found: string[] = [];
  for (const m of src.matchAll(/\.(?:json|send|end|push)\s*\(/g)) {
    const args = callArgs(src, m.index! + m[0].length - 1);
    for (const hit of args.matchAll(new RegExp(text, "g"))) found.push(hit[0]);
    // A bare error or tainted variable used as a value: { error: msg }, { error }, `${msg}`
    for (const name of [...tainted, ...errors]) {
      const value = new RegExp(`(?:[:?,{(\\[]|\\$\\{|\\|\\||&&)\\s*${name}\\s*(?=[,}\\])|&:?]|$)(?!\\s*:)`);
      if (value.test(`(${args})`)) found.push(name);
    }
  }
  return found;
}

describe("API routes do not leak internal error text (CLAUDE.md: Errors don't leak internals)", () => {
  const files = walk(API_DIR).map((p) => [p.slice(API_DIR.length + 1), p] as const);

  it("scans a real set of routes", () => {
    expect(files.length).toBeGreaterThan(40);
  });

  it.each(files)("%s", (rel, path) => {
    const found = leaks(readFileSync(path, "utf8")).filter((expr) => expr !== ALLOWED[rel]?.expr);
    expect(found, `${rel}: caught-error text in a response body`).toEqual([]);
  });

  it.each([
    ["direct", "try {} catch (e) { res.status(500).json({ error: e.message }) }"],
    ["cast", "try {} catch (e) { res.status(500).json({ error: (e as Error).message }) }"],
    ["via a variable", "try {} catch (e) { const msg = e instanceof Error ? e.message : 'x'; res.json({ error: msg }) }"],
    ["String()", "try {} catch (err) { res.json({ error: String(err) }) }"],
    ["template", "try {} catch (e) { const m = String(e); res.json({ error: `failed: ${m}` }) }"],
    ["Supabase error", "const { data, error } = await db.from('t'); if (error) res.json({ error })"],
    ["pushed into a result list", "try {} catch (e) { results.push({ ok: false, error: String(e) }) }"],
  ])("catches the old pattern: %s", (_name, src) => {
    expect(leaks(src)).not.toEqual([]);
  });

  it("does not flag logging or generic text", () => {
    expect(leaks("try {} catch (e) { console.error(e.message); res.json({ error: 'Something went wrong' }) }")).toEqual([]);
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
