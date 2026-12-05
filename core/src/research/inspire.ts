/**
 * Visual research & inspiration engine (`chitra inspire`).
 * Captures clean screenshots of real product/design URLs, extracts grounded
 * DOM design tokens (palette, typography scale, polarity, motion hints), and
 * composites a labeled moodboard contact sheet + `inspiration.json` provenance
 * report so agents design from real visual evidence instead of generic defaults.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { launchBrowser } from "../browser/index.js";
import { writeAssetLog } from "../assets/index.js";

export const INSPIRATION_VERSION = "0.1";

export interface ExtractedPalette {
  bg: string;
  surface: string;
  text: string;
  accent: string;
  swatches: string[];
}

export interface ExtractedTypography {
  displayFont: string | null;
  bodyFont: string | null;
  monoFont: string | null;
  h1SizePx: number | null;
  bodySizePx: number | null;
  scaleRatio: number | null;
}

export interface ExtractedLayout {
  viewportWidth: number;
  viewportHeight: number;
  maxContentWidthPx: number | null;
  sectionCount: number;
  hasVideo: boolean;
  hasCanvas: boolean;
  hasSvg: boolean;
}

export interface InspirationReference {
  id: string;
  url: string;
  finalUrl: string;
  title: string;
  screenshot: string;
  sha256: string;
  width: number;
  height: number;
  bytes: number;
  polarity: "dark" | "light";
  palette: ExtractedPalette;
  typography: ExtractedTypography;
  layout: ExtractedLayout;
  motionHints: string[];
  capturedAt: string;
}

export interface InspirationBoard {
  inspirationVersion: typeof INSPIRATION_VERSION;
  createdAt: string;
  moodboard: string | null;
  references: InspirationReference[];
  summary: {
    dominantPolarity: "dark" | "light";
    paletteCandidates: string[];
    displayFonts: string[];
    bodyFonts: string[];
    medianTypeScale: number | null;
    motionSignals: string[];
  };
}

export interface InspireOptions {
  outDir: string;
  projectDir?: string;
  width?: number;
  height?: number;
  mobile?: boolean;
  delayMs?: number;
  hide?: string[];
}

/** Parse CSS `rgb(r, g, b)` / `rgba(r, g, b, a)` into `#rrggbb`, returning null for transparent. */
export function parseCssColorToHex(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "transparent" || trimmed === "none") return null;
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const h = hexMatch[1];
    return h.length === 3
      ? `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`
      : `#${h}`;
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(trimmed);
  if (!rgbMatch) return null;
  const alphaRaw = rgbMatch[4];
  if (alphaRaw !== undefined) {
    const alpha = alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
    if (!Number.isFinite(alpha) || alpha < 0.08) return null;
  }
  const toByte = (v: string) => Math.max(0, Math.min(255, Math.round(parseFloat(v))));
  const r = toByte(rgbMatch[1]).toString(16).padStart(2, "0");
  const g = toByte(rgbMatch[2]).toString(16).padStart(2, "0");
  const b = toByte(rgbMatch[3]).toString(16).padStart(2, "0");
  return `#${r}${g}${b}`;
}

