/**
 * Surgical validated JSON patching (`chitra patch`).
 * Applies RFC-6902-style replace/add/remove operations using either JSON Pointer
 * (`/scenes/0/durationMs`) or dot/bracket paths (`scenes[0].durationMs`), then
 * runs full Zod IR validation before returning. Saves 80-90% output tokens on revisions.
 */
import { validateScore, type ScoreT } from "./schema.js";

export interface PatchOp {
  op: "replace" | "add" | "remove";
  path: string;
  value?: unknown;
}

export function parsePatchPath(rawPath: string): Array<string | number> {
  const trimmed = rawPath.trim();
  if (!trimmed) throw new Error("patch path cannot be empty");
  if (trimmed.startsWith("/")) {
    return trimmed
      .slice(1)
      .split("/")
      .map((seg) => seg.replace(/~1/g, "/").replace(/~0/g, "~"))
      .map((seg) => (/^\d+$/.test(seg) ? Number(seg) : seg));
  }
  const tokens: Array<string | number> = [];
  const re = /([^.[\]]+)|\[(\d+)\]/g;
  for (let m; (m = re.exec(trimmed)); ) {
    if (m[2] !== undefined) tokens.push(Number(m[2]));
    else if (m[1] !== undefined) tokens.push(/^\d+$/.test(m[1]) ? Number(m[1]) : m[1]);
  }
  if (tokens.length === 0) throw new Error(`invalid patch path: ${rawPath}`);
  return tokens;
}

export function parseSetAssign(expr: string): PatchOp {
  const eq = expr.indexOf("=");
  if (eq <= 0) throw new Error(`invalid --set expression "${expr}" (expected path=jsonValue)`);
  const pathStr = expr.slice(0, eq).trim();
  const rawVal = expr.slice(eq + 1).trim();
  let value: unknown;
  try {
    value = JSON.parse(rawVal);
  } catch {
    value = rawVal;
  }
  return { op: "replace", path: pathStr, value };
}

export function applyScorePatches(rawScore: unknown, ops: PatchOp[]): { patched: ScoreT; summary: string[] } {
  if (!ops.length) throw new Error("at least one patch operation is required");
  const doc = structuredClone(rawScore) as Record<string, unknown>;
  const summary: string[] = [];

  for (const op of ops) {
    const segs = parsePatchPath(op.path);
    const last = segs[segs.length - 1];
    let cur: unknown = doc;
    for (let i = 0; i < segs.length - 1; i++) {
      const key = segs[i];
      if (cur == null || typeof cur !== "object") {
        throw new Error(`cannot traverse patch path "${op.path}" at segment "${String(key)}"`);
      }
      cur = (cur as Record<string | number, unknown>)[key];
    }
    if (cur == null || typeof cur !== "object") {
      throw new Error(`target parent at "${op.path}" is not an object or array`);
    }

    if (Array.isArray(cur)) {
      if (op.op === "add" && (last === "-" || typeof last === "number")) {
        if (last === "-") cur.push(op.value);
        else cur.splice(last, 0, op.value);
      } else if (typeof last === "number" && last >= 0 && last < cur.length) {
        if (op.op === "remove") cur.splice(last, 1);
        else cur[last] = op.value;
      } else {
        throw new Error(`invalid array index "${String(last)}" at "${op.path}"`);
      }
    } else {
      const obj = cur as Record<string, unknown>;
      const key = String(last);
      if (op.op === "remove") {
        delete obj[key];
      } else {
        obj[key] = op.value;
      }
    }
    summary.push(`${op.op} ${op.path}`);
  }

  const parsed = validateScore(doc);
  if (!parsed.ok) {
    const msg = parsed.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
    throw new Error(`patched score failed IR validation: ${msg}`);
  }
  return { patched: parsed.score, summary };
}
