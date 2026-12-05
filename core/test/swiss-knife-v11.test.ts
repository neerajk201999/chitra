import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  applyScorePatches,
  compile,
  computeFrameMeanDelta,
  fontSlug,
  fontsourceUrls,
  handleMcpRequest,
  inspectMediaFile,
  parseSetAssign,
  reflowScore,
  renderCompactSchema,
  resolvePageBackground,
  validateScore,
} from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const exampleDir = path.join(here, "../../examples/launch-film");
const baseScore = JSON.parse(readFileSync(path.join(exampleDir, "score.json"), "utf8"));

describe("Chitra v1.1 liberated mediums & typography", () => {
  it("validates and compiles deterministic shader and canvas elements", () => {
    const score = structuredClone(baseScore);
    score.scenes[0].elements.push(
      {
        id: "bg-shader",
        type: "shader",
        role: "ambient",
        width: 100,
        height: 100,
        fragmentSrc: "precision mediump float; uniform float u_time; uniform vec3 u_bg, u_accent; varying vec2 v_uv; void main(){ gl_FragColor = vec4(mix(u_bg, u_accent, 0.25 + 0.2 * sin(u_time + v_uv.x * 3.14)), 1.0); }",
        seed: 7,
        position: { anchor: "center" },
      },
      {
        id: "geo-canvas",
        type: "canvas",
        role: "support",
        width: 50,
        height: 50,
        drawBody: "ctx.strokeStyle = palette.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(width/2, height/2, 40 * (0.5 + progress * 0.5), 0, Math.PI * 2); ctx.stroke();",
        seed: 9,
        position: { anchor: "center" },
      }
    );
    const parsed = validateScore(score);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const compiled = compile(parsed.score, exampleDir);
    expect(compiled.html).toContain('class="chitra-shader"');
    expect(compiled.html).toContain('class="chitra-canvas2d"');
    expect(compiled.html).toContain("--chitra-progress");
    expect(compiled.html).toContain("SHADER_RUNNERS");
    expect(compiled.html).toContain("CANVAS_RUNNERS");
  });

  it("rejects network/storage access inside canvas drawBody", () => {
    const score = structuredClone(baseScore);
    score.scenes[0].elements.push({
      id: "bad-canvas",
      type: "canvas",
      role: "support",
      drawBody: "fetch('https://evil.test').then(r => r.json());",
      position: { anchor: "center" },
    });
    const parsed = validateScore(score);
    expect(parsed.ok).toBe(false);
  });

  it("supports draw-stroke preset compilation", () => {
    const score = structuredClone(baseScore);
    score.scenes[0].choreography.push({
      id: "stroke-draw",
      target: score.scenes[0].elements[0].id,
      preset: "draw-stroke",
      at: { after: "scene-start", offsetMs: 100 },
    });
    const parsed = validateScore(score);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const compiled = compile(parsed.score, exampleDir);
    expect(compiled.html).toContain("__drawStroke");
    expect(compiled.html).toContain("strokeDashoffset");
  });

  it("liberates displayWeight (up to 900) and trackingDisplay (-0.08..0.40)", () => {
    const score = structuredClone(baseScore);
    score.style.fonts.display = "Syne";
    score.style.fonts.text = "Inter";
    score.style.displayWeight = 900;
    score.style.textWeight = 400;
    score.style.trackingDisplay = 0.22;
    score.style.fontAssets = [
      { family: "Syne", src: "assets/fonts/syne-900.woff2", weight: 900 },
    ];
    const parsed = validateScore(score);
    expect(parsed.ok).toBe(true);
  });

  it("resolves Fontsource slugs and CDN WOFF2 URLs", () => {
    expect(fontSlug("Plus Jakarta Sans")).toBe("plus-jakarta-sans");
    const urls = fontsourceUrls("Plus Jakarta Sans", [400, 700, 900]);
    expect(urls).toHaveLength(3);
    expect(urls[2].url).toBe("https://cdn.jsdelivr.net/fontsource/fonts/plus-jakarta-sans@latest/latin-900-normal.woff2");
    expect(urls[2].fileName).toBe("plus-jakarta-sans-900.woff2");
  });
});

