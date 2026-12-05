/**
 * Zero-dependency MCP stdio server (`chitra mcp`).
 * Exposes typed Chitra tools to Claude Code, Codex, Antigravity, Cursor, and
 * Gemini CLI over JSON-RPC 2.0 (supports both newline-delimited JSON and
 * Content-Length LSP framing).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { runDoctor } from "../doctor/index.js";
import { renderCompactSchema } from "../ir/compact-schema.js";
import { applyScorePatches, type PatchOp } from "../ir/patch.js";
import { reflowScore, type ReflowAspect } from "../ir/reflow.js";
import { validateScore } from "../ir/schema.js";
import { applyGatePolicies, runFrameGates, runStaticGates, summarize } from "../gates/index.js";
import { openSession } from "../render/index.js";
import { inspectInspiration } from "../research/inspire.js";
import { inspectMediaFile } from "../assets/media-info.js";

const packageVersion = (createRequire(import.meta.url)("../../package.json") as { version: string }).version;

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export const MCP_TOOLS = [
  {
    name: "chitra_doctor",
    description: "Audit Node, FFmpeg, Chromium browser, agent skills, and optional creative tools.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "chitra_schema",
    description: "Return compact ~750-token Motion IR schema reference (or single element spec).",
    inputSchema: {
      type: "object",
      properties: { element: { type: "string", description: "Optional element type filter (e.g. shader, canvas, figure, text)" } },
    },
  },
  {
    name: "chitra_patch",
    description: "Apply surgical replace/add/remove JSON patches to score.json and validate immediately.",
    inputSchema: {
      type: "object",
      required: ["scoreFile", "ops"],
      properties: {
        scoreFile: { type: "string" },
        ops: {
          type: "array",
          items: {
            type: "object",
            required: ["op", "path"],
            properties: { op: { type: "string", enum: ["replace", "add", "remove"] }, path: { type: "string" }, value: {} },
          },
        },
      },
    },
  },
  {
    name: "chitra_validate",
    description: "Run schema validation + instant static taste/physics gates on score.json.",
    inputSchema: { type: "object", required: ["scoreFile"], properties: { scoreFile: { type: "string" } } },
  },
  {
    name: "chitra_check",
    description: "Run static + rendered-frame pixel gates (contrast, safe zones, overlap, blanks, temporal physics).",
    inputSchema: { type: "object", required: ["scoreFile"], properties: { scoreFile: { type: "string" } } },
  },
  {
    name: "chitra_frame",
    description: "Render a single PNG preview frame of score.json at timeMs.",
    inputSchema: {
      type: "object",
      required: ["scoreFile", "outFile"],
      properties: { scoreFile: { type: "string" }, outFile: { type: "string" }, timeMs: { type: "number" } },
    },
  },
  {
    name: "chitra_inspire",
    description: "Capture high-DPI screenshots, extract palette/typography/polarity tokens, and build moodboard.png.",
    inputSchema: {
      type: "object",
      required: ["urls", "outDir"],
      properties: { urls: { type: "array", items: { type: "string" } }, outDir: { type: "string" }, projectDir: { type: "string" } },
    },
  },
  {
    name: "chitra_media_info",
    description: "Inspect dimensions, duration, fps, codec, audio, and SHA-256 of any local image/video/audio file.",
    inputSchema: { type: "object", required: ["file"], properties: { file: { type: "string" } } },
  },
  {
    name: "chitra_reflow",
    description: "Adapt a Score to 9:16, 1:1, or 16:9 aspect ratio with updated safe zones.",
    inputSchema: {
      type: "object",
      required: ["scoreFile", "aspect", "outFile"],
      properties: { scoreFile: { type: "string" }, aspect: { type: "string", enum: ["9:16", "1:1", "16:9"] }, outFile: { type: "string" } },
    },
  },
] as const;

export async function handleMcpRequest(req: JsonRpcRequest): Promise<Record<string, unknown> | null> {
  if (req.method === "notifications/initialized") return null;
  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: req.id ?? null,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "chitra", version: packageVersion },
      },
    };
  }
  if (req.method === "tools/list") {
    return { jsonrpc: "2.0", id: req.id ?? null, result: { tools: MCP_TOOLS } };
  }
  if (req.method === "tools/call") {
    const name = String(req.params?.name ?? "");
    const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
    try {
      const text = await dispatchMcpTool(name, args);
      return {
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: { content: [{ type: "text", text }] },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: { isError: true, content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }] },
      };
    }
  }
  return {
    jsonrpc: "2.0",
    id: req.id ?? null,
    error: { code: -32601, message: `Method not found: ${req.method}` },
  };
}

async function dispatchMcpTool(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "chitra_doctor":
      return JSON.stringify(runDoctor(), null, 2);
    case "chitra_schema":
      return renderCompactSchema(typeof args.element === "string" ? args.element : undefined);
    case "chitra_patch": {
      const abs = path.resolve(String(args.scoreFile));
      const raw = JSON.parse(readFileSync(abs, "utf8"));
      const { patched, summary } = applyScorePatches(raw, args.ops as PatchOp[]);
      writeFileSync(abs, JSON.stringify(patched, null, 2) + "\n");
      return JSON.stringify({ ok: true, file: abs, applied: summary }, null, 2);
    }
    case "chitra_validate": {
      const abs = path.resolve(String(args.scoreFile));
      const v = validateScore(JSON.parse(readFileSync(abs, "utf8")));
      if (!v.ok) return JSON.stringify({ ok: false, issues: v.issues }, null, 2);
      const findings = applyGatePolicies(runStaticGates(v.score));
      return JSON.stringify({ ok: summarize(findings).hardDefects === 0, findings }, null, 2);
    }
    case "chitra_check": {
      const abs = path.resolve(String(args.scoreFile));
      const projectDir = path.dirname(abs);
      const v = validateScore(JSON.parse(readFileSync(abs, "utf8")));
      if (!v.ok) return JSON.stringify({ ok: false, issues: v.issues }, null, 2);
      const session = await openSession(v.score, projectDir, path.join(projectDir, ".chitra-cache"));
      try {
        const findings = applyGatePolicies([...runStaticGates(v.score), ...(await runFrameGates(v.score, session))]);
        return JSON.stringify({ ok: summarize(findings).hardDefects === 0, findings }, null, 2);
      } finally {
        await session.close();
      }
    }
    case "chitra_frame": {
      const abs = path.resolve(String(args.scoreFile));
      const out = path.resolve(String(args.outFile));
      const projectDir = path.dirname(abs);
      const v = validateScore(JSON.parse(readFileSync(abs, "utf8")));
      if (!v.ok) throw new Error(`Invalid score: ${JSON.stringify(v.issues)}`);
      const session = await openSession(v.score, projectDir, path.join(projectDir, ".chitra-cache"));
      try {
        const png = await session.seekAndCapture(Number(args.timeMs ?? 0));
        writeFileSync(out, png);
        return JSON.stringify({ ok: true, outFile: out, bytes: png.length });
      } finally {
        await session.close();
      }
    }
    case "chitra_inspire": {
      const board = await inspectInspiration(args.urls as string[], {
        outDir: String(args.outDir),
        projectDir: typeof args.projectDir === "string" ? args.projectDir : undefined,
      });
      return JSON.stringify(board, null, 2);
    }
    case "chitra_media_info":
      return JSON.stringify(await inspectMediaFile(String(args.file)), null, 2);
    case "chitra_reflow": {
      const abs = path.resolve(String(args.scoreFile));
      if (!existsSync(abs)) throw new Error(`score file not found: ${abs}`);
      const v = validateScore(JSON.parse(readFileSync(abs, "utf8")));
      if (!v.ok) throw new Error(`Invalid score: ${JSON.stringify(v.issues)}`);
      const adapted = reflowScore(v.score, args.aspect as ReflowAspect);
      const out = path.resolve(String(args.outFile));
      writeFileSync(out, JSON.stringify(adapted, null, 2) + "\n");
      return JSON.stringify({ ok: true, outFile: out, width: adapted.meta.width, height: adapted.meta.height });
    }
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

export function startMcpStdioServer(): void {
  let buffer = Buffer.alloc(0);
  process.stdout.on("error", (err) => {
    if ((err as NodeJS.ErrnoException).code === "EPIPE") process.exit(0);
  });
  const send = (payload: Record<string, unknown>, framed: boolean) => {
    if (process.stdout.destroyed || !process.stdout.writable) return;
    const json = JSON.stringify(payload);
    if (framed) {
      const len = Buffer.byteLength(json, "utf8");
      process.stdout.write(`Content-Length: ${len}\r\n\r\n${json}`);
    } else {
      process.stdout.write(json + "\n");
    }
  };

  process.stdin.on("data", async (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const str = buffer.toString("utf8");
      if (str.startsWith("Content-Length:")) {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) break;
        const header = buffer.slice(0, headerEnd).toString("utf8");
        const m = /Content-Length:\s*(\d+)/i.exec(header);
        if (!m) { buffer = buffer.slice(headerEnd + 4); continue; }
        const len = Number(m[1]);
        if (buffer.length < headerEnd + 4 + len) break;
        const body = buffer.slice(headerEnd + 4, headerEnd + 4 + len).toString("utf8");
        buffer = buffer.slice(headerEnd + 4 + len);
        const res = await handleMcpRequest(JSON.parse(body));
        if (res) send(res, true);
      } else {
        const nl = buffer.indexOf("\n");
        if (nl === -1) break;
        const line = buffer.slice(0, nl).toString("utf8").trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const res = await handleMcpRequest(JSON.parse(line));
        if (res) send(res, false);
      }
    }
  });
}
