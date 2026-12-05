import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compile,
  namespaceFragmentIds,
  parseCssColorToHex,
  hexLuminance,
  classifyPolarity,
  primaryFontFamily,
  synthesizeInspirationSummary,
  checkNodeVersion,
  classifyDoctorStatus,
  runDoctor,
  validateScore,
  type InspirationReference,
} from "../src/index.js";

describe("compiler bug fixes ported from chitra", () => {
  it("namespaces internal SVG def IDs per instance without touching choreography target IDs", () => {
    const svg = `<div id="card-shell"><svg><defs><linearGradient id="glow"></linearGradient><clipPath id="mask"><rect/></clipPath></defs><rect id="hero-rect" fill="url(#glow)" clip-path="url(#mask)"/><use xlink:href="#glow"/></svg></div>`;
    const out = namespaceFragmentIds(svg, "s2-globe");
    expect(out).toContain('id="s2-globe-glow"');
    expect(out).toContain('fill="url(#s2-globe-glow)"');
    expect(out).toContain('xlink:href="#s2-globe-glow"');
    expect(out).toContain('id="s2-globe-mask"');
    expect(out).toContain('clip-path="url(#s2-globe-mask)"');
    // Unreferenced choreography IDs stay untouched
    expect(out).toContain('id="card-shell"');
    expect(out).toContain('id="hero-rect"');
  });

  it("compiles count-up runtime targeting .stat-num with Number.isFinite guard", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const base = JSON.parse(readFileSync(path.join(here, "../../examples/launch-film/score.json"), "utf8"));
    base.scenes[0].elements.push({
      id: "metric",
      type: "stat",
      role: "support",
      value: 99.4,
      format: "percent",
      decimals: 1,
      label: "Uptime",
      position: { anchor: "bottom-left" },
    });
    base.scenes[0].choreography.push({
      id: "stat-count",
      target: "metric",
      preset: "count-up",
      at: { after: "scene-start", offsetMs: 100 },
    });
    const score = validateScore(base);
    expect(score.ok).toBe(true);
    if (!score.ok) return;
    const compiled = compile(score.score, path.join(here, "../../examples/launch-film"));
    expect(compiled.html).toContain('el.querySelector(".stat-num") || el');
    expect(compiled.html).toContain("Number.isFinite(end)");
  });
});

describe("research & inspiration token helpers", () => {
  it("parses CSS colors to hex and rejects transparent", () => {
    expect(parseCssColorToHex("rgb(15, 23, 42)")).toBe("#0f172a");
    expect(parseCssColorToHex("rgba(255, 255, 255, 0.9)")).toBe("#ffffff");
    expect(parseCssColorToHex("rgba(0, 0, 0, 0)")).toBeNull();
    expect(parseCssColorToHex("transparent")).toBeNull();
    expect(parseCssColorToHex("#abc")).toBe("#aabbcc");
  });

  it("classifies dark vs light polarity accurately", () => {
    expect(hexLuminance("#000000")).toBe(0);
    expect(hexLuminance("#ffffff")).toBeCloseTo(1, 3);
    expect(classifyPolarity("#0b0b0f")).toBe("dark");
    expect(classifyPolarity("#fafafa")).toBe("light");
  });

  it("extracts primary non-generic font family", () => {
    expect(primaryFontFamily('"Space Grotesk", system-ui, sans-serif')).toBe("Space Grotesk");
    expect(primaryFontFamily("system-ui, -apple-system, sans-serif")).toBeNull();
  });

  it("synthesizes a moodboard summary across references", () => {
    const ref: InspirationReference = {
      id: "01-linear-app",
      url: "https://linear.app",
      finalUrl: "https://linear.app/",
      title: "Linear",
      screenshot: "/tmp/01.png",
      sha256: "a".repeat(64),
      width: 2880,
      height: 1800,
      bytes: 1000,
      polarity: "dark",
      palette: { bg: "#08090a", surface: "#141517", text: "#f7f8f8", accent: "#5e6ad2", swatches: ["#08090a", "#5e6ad2"] },
      typography: { displayFont: "Inter", bodyFont: "Inter", monoFont: "JetBrains Mono", h1SizePx: 64, bodySizePx: 16, scaleRatio: 4 },
      layout: { viewportWidth: 1440, viewportHeight: 900, maxContentWidthPx: 1200, sectionCount: 6, hasVideo: true, hasCanvas: false, hasSvg: true },
      motionHints: ["css-transitions", "embedded-video"],
      capturedAt: new Date().toISOString(),
    };
    const summary = synthesizeInspirationSummary([ref]);
    expect(summary.dominantPolarity).toBe("dark");
    expect(summary.displayFonts).toEqual(["Inter"]);
    expect(summary.medianTypeScale).toBe(4);
    expect(summary.motionSignals).toContain("embedded-video");
  });
});

describe("chitra doctor readiness checks", () => {
  it("validates Node >= 22.12", () => {
    expect(checkNodeVersion("22.12.0").ok).toBe(true);
    expect(checkNodeVersion("24.1.0").ok).toBe(true);
    expect(checkNodeVersion("20.18.0").ok).toBe(false);
  });

  it("classifies doctor status as ready, degraded, or blocked", () => {
    expect(classifyDoctorStatus([{ id: "a", label: "A", category: "core", required: true, ok: true, detail: "ok" }])).toBe("ready");
    expect(classifyDoctorStatus([
      { id: "a", label: "A", category: "core", required: true, ok: true, detail: "ok" },
      { id: "b", label: "B", category: "creative-tools", required: false, ok: false, detail: "missing" },
    ])).toBe("degraded");
    expect(classifyDoctorStatus([{ id: "a", label: "A", category: "core", required: true, ok: false, detail: "missing" }])).toBe("blocked");
  });

  it("returns a structured report on the current host", () => {
    const report = runDoctor();
    expect(["ready", "degraded", "blocked"]).toContain(report.status);
    expect(report.checks.some((c) => c.id === "node")).toBe(true);
    expect(report.checks.some((c) => c.id === "ffmpeg")).toBe(true);
    expect(report.checks.some((c) => c.id === "browser")).toBe(true);
  });
});