/** WCAG 2.1 relative luminance (0 = black, 1 = white). */
export function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0;
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(clean.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function classifyPolarity(bgHex: string): "dark" | "light" {
  return hexLuminance(bgHex) < 0.35 ? "dark" : "light";
}

export function resolvePageBackground(
  bodyBg: string | null | undefined,
  htmlBg: string | null | undefined,
  bgHexes: string[],
  bodyTextColor: string | null | undefined
): string {
  const explicit = parseCssColorToHex(bodyBg) ?? parseCssColorToHex(htmlBg);
  if (explicit) return explicit;
  if (bgHexes.length > 0) return bgHexes[0];
  const textHex = parseCssColorToHex(bodyTextColor);
  if (textHex) return hexLuminance(textHex) < 0.35 ? "#ffffff" : "#0b0b0f";
  return "#0b0b0f";
}

export function primaryFontFamily(cssFontFamily: string | null | undefined): string | null {
  if (!cssFontFamily) return null;
  const first = cssFontFamily
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .find((s) => s && !/^(system-ui|-apple-system|blinkmacsystemfont|sans-serif|serif|monospace|ui-sans-serif|ui-serif|ui-monospace)$/i.test(s));
  return first ?? null;
}

export function synthesizeInspirationSummary(references: InspirationReference[]): InspirationBoard["summary"] {
  const darkCount = references.filter((r) => r.polarity === "dark").length;
  const dominantPolarity: "dark" | "light" = darkCount >= references.length / 2 ? "dark" : "light";
  const paletteCandidates = [...new Set(references.flatMap((r) => [r.palette.bg, r.palette.surface, r.palette.text, r.palette.accent, ...r.palette.swatches]))].slice(0, 12);
  const displayFonts = [...new Set(references.map((r) => r.typography.displayFont).filter((f): f is string => !!f))];
  const bodyFonts = [...new Set(references.map((r) => r.typography.bodyFont).filter((f): f is string => !!f))];
  const ratios = references
    .map((r) => r.typography.scaleRatio)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  const medianTypeScale = ratios.length ? Number(ratios[Math.floor(ratios.length / 2)].toFixed(2)) : null;
  const motionSignals = [...new Set(references.flatMap((r) => r.motionHints))];
  return { dominantPolarity, paletteCandidates, displayFonts, bodyFonts, medianTypeScale, motionSignals };
}

function slugifyUrl(url: string, index: number): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
    return `${String(index + 1).padStart(2, "0")}-${host || "ref"}`;
  } catch {
    return `${String(index + 1).padStart(2, "0")}-ref`;
  }
}

function assertHttpUrl(url: string): URL {
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:")
    throw new Error(`only http(s) URLs are supported, got ${u.protocol}`);
  return u;
}

async function buildMoodboard(refs: InspirationReference[], outFile: string): Promise<string | null> {
  if (refs.length === 0) return null;
  const cols = refs.length === 1 ? 1 : 2;
  const rows = Math.ceil(refs.length / cols);
  const tileW = 640;
  const tileH = 400;
  const pad = 20;
  const canvasW = cols * tileW + (cols + 1) * pad;
  const canvasH = rows * tileH + (rows + 1) * pad;

  const composites: OverlayOptions[] = [];
  for (let i = 0; i < refs.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const buf = await sharp(refs[i].screenshot)
      .resize(tileW, tileH, { fit: "cover", position: "top" })
      .png()
      .toBuffer();
    composites.push({
      input: buf,
      left: pad + col * (tileW + pad),
      top: pad + row * (tileH + pad),
    });
  }

  mkdirSync(path.dirname(outFile), { recursive: true });
  await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 12, g: 12, b: 15, alpha: 1 } },
  })
    .composite(composites)
    .png()
    .toFile(outFile);
  return outFile;
}

/**
 * Capture screenshots and extract grounded design tokens from 1..6 reference URLs.
 */