describe("Chitra v1.1 Swiss-knife CLI & MCP primitives", () => {
  it("generates ultra-compact schema reference (<5500 chars)", () => {
    const full = renderCompactSchema();
    expect(full.length).toBeLessThan(5500);
    expect(full).toContain("shader");
    expect(full).toContain("canvas");
    expect(full).toContain("draw-stroke");
    const shaderOnly = renderCompactSchema("shader");
    expect(shaderOnly).toContain("fragmentSrc");
  });

  it("applies validated surgical patches and rejects invalid values", () => {
    const op = parseSetAssign("scenes[0].durationMs=3500");
    const { patched, summary } = applyScorePatches(baseScore, [op]);
    expect(patched.scenes[0].durationMs).toBe(3500);
    expect(summary).toEqual(["replace scenes[0].durationMs"]);

    expect(() => applyScorePatches(baseScore, [{ op: "replace", path: "/scenes/0/durationMs", value: 10 }])).toThrow();
  });

  it("reflows a 16:9 score to 9:16 and 1:1 with adapted safe zones", () => {
    const parsed = validateScore(baseScore);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const portrait = reflowScore(parsed.score, "9:16");
    expect(portrait.meta.width).toBe(1080);
    expect(portrait.meta.height).toBe(1920);
    expect(portrait.meta.safeZone).toBe("9x16-social");

    const square = reflowScore(parsed.score, "1:1");
    expect(square.meta.width).toBe(1080);
    expect(square.meta.height).toBe(1080);
    expect(square.meta.safeZone).toBe("16x9-standard");
  });

  it("inspects media dimensions and SHA-256 via inspectMediaFile", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "chitra-media-"));
    try {
      const pngPath = path.join(tmp, "sample.png");
      await sharp({ create: { width: 320, height: 180, channels: 4, background: { r: 20, g: 30, b: 40, alpha: 1 } } })
        .png()
        .toFile(pngPath);
      const info = await inspectMediaFile(pngPath);
      expect(info.kind).toBe("image");
      expect(info.width).toBe(320);
      expect(info.height).toBe(180);
      expect(info.sha256).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("computes temporal pixel mean deltas cleanly", async () => {
    const black = await sharp({ create: { width: 128, height: 72, channels: 3, background: { r: 0, g: 0, b: 0 } } }).png().toBuffer();
    const white = await sharp({ create: { width: 128, height: 72, channels: 3, background: { r: 255, g: 255, b: 255 } } }).png().toBuffer();
    expect(await computeFrameMeanDelta(black, black)).toBe(0);
    expect(await computeFrameMeanDelta(black, white)).toBeGreaterThan(0.95);
  });

  it("handles MCP initialize, tools/list, and tools/call requests", async () => {
    const initRes = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize" });
    expect((initRes?.result as { serverInfo: { name: string } }).serverInfo.name).toBe("chitra");

    const listRes = await handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = (listRes?.result as { tools: Array<{ name: string }> }).tools;
    expect(tools.some((t) => t.name === "chitra_patch")).toBe(true);
    expect(tools.some((t) => t.name === "chitra_schema")).toBe(true);

    const callRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "chitra_schema", arguments: { element: "canvas" } },
    });
    const content = (callRes?.result as { content: Array<{ text: string }> }).content[0].text;
    expect(content).toContain("drawBody");
  });

  it("infers light background when body/html are transparent and text is dark", () => {
    expect(resolvePageBackground("rgba(0, 0, 0, 0)", "transparent", [], "rgb(0, 0, 0)")).toBe("#ffffff");
    expect(resolvePageBackground("rgba(0, 0, 0, 0)", "transparent", ["#f8fafc"], "rgb(0, 0, 0)")).toBe("#f8fafc");
    expect(resolvePageBackground("rgb(8, 9, 10)", "transparent", ["#ffffff"], "rgb(255, 255, 255)")).toBe("#08090a");
  });
});