export async function inspectInspiration(urls: string[], opts: InspireOptions): Promise<InspirationBoard> {
  if (urls.length === 0) throw new Error("provide at least one http(s) URL to inspect");
  if (urls.length > 6) throw new Error("inspect at most 6 URLs per inspiration board to keep evidence focused");
  for (const u of urls) assertHttpUrl(u);

  const outDir = path.resolve(opts.outDir);
  mkdirSync(outDir, { recursive: true });

  const width = opts.mobile ? 390 : (opts.width ?? 1440);
  const height = opts.mobile ? 844 : (opts.height ?? 900);
  const browser = await launchBrowser({ headless: true });
  const references: InspirationReference[] = [];

  try {
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const id = slugifyUrl(url, i);
      const page = await browser.newPage();
      try {
        await page.setViewport({ width, height, deviceScaleFactor: 2 });
        await page.goto(url, { waitUntil: "networkidle2", timeout: 60_000 });
        await new Promise((r) => setTimeout(r, opts.delayMs ?? 1500));

        // Hide cookie banners / explicit selectors without clicking consent.
        await page.evaluate((selectors: string[]) => {
          for (const sel of selectors)
            document.querySelectorAll(sel).forEach((n) => ((n as HTMLElement).style.display = "none"));
          document.querySelectorAll<HTMLElement>("body *").forEach((n) => {
            const cs = getComputedStyle(n);
            if (
              (cs.position === "fixed" || cs.position === "sticky") &&
              /cookie|consent|gdpr/i.test(n.textContent ?? "") &&
              (n.textContent ?? "").length < 600
            ) {
              n.style.display = "none";
            }
          });
        }, opts.hide ?? []);

        const domData = await page.evaluate(() => {
          const bodyCs = getComputedStyle(document.body);
          const htmlCs = getComputedStyle(document.documentElement);
          const h1 = document.querySelector("h1") ?? document.querySelector("h2");
          const h1Cs = h1 ? getComputedStyle(h1) : null;
          const codeEl = document.querySelector("code, pre");
          const codeCs = codeEl ? getComputedStyle(codeEl) : null;

          const bgCounts = new Map<string, number>();
          const textCounts = new Map<string, number>();
          const accentCounts = new Map<string, number>();
          const bump = (m: Map<string, number>, v: string) => m.set(v, (m.get(v) ?? 0) + 1);

          const nodes = Array.from(document.querySelectorAll<HTMLElement>("header, main, section, article, div, button, a, h1, h2, p")).slice(0, 300);
          let maxContentW = 0;
          let animatedCount = 0;
          for (const el of nodes) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 10 || rect.height < 10) continue;
            const cs = getComputedStyle(el);
            if (cs.backgroundColor) bump(bgCounts, cs.backgroundColor);
            if (cs.color) bump(textCounts, cs.color);
            if (el.tagName === "BUTTON" || el.tagName === "A") {
              if (cs.backgroundColor) bump(accentCounts, cs.backgroundColor);
              if (cs.color) bump(accentCounts, cs.color);
            }
            if ((el.tagName === "MAIN" || el.tagName === "SECTION") && rect.width < window.innerWidth * 0.98) {
              maxContentW = Math.max(maxContentW, Math.round(rect.width));
            }
            if (cs.animationName !== "none" || (cs.transitionDuration !== "0s" && cs.transitionProperty !== "all")) {
              animatedCount++;
            }
          }

          const topKeys = (m: Map<string, number>, n: number) =>
            [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

          const motionHints: string[] = [];
          if (animatedCount > 3) motionHints.push("css-transitions");
          if (document.querySelector("video")) motionHints.push("embedded-video");
          if (document.querySelector("canvas")) motionHints.push("webgl-or-canvas");
          if (document.querySelector("svg")) motionHints.push("vector-graphics");
          const w = window as unknown as Record<string, unknown>;
          if (w.gsap) motionHints.push("gsap");
          if (w.THREE) motionHints.push("three.js");
          if (w.Lenis) motionHints.push("smooth-scroll");

          return {
            title: document.title || "",
            finalUrl: window.location.href,
            bodyBg: bodyCs.backgroundColor,
            htmlBg: htmlCs.backgroundColor,
            bodyColor: bodyCs.color,
            bodyFont: bodyCs.fontFamily,
            bodySizePx: parseFloat(bodyCs.fontSize) || null,
            h1Font: h1Cs?.fontFamily ?? null,
            h1SizePx: h1Cs ? parseFloat(h1Cs.fontSize) || null : null,
            monoFont: codeCs?.fontFamily ?? null,
            bgColors: topKeys(bgCounts, 8),
            textColors: topKeys(textCounts, 6),
            accentColors: topKeys(accentCounts, 8),
            maxContentWidthPx: maxContentW || null,
            sectionCount: document.querySelectorAll("section, article").length,
            hasVideo: !!document.querySelector("video"),
            hasCanvas: !!document.querySelector("canvas"),
            hasSvg: !!document.querySelector("svg"),
            motionHints,
          };
        });

        const shotPath = path.join(outDir, `${id}.png`);
        const rawShot = (await page.screenshot({ fullPage: false, type: "png" })) as Buffer;
        await sharp(Buffer.from(rawShot)).png().toFile(shotPath);
        const meta = await sharp(shotPath).metadata();
        const bytes = readFileSync(shotPath);
        const sha256 = createHash("sha256").update(bytes).digest("hex");

        const bgHexes = domData.bgColors.map(parseCssColorToHex).filter((c): c is string => !!c);
        const bg = resolvePageBackground(domData.bodyBg, domData.htmlBg, bgHexes, domData.bodyColor);
        const polarity = classifyPolarity(bg);
        const secondaryBgs = bgHexes.filter((c) => c !== bg);
        const textHexes = domData.textColors.map(parseCssColorToHex).filter((c): c is string => !!c);
        const accentHexes = domData.accentColors.map(parseCssColorToHex).filter((c): c is string => !!c && c !== bg);

        const surface = secondaryBgs[0] ?? (polarity === "dark" ? "#16161d" : "#f4f4f6");
        const text = parseCssColorToHex(domData.bodyColor) ?? textHexes[0] ?? (polarity === "dark" ? "#f5f5f7" : "#111114");
        const accent = accentHexes.find((c) => c !== text && c !== surface) ?? accentHexes[0] ?? "#4f46e5";
        const swatches = [...new Set([bg, surface, text, accent, ...secondaryBgs, ...accentHexes, ...textHexes])].slice(0, 8);

        const scaleRatio =
          domData.h1SizePx && domData.bodySizePx && domData.bodySizePx > 0
            ? Number((domData.h1SizePx / domData.bodySizePx).toFixed(2))
            : null;

        const ref: InspirationReference = {
          id,
          url,
          finalUrl: domData.finalUrl,
          title: domData.title,
          screenshot: shotPath,
          sha256,
          width: meta.width ?? width * 2,
          height: meta.height ?? height * 2,
          bytes: bytes.length,
          polarity,
          palette: { bg, surface, text, accent, swatches },
          typography: {
            displayFont: primaryFontFamily(domData.h1Font) ?? primaryFontFamily(domData.bodyFont),
            bodyFont: primaryFontFamily(domData.bodyFont),
            monoFont: primaryFontFamily(domData.monoFont),
            h1SizePx: domData.h1SizePx,
            bodySizePx: domData.bodySizePx,
            scaleRatio,
          },
          layout: {
            viewportWidth: width,
            viewportHeight: height,
            maxContentWidthPx: domData.maxContentWidthPx,
            sectionCount: domData.sectionCount,
            hasVideo: domData.hasVideo,
            hasCanvas: domData.hasCanvas,
            hasSvg: domData.hasSvg,
          },
          motionHints: domData.motionHints,
          capturedAt: new Date().toISOString(),
        };
        references.push(ref);

        if (opts.projectDir) {
          writeAssetLog(opts.projectDir, {
            out: shotPath,
            width: ref.width,
            height: ref.height,
            bytes: ref.bytes,
            sha256: ref.sha256,
            source: ref.finalUrl,
          });
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  const moodboardPath = await buildMoodboard(references, path.join(outDir, "moodboard.png"));
  const board: InspirationBoard = {
    inspirationVersion: INSPIRATION_VERSION,
    createdAt: new Date().toISOString(),
    moodboard: moodboardPath,
    references,
    summary: synthesizeInspirationSummary(references),
  };
  writeFileSync(path.join(outDir, "inspiration.json"), JSON.stringify(board, null, 2) + "\n");
  return board;
}
