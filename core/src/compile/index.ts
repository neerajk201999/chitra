/**
 * Compiler: Motion IR (Score) → one self-contained deterministic HTML page.
 *
 * Determinism obligations (ADR-0002): stable element IDs, one paused master
 * GSAP timeline driven only via seek, inline fonts (no network), seeded
 * randomness, no wall-clock reads, no CSS animations/transitions.
 *
 * The page contract (mirrors the seek protocol HyperFrames converged on):
 *   window.__chitra = {
 *     durationMs, fps, width, height,
 *     seek(ms),                    // deterministic paint for time ms
 *     ready(),                     // resolves when fonts+layout settled
 *     textRegions(),               // visible text boxes for contrast gates
 *   }
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AnimationT, SceneT, ScoreT, ElementT, StyleT } from "../ir/schema.js";
import { resolveProjectAsset } from "../assets/local.js";
import {
  DURATIONS,
  EASINGS,
  PRESETS,
  TYPE_SCALE,
  type DurationToken,
  type EasingToken,
  type PresetName,
} from "../motion/tokens.js";

const require_ = createRequire(import.meta.url);
const runtimeAssets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../runtime-assets");

// ── Assets inlined at compile time ─────────────────────────────────────────
function gsapSource(): string {
  return readFileSync(require_.resolve("gsap/dist/gsap.min.js"), "utf8");
}

/** ADR-0010: Three.js is ESM-only; inline the unminified module and reference
 *  its exported classes by bare name in one module scope. Only inlined when a
 *  scene3d element is present (1.2MB). */
function threeSource(): string {
  return readFileSync(path.join(runtimeAssets, "three", "three.module.js"), "utf8");
}

/** ADR-0043: one audited SVG-only lottie-web build, included only for Scores
 * that contain a typed lottie element. */
function lottieSource(): string {
  return readFileSync(path.join(runtimeAssets, "lottie", "lottie_svg.min.js"), "utf8");
}

interface LottieData {
  fr: number;
  ip: number;
  op: number;
  w: number;
  h: number;
  layers: unknown[];
  [key: string]: unknown;
}

function loadLottieData(projectDir: string, source: string): LottieData {
  const file = resolveProjectAsset(projectDir, source);
  const bytes = readFileSync(file);
  if (bytes.length > 5 * 1024 * 1024)
    throw new Error(`Lottie JSON exceeds the 5 MiB limit: ${source}`);
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error(`Lottie source is not valid JSON: ${source}`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`Lottie source must contain one JSON object: ${source}`);
  const data = value as LottieData;
  if (!Number.isFinite(data.fr) || data.fr <= 0 || data.fr > 240)
    throw new Error(`Lottie frame rate must be finite and within 0–240: ${source}`);
  if (!Number.isFinite(data.ip) || !Number.isFinite(data.op) || data.ip < 0 || data.op <= data.ip || data.op - data.ip > 1_000_000)
    throw new Error(`Lottie frame range must be finite, increasing, and bounded: ${source}`);
  if (!Number.isFinite(data.w) || !Number.isFinite(data.h) || data.w <= 0 || data.h <= 0 || data.w > 8192 || data.h > 8192)
    throw new Error(`Lottie dimensions must be finite and within 1–8192: ${source}`);
  if (!Array.isArray(data.layers))
    throw new Error(`Lottie source has no layers array: ${source}`);
  if (data.fonts != null)
    throw new Error(`Lottie font tables are unsupported; convert text to vector paths: ${source}`);
  for (const asset of Array.isArray(data.assets) ? data.assets : []) {
    if (asset && typeof asset === "object" && ("p" in asset || "u" in asset))
      throw new Error(`Lottie external image assets are unsupported; use vector-only JSON: ${source}`);
  }
  const stack: unknown[] = [data];
  let nodes = 0;
  while (stack.length) {
    const current = stack.pop();
    if (++nodes > 250_000)
      throw new Error(`Lottie JSON exceeds the structural complexity limit: ${source}`);
    if (Array.isArray(current)) {
      for (const child of current) stack.push(child);
      continue;
    }
    if (!current || typeof current !== "object") continue;
    if ((current as Record<string, unknown>).ty === 5)
      throw new Error(`Lottie text layers are unsupported; convert text to vector paths: ${source}`);
    for (const [key, child] of Object.entries(current)) {
      if (key === "__proto__" || key === "prototype" || key === "constructor")
        throw new Error(`Lottie JSON contains an unsafe object key: ${source}`);
      if (key === "x" && typeof child === "string" && child.trim())
        throw new Error(`Lottie expressions are unsupported for deterministic rendering: ${source}`);
      stack.push(child);
    }
  }
  return data;
}

function imageDataUrl(projectDir: string, source: string): string {
  const file = resolveProjectAsset(projectDir, source);
  const ext = path.extname(file).toLowerCase();
  const mime =
    ext === ".png" ? "image/png"
    : ext === ".webp" ? "image/webp"
    : ext === ".svg" ? "image/svg+xml"
    : "image/jpeg";
  return `data:${mime};base64,${readFileSync(file).toString("base64")}`;
}

const FONT_FILES: Record<string, { dir: string; file: string; weights: number[] }> = {
  Inter: { dir: "inter", file: "inter-latin-{w}-normal.woff2", weights: [400, 500, 600] },
  "Space Grotesk": { dir: "space-grotesk", file: "space-grotesk-latin-{w}-normal.woff2", weights: [400, 500, 700] },
  "Instrument Serif": { dir: "instrument-serif", file: "instrument-serif-latin-{w}-normal.woff2", weights: [400] },
  "JetBrains Mono": { dir: "jetbrains-mono", file: "jetbrains-mono-latin-{w}-normal.woff2", weights: [400, 500] },
};

function fontFaces(style: StyleT, projectDir: string): string {
  const families = [style.fonts.display, style.fonts.text, style.fonts.mono];
  const seen = new Set<string>();
  let css = "";
  for (const fam of families) {
    if (seen.has(fam)) continue;
    seen.add(fam);
    const bundled = FONT_FILES[fam];
    if (bundled) {
      for (const weight of bundled.weights) {
        const file = path.join(runtimeAssets, "fonts", bundled.dir, bundled.file.replace("{w}", String(weight)));
        const b64 = readFileSync(file).toString("base64");
        css += `@font-face{font-family:'${fam}';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}\n`;
      }
      continue;
    }
    const faces = style.fontAssets.filter((face) => face.family === fam).sort((a, b) => a.weight - b.weight);
    if (!faces.length) throw new Error(`No declared font asset for family "${fam}"`);
    for (const face of faces) {
      const file = resolveProjectAsset(projectDir, face.src);
      const bytes = readFileSync(file);
      if (bytes.subarray(0, 4).toString("ascii") !== "wOF2") throw new Error(`Custom font is not WOFF2 data: ${face.src}`);
      css += `@font-face{font-family:'${fam}';font-style:normal;font-weight:${face.weight};src:url(data:font/woff2;base64,${bytes.toString("base64")}) format('woff2');}\n`;
    }
  }
  return css;
}

// ── Timing resolution ──────────────────────────────────────────────────────
export interface ResolvedAnim {
  anim: AnimationT;
  startMs: number; // relative to scene start
  durationMs: number;
  ease: string;
}

/** ADR-0011/0013: onBeat needs absolute scene start + beat grid; frame tracks
 *  need FPS. Callers that have them (compiler, gates) pass ctx. */
export function resolveSceneTimeline(
  scene: SceneT,
  ctx?: { sceneStartMs: number; beats?: number[]; fps?: number; narrationWordStarts?: ReadonlyMap<string, number> },
): ResolvedAnim[] {
  const byId = new Map<string, ResolvedAnim>();
  const out: ResolvedAnim[] = [];
  for (const anim of scene.choreography) {
    const preset = PRESETS[anim.preset as PresetName];
    const exactFrames = anim.preset === "keyframe-track" ? anim.keyframes : anim.preset === "three-keyframe-track" ? anim.threeKeyframes : undefined;
    const durationMs = exactFrames?.length
      ? (exactFrames[exactFrames.length - 1].frame / (ctx?.fps ?? 30)) * 1000
      : anim.override?.durationMs ?? DURATIONS[(anim.duration ?? preset.defaultDuration) as DurationToken];
    const ease =
      anim.override?.gsapEase ??
      EASINGS[(anim.easing ?? preset.defaultEasing) as EasingToken];
    let base = 0;
    if (anim.at.onNarrationWord != null) {
      const absolute = ctx?.narrationWordStarts?.get(anim.at.onNarrationWord);
      if (absolute == null)
        throw new Error(`Scene "${scene.id}": animation "${anim.id}" cites unknown narration word "${anim.at.onNarrationWord}"`);
      base = absolute - (ctx?.sceneStartMs ?? 0);
      if (base < 0 || base >= scene.durationMs)
        throw new Error(`Scene "${scene.id}": narration word "${anim.at.onNarrationWord}" occurs outside this scene`);
    } else if (anim.at.onBeat != null) {
      const beats = ctx?.beats;
      if (!beats?.length) throw new Error(`Scene "${scene.id}": animation "${anim.id}" uses at.onBeat but audio.music.beats is not declared (run \`chitra analyze-audio\`)`);
      if (anim.at.onBeat >= beats.length) throw new Error(`Scene "${scene.id}": animation "${anim.id}" onBeat ${anim.at.onBeat} exceeds ${beats.length} detected beats`);
      base = Math.max(0, beats[anim.at.onBeat] - (ctx?.sceneStartMs ?? 0));
    } else if (anim.at.after !== "scene-start") {
      const dep = byId.get(anim.at.after);
      if (!dep) throw new Error(`Scene "${scene.id}": animation "${anim.id}" waits on unknown animation "${anim.at.after}"`);
      base = dep.startMs + dep.durationMs;
    }
    const resolved: ResolvedAnim = { anim, startMs: base + anim.at.offsetMs, durationMs, ease };
    byId.set(anim.id, resolved);
    out.push(resolved);
  }
  return out;
}

export function totalDurationMs(score: ScoreT): number {
  return score.scenes.reduce((s, sc) => s + sc.durationMs, 0);
}

// ── Rendering helpers ──────────────────────────────────────────────────────
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Palette = ScoreT["style"]["palette"];

function colorOf(palette: Palette, key: string): string {
  const map: Record<string, string> = {
    bg: palette.bg,
    surface: palette.surface,
    primary: palette.primary,
    accent: palette.accent,
    text: palette.text,
    "text-dim": palette.textDim,
    textDim: palette.textDim,
    "on-media": palette.onMedia,
  };
  return map[key] ?? palette.text;
}

const ANCHOR_DEFAULT_XY: Record<string, [number, number]> = {
  center: [50, 50],
  "top-left": [8, 8],
  top: [50, 8],
  "top-right": [92, 8],
  left: [8, 50],
  right: [92, 50],
  "bottom-left": [8, 88],
  bottom: [50, 88],
  "bottom-right": [92, 88],
};

/**
 * Anchor positioning. Right/bottom anchors MUST use `right`/`bottom` offsets:
 * an absolutely-positioned box computes shrink-to-fit width from its `left`
 * offset to the container edge BEFORE transforms, so `left + translateX(-100%)`
 * squeezes right-anchored text into the right margin (caught by the critique
 * loop on the first score to use anchor:right).
 */
function posStyle(el: { position: { anchor: string; x?: number; y?: number } }): string {
  const a = el.position.anchor;
  const [dx, dy] = ANCHOR_DEFAULT_XY[a];
  const x = el.position.x ?? dx;
  const y = el.position.y ?? dy;
  const xPart = a.includes("right") ? `right:${(100 - x).toFixed(3)}%;` : `left:${x}%;`;
  const yPart = a.includes("bottom") ? `bottom:${(100 - y).toFixed(3)}%;` : `top:${y}%;`;
  const tx = a.includes("left") || a.includes("right") ? "0" : "-50%";
  const ty = a.includes("top") || a.includes("bottom") ? "0" : "-50%";
  return `${xPart}${yPart}transform:translate(${tx},${ty});`;
}

function compositingStyle(el: ElementT, scale: number, projectDir: string): string {
  // Internal tests and library callers may construct an already-typed Score
  // without reparsing defaults. Preserve the pre-0042 visual identity.
  const c = el.compositing ?? {
    opacity: 1,
    blendMode: "normal" as const,
    isolation: false,
    filters: [],
  };
  const filters = c.filters.map((filter) => {
    switch (filter.kind) {
      case "blur": return `blur(${(filter.px * scale).toFixed(3)}px)`;
      case "brightness": return `brightness(${filter.amount})`;
      case "contrast": return `contrast(${filter.amount})`;
      case "saturate": return `saturate(${filter.amount})`;
      case "hue-rotate": return `hue-rotate(${filter.deg}deg)`;
      case "grayscale": return `grayscale(${filter.amount})`;
      case "sepia": return `sepia(${filter.amount})`;
    }
  });
  const parts = [
    `opacity:${c.opacity}`,
    `mix-blend-mode:${c.blendMode}`,
    c.isolation ? "isolation:isolate" : "",
    filters.length ? `filter:${filters.join(" ")}` : "",
  ];
  if (c.clip) {
    let value: string;
    switch (c.clip.kind) {
      case "inset":
        value = `inset(${c.clip.top}% ${c.clip.right}% ${c.clip.bottom}% ${c.clip.left}% round ${c.clip.radius}%)`;
        break;
      case "circle":
        value = `circle(${c.clip.radius}% at ${c.clip.x}% ${c.clip.y}%)`;
        break;
      case "ellipse":
        value = `ellipse(${c.clip.radiusX}% ${c.clip.radiusY}% at ${c.clip.x}% ${c.clip.y}%)`;
        break;
      case "polygon":
        value = `polygon(${c.clip.points.map((point) => `${point.x}% ${point.y}%`).join(",")})`;
        break;
    }
    parts.push(`clip-path:${value}`);
  }
  if (c.matte) {
    let image: string;
    let size = "100% 100%";
    let position = "50% 50%";
    let mode = "alpha";
    if (c.matte.kind === "asset") {
      // Inlining makes matte readiness part of compilation rather than browser
      // I/O. This keeps first capture deterministic and makes the compiled page
      // genuinely self-contained.
      image = `url('${imageDataUrl(projectDir, c.matte.src)}')`;
      size = c.matte.fit === "stretch" ? "100% 100%" : c.matte.fit;
      position = `${c.matte.positionX}% ${c.matte.positionY}%`;
      mode = c.matte.mode;
    } else {
      const stops = c.matte.stops
        .map((stop) => `rgba(0,0,0,${stop.opacity}) ${(stop.offset * 100).toFixed(3)}%`)
        .join(",");
      image = c.matte.kind === "linear-gradient"
        ? `linear-gradient(${c.matte.angleDeg}deg,${stops})`
        : `radial-gradient(circle at ${c.matte.x}% ${c.matte.y}%,${stops})`;
    }
    parts.push(
      `mask-image:${image}`,
      `-webkit-mask-image:${image}`,
      `mask-mode:${mode}`,
      `mask-size:${size}`,
      `-webkit-mask-size:${size}`,
      `mask-position:${position}`,
      `-webkit-mask-position:${position}`,
      "mask-repeat:no-repeat",
      "-webkit-mask-repeat:no-repeat",
    );
  }
  return `${parts.filter(Boolean).join(";")};`;
}

function formatStat(value: number, format: string, decimals: number): string {
  switch (format) {
    case "percent":
      return `${value.toFixed(decimals)}%`;
    case "compact":
      return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: decimals }).format(value);
    case "currency-usd":
      return Intl.NumberFormat("en", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: decimals }).format(value);
    default:
      return Intl.NumberFormat("en", { maximumFractionDigits: decimals }).format(value);
  }
}

/** ADR-0008: whitelist-style sanitizer for figure fragments. Removes script,
 *  event handlers, javascript: URLs, and external references — determinism and
 *  safety over expressiveness. The fragment keeps full HTML/CSS otherwise. */
export function sanitizeFragment(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<(iframe|object|embed|link|meta|base|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(iframe|object|embed|link|meta|base|form)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(src|href|xlink:href)\s*=\s*("|')(?:https?:|\/\/)[^"']*\2/gi, '$1=$2$2')
    .replace(/url\(\s*("|')?(?:https?:|\/\/)[^)]*\)/gi, "none")
    .replace(/javascript:/gi, "");
}

/** The whole film compiles to ONE page (all scenes present, toggled by the seek
 *  clock), so a fragment used more than once puts duplicate element ids in the
 *  document. SVG references (`url(#glow)`, `xlink:href="#clip"`) resolve to the
 *  FIRST match document-wide, so the 2nd+ instance of a figure silently loses
 *  its gradients/clips/filters. Namespace exactly the ids a fragment references
 *  internally, per instance — leaving choreography-targeted ids untouched so
 *  `figureId/innerId` still resolves. */
export function namespaceFragmentIds(html: string, prefix: string): string {
  const referenced = new Set<string>();
  const refRe = /(?:url\(\s*#|xlink:href\s*=\s*["']#|(?<![a-z])href\s*=\s*["']#)([A-Za-z][\w-]*)/g;
  for (let m; (m = refRe.exec(html)); ) referenced.add(m[1]);
  if (referenced.size === 0) return html;
  let out = html;
  for (const rawId of referenced) {
    const id = rawId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const ns = `${prefix}-${rawId}`;
    out = out
      .replace(new RegExp(`id\\s*=\\s*("|')${id}\\1`, "g"), `id=$1${ns}$1`)
      .replace(new RegExp(`url\\(\\s*#${id}\\s*\\)`, "g"), `url(#${ns})`)
      .replace(new RegExp(`((?:xlink:)?href)\\s*=\\s*("|')#${id}\\2`, "g"), `$1=$2#${ns}$2`);
  }
  return out;
}

function figureAssetReferences(html: string): string[] {
  if (/\bsrcset\s*=/i.test(html) || /@import\b/i.test(html) || /image-set\s*\(/i.test(html))
    throw new Error("figure srcset, CSS @import, and image-set assets are unsupported; use one declared src or url() dependency");
  const references = new Set<string>();
  const add = (raw: string) => {
    const value = raw.trim();
    if (!value || value.startsWith("#")) return;
    if (/^(?:data:|blob:|file:)/i.test(value)) throw new Error(`figure inline or file URL assets are forbidden: ${value.slice(0, 80)}`);
    references.add(value);
  };
  for (const match of html.matchAll(/(?:src|href|poster|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) add(match[1] ?? match[2] ?? "");
  for (const match of html.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi)) add(match[1] ?? match[2] ?? match[3] ?? "");
  return [...references].sort();
}

function assertUniqueFigureIds(html: string, figureId: string): void {
  const seen = new Set<string>();
  for (const match of html.matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/gi)) {
    const value = match[1] ?? match[2] ?? match[3];
    if (value.includes("&"))
      throw new Error(`figure ${figureId} contains an encoded inner id; use a literal unique id`);
    if (seen.has(value)) throw new Error(`figure ${figureId} contains duplicate inner id: ${value}`);
    seen.add(value);
  }
}

/** ADR-0009: deterministic per-formation dot coordinates in element-box percent
 *  (0..100 within the particle element's own box). Pure math → identical every
 *  render. `n` is fixed per element (max of grid cols*rows and count) so a morph
 *  never adds or drops dots. */
type Dot = { x: number; y: number; size?: number; opacity?: number };
function formationDots(el: { formation: string; cols: number; rows: number; count: number; radius: number; seed: number; points?: Dot[] }, formation: string, n: number, boxWpct: number, boxHpct: number, customPoints?: Dot[]): Dot[] {
  const dots: Dot[] = [];
  if (formation === "custom") {
    return (customPoints ?? el.points ?? []).map((point) => ({ ...point }));
  } else if (formation === "grid") {
    const cols = el.cols, rows = el.rows;
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols) % rows;
      dots.push({ x: cols === 1 ? 50 : 12 + (c / (cols - 1)) * 76, y: rows === 1 ? 50 : 12 + (r / (rows - 1)) * 76 });
    }
  } else if (formation === "ring") {
    // radius expressed in element-box percent (relative to the smaller axis)
    const rr = Math.min(boxWpct, boxHpct) === 0 ? el.radius : (el.radius / Math.max(boxWpct, 1)) * 100;
    const rpct = Math.min(42, rr);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      dots.push({ x: 50 + Math.cos(a) * rpct, y: 50 + Math.sin(a) * rpct });
    }
  } else {
    // scatter: seeded LCG, deterministic
    let s = (el.seed * 2654435761) >>> 0;
    const rnd = () => ((s = (1664525 * s + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) dots.push({ x: 8 + rnd() * 84, y: 8 + rnd() * 84 });
  }
  return dots;
}

/** Cursor pointer SVG — theme-aware fill, macOS-weight silhouette. */
function cursorSvg(variant: string, sizePx: number): string {
  const arrow = `<path d="M5 3 L5 21 L9.6 16.6 L12.4 23 L15.2 21.8 L12.4 15.4 L19 15.4 Z" fill="#fff" stroke="#1a1a1a" stroke-width="1.4" stroke-linejoin="round"/>`;
  const hand = `<path d="M9 11 V5.5 a1.5 1.5 0 0 1 3 0 V10 m0-2.5 a1.5 1.5 0 0 1 3 0 V10 m0-1 a1.5 1.5 0 0 1 3 0 V11 m0 0 a1.5 1.5 0 0 1 3 0 v4 c0 4-2.5 7-6.5 7 h-1 c-2.5 0-4-1-5.2-3 L6 15.5 a1.6 1.6 0 0 1 2.6-1.8 L9 14.5 Z" fill="#fff" stroke="#1a1a1a" stroke-width="1.4" stroke-linejoin="round"/>`;
  return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 24 24" style="filter:drop-shadow(0 2px 6px rgba(0,0,0,0.35));display:block;">${variant === "hand" ? hand : arrow}</svg>`;
}

function renderElement(
  el: ElementT,
  score: ScoreT,
  scale: number,
  sceneId: string,
  projectDir: string,
  viewport: { width: number; height: number },
): string {
  const p = score.style.palette;
  const paintOpacity = el.type === "shape" ? el.opacity : 1;
  const wrap = (inner: string, extra = "") =>
    `<div class="pos" style="${posStyle(el as never)}${extra}"><div class="el" id="${sceneId}--${el.id}" data-chitra-role="${el.role}" data-chitra-paint-opacity="${paintOpacity}"><div class="comp" style="${compositingStyle(el, scale, projectDir)}">${inner}</div></div></div>`;

  switch (el.type) {
    case "text": {
      const sizePx = Math.round((el.treatment?.sizePx1080 ?? TYPE_SCALE[el.textRole as keyof typeof TYPE_SCALE]) * scale);
      const display = el.textRole === "display" || el.textRole === "headline" || el.textRole === "title";
      const fam = display
        ? score.style.fonts.display
        : score.style.fonts.text;
      const weight = el.treatment?.weight ?? (el.textRole === "kicker" ? 600 : display ? score.style.displayWeight : score.style.textWeight);
      const tracking = `${el.treatment?.trackingEm ?? (el.textRole === "kicker" ? 0.14 : el.textRole === "display" || el.textRole === "headline" ? score.style.trackingDisplay : 0)}em`;
      const textCase = el.treatment?.case ?? (el.textRole === "kicker" ? "upper" : "preserve");
      const transform = textCase === "upper" ? "text-transform:uppercase;" : textCase === "lower" ? "text-transform:lowercase;" : "";
      const maxW = el.maxWidth ? `max-width:${el.maxWidth * (viewport.width / 100)}px;` : "";
      const lh = el.treatment?.lineHeight ?? (el.textRole === "body" || el.textRole === "caption" ? 1.5 : 1.08);
      const wrapStyle = el.treatment?.wrap === "balance" ? "text-wrap:balance;" : el.treatment?.wrap === "nowrap" ? "white-space:nowrap;" : "white-space:pre-wrap;";
      // ADR-0008 type-in: split into char spans + caret when targeted by the preset
      const scene = score.scenes.find((s) => s.id === sceneId);
      const typed = scene?.choreography.some((a) => a.preset === "type-in" && a.target === el.id);
      if (typed) {
        const chars = [...el.content]
          .map((c) => `<span class="ch" style="display:inline-block;max-width:0;overflow:hidden;white-space:pre;vertical-align:top;">${c === " " ? "&nbsp;" : esc(c)}</span>`)
          .join("");
        const caretH = Math.round(sizePx * 0.9);
        return wrap(
          `<div class="txt" data-text-role="${el.textRole}" style="font-family:'${fam}';font-weight:${weight};font-size:${sizePx}px;letter-spacing:${tracking};${transform}color:${colorOf(p, el.color)};text-align:${el.align};line-height:${lh};${maxW}${wrapStyle}">${chars}<span class="caret" style="height:${caretH}px;background:${colorOf(p, el.color)};"></span></div>`
        );
      }
      return wrap(
        `<div class="txt" data-text-role="${el.textRole}" style="font-family:'${fam}';font-weight:${weight};font-size:${sizePx}px;letter-spacing:${tracking};${transform}color:${colorOf(p, el.color)};text-align:${el.align};line-height:${lh};${maxW}${wrapStyle}">${esc(el.content)}</div>`
      );
    }
    case "shape": {
      const w = (el.width * viewport.width) / 100;
      const h = el.shape === "line" ? Math.max(2, 2 * scale) : (el.height * viewport.height) / 100;
      const r = el.shape === "circle" ? "50%" : `${(el.radius * Math.min(viewport.width, viewport.height)) / 100}px`;
      const bgStyle =
        el.shape === "gradient-field"
          ? // centered ellipse fading fully inside the box — off-center ellipses
            // paint hard rectangle edges that read as compositing seams
            `background:radial-gradient(ellipse at 50% 50%, ${colorOf(p, el.color)} 0%, transparent 68%);`
          : `background:${colorOf(p, el.color)};`;
      return wrap(`<div style="width:${w}px;height:${h}px;border-radius:${r};${bgStyle}opacity:${el.opacity};"></div>`);
    }
    case "image": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const r = `${(el.radius * Math.min(viewport.width, viewport.height)) / 100}px`;
      const scrim = el.scrim > 0 ? `<div style="position:absolute;inset:0;background:rgba(0,0,0,${el.scrim});border-radius:${r};"></div>` : "";
      return wrap(
        `<div style="position:relative;width:${w}px;height:${h}px;border-radius:${r};overflow:hidden;"><img src="${esc(el.src)}" style="width:100%;height:100%;object-fit:${el.fit};display:block;"/>${scrim}</div>`
      );
    }
    case "video": {
      // ADR-0007: rendered as a per-frame image swap. The renderer pre-extracts
      // the clip to JPEGs (deterministic; headless <video> seeking is not) and
      // injects the frame directory via __chitra.setMedia; the seek runtime
      // swaps src and awaits decode before any capture.
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const r = `${(el.radius * Math.min(viewport.width, viewport.height)) / 100}px`;
      const scrim = el.scrim > 0 ? `<div style="position:absolute;inset:0;background:rgba(0,0,0,${el.scrim});border-radius:${r};"></div>` : "";
      return wrap(
        `<div style="position:relative;width:${w}px;height:${h}px;border-radius:${r};overflow:hidden;background:#000;"><img class="chitra-vid" data-vid="${esc(sceneId)}--${esc(el.id)}" style="width:100%;height:100%;object-fit:${el.fit};display:block;"/>${scrim}</div>`
      );
    }
    case "lottie": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      return wrap(
        `<div class="lottie" data-lottie="${esc(sceneId)}--${esc(el.id)}" style="width:${w}px;height:${h}px;overflow:hidden;"></div>`
      );
    }
    case "figure": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const r = `${(el.radius * Math.min(viewport.width, viewport.height)) / 100}px`;
      const file = resolveProjectAsset(projectDir, el.src);
      const fragment = namespaceFragmentIds(sanitizeFragment(readFileSync(file, "utf8")), `${sceneId}-${el.id}`);
      assertUniqueFigureIds(fragment, el.id);
      const declared = new Set(el.assets.map((asset) => asset.src));
      for (const reference of figureAssetReferences(fragment))
        if (!declared.has(reference)) throw new Error(`figure ${el.id} references undeclared asset: ${reference}`);
      for (const asset of el.assets) resolveProjectAsset(projectDir, asset.src);
      const shadow = el.shadow ? `box-shadow:0 ${18 * scale}px ${60 * scale}px rgba(0,0,0,0.45);` : "";
      // Token bridge: fragments style themselves ONLY through these variables.
      const vars =
        `--bg:${p.bg};--surface:${p.surface};--primary:${p.primary};--accent:${p.accent};` +
        `--text:${p.text};--text-dim:${p.textDim};--on-media:${p.onMedia};` +
        `--font-display:'${score.style.fonts.display}';--font-text:'${score.style.fonts.text}';--font-mono:'${score.style.fonts.mono}';`;
      return wrap(
        `<div class="figure" data-chitra-scene="${esc(sceneId)}" data-chitra-figure="${esc(el.id)}" style="position:relative;width:${w}px;height:${h}px;border-radius:${r};overflow:hidden;${shadow}${vars}">${fragment}</div>`
      );
    }
    case "particles": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const n = el.formation === "grid" ? el.cols * el.rows : el.formation === "custom" ? el.points!.length : el.count;
      const dots = formationDots(el, el.formation, n, el.width, el.height);
      const col = colorOf(p, el.color);
      // Seeded phase per dot for the shimmer — deterministic twinkle.
      let s = ((el.seed + 7) * 2654435761) >>> 0;
      const rnd = () => ((s = (1664525 * s + 1013904223) >>> 0) / 4294967296);
      const dotDivs = dots
        .map((d, i) => {
          // Preserve legacy rounding when size is absent; clamp authored
          // appearance so the schema's minimum cannot disappear at small output.
          const ds = d.size == null
            ? Math.round(el.dotSize * scale)
            : Math.max(1, Math.round(el.dotSize * scale * d.size));
          const opacity = d.opacity == null ? "" : `opacity:${d.opacity.toFixed(3)};`;
          return `<div class="pdot" data-phase="${rnd().toFixed(4)}" style="left:${d.x.toFixed(3)}%;top:${d.y.toFixed(3)}%;width:${ds}px;height:${ds}px;margin-left:${-ds / 2}px;margin-top:${-ds / 2}px;background:${col};${opacity}box-shadow:0 0 ${(ds * el.glow).toFixed(1)}px ${col};" data-i="${i}"></div>`;
        })
        .join("");
      return wrap(`<div class="pfield" style="position:relative;width:${w}px;height:${h}px;">${dotDivs}</div>`);
    }
    case "scene3d": {
      const w = Math.round((el.width * viewport.width) / 100);
      const h = Math.round((el.height * viewport.height) / 100);
      // Canvas is driven by the inlined Three runtime via data-3d = scene--id.
      return wrap(
        `<canvas class="scene3d" data-3d="${esc(sceneId)}--${esc(el.id)}" width="${w}" height="${h}" style="width:${w}px;height:${h}px;display:block;"></canvas>`
      );
    }
    case "cursor": {
      const sizePx = Math.round(28 * scale * el.scale);
      // Cursor coordinates mean the pointer TIP (the OS hot-spot), not the box
      // center — the arrow's tip sits at ~21%,12.5% of its viewBox, so the
      // wrapper translate overrides the anchor transform to pin it there.
      return wrap(
        `<div style="position:relative;">${cursorSvg(el.variant, sizePx)}<div class="click-ring" style="width:${sizePx * 1.6}px;height:${sizePx * 1.6}px;left:${-sizePx * 0.22}px;top:${-sizePx * 0.22}px;"></div></div>`,
        "z-index:90;transform:translate(-21%,-12.5%);"
      );
    }
    case "stat": {
      const sizePx = Math.round(TYPE_SCALE.display * scale);
      const labelPx = Math.round(TYPE_SCALE.kicker * scale);
      const label = el.label
        ? `<div class="txt" data-text-role="kicker" style="font-family:'${score.style.fonts.text}';font-weight:600;font-size:${labelPx}px;letter-spacing:0.14em;text-transform:uppercase;color:${p.textDim};margin-top:${12 * scale}px;text-align:center;">${esc(el.label)}</div>`
        : "";
      return wrap(
        `<div class="stat-num txt" data-text-role="display" data-value="${el.value}" data-format="${el.format}" data-decimals="${el.decimals}" style="font-family:'${score.style.fonts.display}';font-weight:${score.style.displayWeight};font-size:${sizePx}px;letter-spacing:${score.style.trackingDisplay}em;color:${colorOf(p, el.color)};text-align:center;font-variant-numeric:tabular-nums;">${formatStat(el.value, el.format, el.decimals)}</div>${label}`
      );
    }
    case "chart-bar": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const max = Math.max(...el.series.map((s) => s.value));
      const n = el.series.length;
      const gap = w * 0.04;
      const barW = (w - gap * (n - 1)) / n;
      const labelPx = Math.round(TYPE_SCALE.caption * scale * 0.9);
      const labelH = labelPx * 1.8;
      const plotH = h - labelH;
      let bars = "";
      el.series.forEach((s, i) => {
        const bh = (s.value / max) * plotH;
        const x = i * (barW + gap);
        // non-highlight bars: dim but legible on both bg and surface backgrounds
        const fill = i === el.highlight ? p.accent : p.textDim;
        const fillOpacity = i === el.highlight ? "1" : "0.28";
        bars += `<g><rect class="bar" id="${sceneId}--${el.id}-bar-${i}" x="${x.toFixed(2)}" y="${(plotH - bh).toFixed(2)}" width="${barW.toFixed(2)}" height="${bh.toFixed(2)}" rx="${Math.min(6, barW / 6).toFixed(2)}" fill="${fill}" fill-opacity="${fillOpacity}" style="transform-origin:${(x + barW / 2).toFixed(2)}px ${plotH.toFixed(2)}px;"/><text x="${(x + barW / 2).toFixed(2)}" y="${(plotH + labelPx * 1.3).toFixed(2)}" text-anchor="middle" font-family="${score.style.fonts.text}" font-weight="${score.style.textWeight}" font-size="${labelPx}" fill="${p.textDim}">${esc(s.label)}</text></g>`;
      });
      return wrap(`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bars}</svg>`);
    }
    case "shader": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const r = `${(el.radius * Math.min(viewport.width, viewport.height)) / 100}px`;
      return wrap(
        `<canvas class="chitra-shader" data-shader="${esc(sceneId)}--${esc(el.id)}" width="${Math.max(1, Math.round(w))}" height="${Math.max(1, Math.round(h))}" style="width:${w}px;height:${h}px;border-radius:${r};display:block;"></canvas>`
      );
    }
    case "canvas": {
      const w = (el.width * viewport.width) / 100;
      const h = (el.height * viewport.height) / 100;
      const r = `${(el.radius * Math.min(viewport.width, viewport.height)) / 100}px`;
      return wrap(
        `<canvas class="chitra-canvas2d" data-canvas="${esc(sceneId)}--${esc(el.id)}" width="${Math.max(2, Math.round(w * 2))}" height="${Math.max(2, Math.round(h * 2))}" style="width:${w}px;height:${h}px;border-radius:${r};display:block;"></canvas>`
      );
    }
    case "group":
      throw new Error(`Group "${el.id}" must be rendered through its scene composition`);
  }
}

/** ADR-0021/0042: render reference-addressed local compositions recursively. */
function renderSceneElements(elements: ElementT[], score: ScoreT, scale: number, sceneId: string, projectDir: string): string {
  const byId = new Map(elements.map((element) => [element.id, element]));
  if (byId.size !== elements.length)
    throw new Error(`Scene "${sceneId}": duplicate element IDs are not compilable`);
  const owner = new Map<string, string>();
  for (const group of elements.filter((element) => element.type === "group")) {
    for (const childId of group.children) {
      const child = byId.get(childId);
      if (!child) throw new Error(`Scene "${sceneId}": group "${group.id}" references missing child "${childId}"`);
      const prior = owner.get(childId);
      if (prior) throw new Error(`Scene "${sceneId}": element "${childId}" belongs to both groups "${prior}" and "${group.id}"`);
      owner.set(childId, group.id);
    }
  }
  const validateGroup = (groupId: string, ancestry: string[]): void => {
    if (ancestry.includes(groupId))
      throw new Error(`Scene "${sceneId}": composition cycle ${[...ancestry, groupId].join(" -> ")}`);
    if (ancestry.length >= 8)
      throw new Error(`Scene "${sceneId}": composition depth exceeds 8 at "${groupId}"`);
    const group = byId.get(groupId);
    if (group?.type !== "group") return;
    const next = [...ancestry, groupId];
    for (const childId of group.children)
      if (byId.get(childId)?.type === "group") validateGroup(childId, next);
  };
  for (const element of elements)
    if (element.type === "group") validateGroup(element.id, []);
  const renderNode = (
    element: ElementT,
    viewport: { width: number; height: number },
    ancestry: string[],
  ): string => {
    if (element.type !== "group")
      return renderElement(element, score, scale, sceneId, projectDir, viewport);
    if (ancestry.includes(element.id))
      throw new Error(`Scene "${sceneId}": composition cycle ${[...ancestry, element.id].join(" -> ")}`);
    if (ancestry.length >= 8)
      throw new Error(`Scene "${sceneId}": composition depth exceeds 8 at "${element.id}"`);
    const width = (element.width * viewport.width) / 100;
    const height = (element.height * viewport.height) / 100;
    const nextAncestry = [...ancestry, element.id];
    const layout = element.layout;
    const unit = Math.min(width, height) / 100;
    const cross = (value: "start" | "center" | "end" | "stretch") =>
      value === "start" ? "flex-start" : value === "end" ? "flex-end" : value;
    const main = (value: "start" | "center" | "end" | "space-between") =>
      value === "start" ? "flex-start" : value === "end" ? "flex-end" : value;
    const childViewport = (index: number) => {
      if (layout.kind === "grid") {
        const rows = Math.ceil(element.children.length / layout.columns);
        const pad = layout.padding * unit;
        return {
          width: Math.max(0, (width - 2 * pad - (layout.columns - 1) * layout.columnGap * unit) / layout.columns),
          height: Math.max(0, (height - 2 * pad - (rows - 1) * layout.rowGap * unit) / rows),
        };
      }
      if (layout.kind === "stack" && layout.itemSizing === "equal") {
        const pad = layout.padding * unit;
        const gaps = (element.children.length - 1) * layout.gap * unit;
        const main = Math.max(0, ((layout.axis === "horizontal" ? width : height) - 2 * pad - gaps) / element.children.length);
        return layout.axis === "horizontal"
          ? { width: main, height: Math.max(0, height - 2 * pad) }
          : { width: Math.max(0, width - 2 * pad), height: main };
      }
      void index;
      return { width, height };
    };
    const children = element.children
      .map((childId, index) => {
        const child = renderNode(byId.get(childId)!, childViewport(index), nextAncestry);
        if (layout.kind !== "stack" || layout.itemSizing !== "equal") return child;
        const cellStyle = `flex:1 1 0;min-width:0;min-height:0;${layout.axis === "horizontal" ? "height:100%;" : "width:100%;"}display:flex;flex-direction:${layout.axis === "horizontal" ? "row" : "column"};align-items:${cross(layout.align)};`;
        return `<div class="layout-cell" style="${cellStyle}">${child}</div>`;
      })
      .join("\n");
    const style = [
      `position:relative;width:${width}px;height:${height}px`,
    ].join(";");
    const layoutStyle = layout.kind === "free" ? ""
      : layout.kind === "stack"
        ? `display:flex;flex-direction:${layout.axis === "horizontal" ? "row" : "column"};gap:${layout.gap * unit}px;padding:${layout.padding * unit}px;align-items:${cross(layout.align)};justify-content:${main(layout.justify)};`
        : `display:grid;grid-template-columns:repeat(${layout.columns},minmax(0,1fr));column-gap:${layout.columnGap * unit}px;row-gap:${layout.rowGap * unit}px;padding:${layout.padding * unit}px;align-items:${cross(layout.align)};justify-items:${cross(layout.justify)};`;
    const compStyle = [
      "position:absolute;inset:0",
      `overflow:${element.overflow}`,
      layoutStyle,
      compositingStyle(element, scale, projectDir),
    ].join(";");
    const layoutClass = layout.kind === "free" ? "" : " layout-managed";
    return `<div class="pos" style="${posStyle(element)}"><div class="el group" id="${sceneId}--${element.id}" data-chitra-role="${element.role}" style="${style}"><div class="comp${layoutClass}" style="${compStyle}">${children}</div></div></div>`;
  };
  const stage = { width: score.meta.width, height: score.meta.height };
  return elements
    .filter((element) => !owner.has(element.id))
    .map((element) => renderNode(element, stage, []))
    .join("\n");
}

// ── Choreography → GSAP tween specs (serialized into the page) ────────────
interface TweenSpec {
  targets: string; // CSS selector
  vars: Record<string, unknown>;
  from?: Record<string, unknown>;
  atMs: number; // absolute time on master timeline
  durationMs: number;
  ease: string;
  stagger?: { each: number; from: string };
  kind: string;
}

const TRANSFORM_ORIGINS: Record<string, string> = {
  center: "50% 50%",
  "top-left": "0% 0%",
  top: "50% 0%",
  "top-right": "100% 0%",
  left: "0% 50%",
  right: "100% 50%",
  "bottom-left": "0% 100%",
  bottom: "50% 100%",
  "bottom-right": "100% 100%",
};

function presetTweens(
  r: ResolvedAnim,
  scene: SceneT,
  sceneStartMs: number,
  score: ScoreT
): TweenSpec[] {
  const { anim, startMs, durationMs, ease } = r;
  const scale = Math.min(score.meta.width, score.meta.height) / 1080;
  const dist = (anim.distance ?? 4) * (score.meta.height / 100);
  const dir = anim.direction ?? "up";
  const dx = dir === "left" ? -dist : dir === "right" ? dist : 0;
  const dy = dir === "up" ? dist : dir === "down" ? -dist : 0; // enters travel opposite
  const isChart = scene.elements.some((e) => e.id === anim.target && e.type === "chart-bar");
  const sel = isChart
    ? `#${scene.id}--${anim.target} .bar`
    : anim.target.includes("/")
      ? `#${scene.id}--${anim.target.split("/")[0]} #${anim.target.split("/")[1]}` // figure internals (ADR-0008)
      : anim.target.endsWith("*")
        ? `[id^="${scene.id}--${anim.target.slice(0, -1)}"].el, [id^="${scene.id}--${anim.target.slice(0, -1)}"]`
        : `#${scene.id}--${anim.target}`;
  const at = sceneStartMs + startMs;
  const stg = anim.stagger ? { each: anim.stagger.eachMs / 1000, from: anim.stagger.from } : undefined;
  const base = { targets: sel, atMs: at, durationMs, ease, stagger: stg, kind: PRESETS[anim.preset as PresetName].kind };

  switch (anim.preset as PresetName) {
    case "fade-in":
      return [{ ...base, from: { autoAlpha: 0 }, vars: { autoAlpha: 1 } }];
    case "fade-up":
      return [{ ...base, from: { autoAlpha: 0, x: dx, y: dy }, vars: { autoAlpha: 1, x: 0, y: 0 } }];
    case "slide-in":
      return [{ ...base, from: { autoAlpha: 0, x: dx || -dist, y: dy }, vars: { autoAlpha: 1, x: 0, y: 0 } }];
    case "scale-settle":
      if (isChart)
        // bars grow from their baseline (transform-origin is set per bar)
        return [{ ...base, from: { scaleY: 0 }, vars: { scaleY: 1 } }];
      return [{ ...base, from: { autoAlpha: 0, scale: 0.9 }, vars: { autoAlpha: 1, scale: 1 } }];
    case "wipe-reveal":
      return [{ ...base, from: { clipPath: "inset(0% 100% 0% 0%)" }, vars: { clipPath: "inset(0% 0% 0% 0%)" } }];
    case "line-reveal":
      return [
        { ...base, from: { clipPath: "inset(0% 0% 100% 0%)", y: dist * 0.4 }, vars: { clipPath: "inset(0% 0% -10% 0%)", y: 0 } },
      ];
    case "blur-focus":
      return [{ ...base, from: { autoAlpha: 0, filter: `blur(${12 * scale}px)` }, vars: { autoAlpha: 1, filter: "blur(0px)" } }];
    case "count-up":
      return [{ ...base, vars: { __countUp: true } }];
    case "draw-line":
      return [{ ...base, from: { scaleX: 0, transformOrigin: "left center" }, vars: { scaleX: 1 } }];
    case "draw-stroke":
      return [{ ...base, vars: { __drawStroke: true } }];
    case "drift":
      return [{ ...base, from: { x: -dx || 0, y: -dy || 0 }, vars: { x: dx || 0, y: dy || 0 } }];
    case "scale-drift":
      return [{ ...base, from: { scale: 1 }, vars: { scale: 1.06 } }];
    case "cursor-move": {
      // Waypoints in stage units → px offsets from the cursor's authored position
      const cur = scene.elements.find((e) => e.id === anim.target);
      const bx = cur && "position" in cur ? (cur.position.x ?? 50) : 50;
      const by = cur && "position" in cur ? (cur.position.y ?? 50) : 50;
      const pts = (anim.waypoints ?? []).map((w) => ({
        x: ((w.x - bx) / 100) * score.meta.width,
        y: ((w.y - by) / 100) * score.meta.height,
      }));
      // One continuous gesture: easeEach none + overall ease, so the easing
      // spans the whole path — per-segment easing restarts read as abrupt
      // stop-and-go at every waypoint (a hand doesn't move like that).
      return [
        { ...base, vars: { keyframes: { x: pts.map((pt) => pt.x), y: pts.map((pt) => pt.y), easeEach: "none" } } },
      ];
    }
    case "cursor-click":
      return [
        { ...base, vars: { keyframes: [{ scale: 0.82 }, { scale: 1 }] } },
        {
          ...base,
          targets: `${sel} .click-ring`,
          from: { autoAlpha: 0.75, scale: 0.2 },
          vars: { autoAlpha: 0, scale: 1 },
        },
      ];
    case "type-in": {
      const target = scene.elements.find((e) => e.id === anim.target);
      const n = target && target.type === "text" ? Math.max([...target.content].length, 1) : 1;
      return [
        // chars appear discretely at a fixed cadence — typing, not fading
        { ...base, targets: `${sel} .ch`, from: { maxWidth: 0 }, vars: { maxWidth: "1.2em", duration: 0.001, ease: "none" }, stagger: { each: durationMs / n / 1000, from: "start" } },
        // caret: visible during the reveal, blinks, then exits
        { ...base, targets: `${sel} .caret`, from: { autoAlpha: 0 }, vars: { keyframes: [{ autoAlpha: 1 }, { autoAlpha: 1 }, { autoAlpha: 0.15 }, { autoAlpha: 1 }, { autoAlpha: 0.15 }, { autoAlpha: 1 }, { autoAlpha: 0 }] } },
      ];
    }
    case "pulse":
      return [{ ...base, vars: { keyframes: [{ scale: 0.94 }, { scale: 1 }] } }];
    case "particle-shimmer":
      // Per-dot opacity twinkle, phase-offset by data-phase. __shimmer marks it
      // for the runtime, which builds a looping tween per dot from data-phase.
      return [{ ...base, targets: `${sel} .pdot`, vars: { __shimmer: true } }];
    case "particle-form":
      // Radial assemble: dots fade+scale in, staggered center-out.
      return [{ ...base, targets: `${sel} .pdot`, from: { autoAlpha: 0, scale: 0.2 }, vars: { autoAlpha: 1, scale: 1 }, stagger: { each: 0.012, from: "center" } }];
    case "particle-morph": {
      // Precompute per-dot pixel deltas from the element's base formation to
      // morphTo (single-morph model; matches the reference's usage). Runtime
      // applies x/y per dot by index.
      const pEl = scene.elements.find((e) => e.id === anim.target);
      const to = (anim as { morphTo?: string }).morphTo ?? "grid";
      let deltas: Array<{ x: number; y: number }> = [];
      if (pEl && pEl.type === "particles") {
        const n = pEl.formation === "grid" ? pEl.cols * pEl.rows : pEl.formation === "custom" ? pEl.points!.length : pEl.count;
        const boxW = (pEl.width * score.meta.width) / 100;
        const boxH = (pEl.height * score.meta.height) / 100;
        const from = formationDots(pEl, pEl.formation, n, pEl.width, pEl.height);
        const dst = formationDots(pEl, to, n, pEl.width, pEl.height, (anim as { morphPoints?: Dot[] }).morphPoints);
        if (dst.length !== from.length)
          throw new Error(`Scene "${scene.id}": particle-morph "${anim.id}" has ${dst.length} destination points for ${from.length} source dots`);
        deltas = from.map((d, i) => ({ x: ((dst[i].x - d.x) / 100) * boxW, y: ((dst[i].y - d.y) / 100) * boxH }));
      }
      return [{ ...base, targets: `${sel} .pdot`, vars: { __morphDeltas: deltas } }];
    }
    case "keyframe-track": {
      if (!anim.keyframes?.length)
        throw new Error(`Scene "${scene.id}": keyframe-track "${anim.id}" has no keyframes`);
      const track = anim.keyframes.map((k, i) => {
        const vars: Record<string, unknown> = {};
        if (k.x != null) vars.x = (k.x * score.meta.width) / 100;
        if (k.y != null) vars.y = (k.y * score.meta.height) / 100;
        if (k.scale != null) vars.scale = k.scale;
        if (k.scaleX != null) vars.scaleX = k.scaleX;
        if (k.scaleY != null) vars.scaleY = k.scaleY;
        if (k.rotationXDeg != null) vars.rotationX = k.rotationXDeg;
        if (k.rotationYDeg != null) vars.rotationY = k.rotationYDeg;
        if (k.rotationZDeg != null) vars.rotation = k.rotationZDeg;
        if (k.opacity != null) vars.opacity = k.opacity;
        if (k.perspectivePx != null) vars.transformPerspective = k.perspectivePx;
        if (k.origin != null) vars.transformOrigin = TRANSFORM_ORIGINS[k.origin];
        const prevFrame = i === 0 ? 0 : anim.keyframes![i - 1].frame;
        return {
          startMs: at + (prevFrame / score.meta.fps) * 1000,
          durationMs: ((k.frame - prevFrame) / score.meta.fps) * 1000,
          ease: EASINGS[(k.easing ?? anim.easing ?? "move-through") as EasingToken],
          vars,
        };
      });
      return [{ ...base, vars: { __keyframeTrack: track } }];
    }
    case "three-keyframe-track":
      // Serialized separately into the scene3d runtime; it does not tween the canvas.
      return [];
    case "hide":
      // Instant, invisible state declaration — used to carry figure-internal
      // end-states across match cuts (IR-FIG-1). Not a visible exit.
      // At scene-start it must hold from timeline build (immediateRender):
      // transitions reveal the next scene EARLY, under the outgoing scene's
      // fade — a start-scheduled hide would ghost for the fade duration.
      if (startMs === 0)
        return [{ ...base, durationMs: 1, from: { autoAlpha: 0 }, vars: { autoAlpha: 0, duration: 0.001, ease: "none" } }];
      return [{ ...base, durationMs: 1, vars: { autoAlpha: 0, duration: 0.001, ease: "none" } }];
    case "fade-out":
      return [{ ...base, vars: { autoAlpha: 0 } }];
    case "fade-down-out":
      return [{ ...base, vars: { autoAlpha: 0, y: dist * 0.6 } }];
    case "scale-out":
      return [{ ...base, vars: { autoAlpha: 0, scale: 0.96 } }];
  }
}

// ── Static text-over-media map (for contrast gate) ────────────────────────
function textOverMedia(scene: SceneT): Set<string> {
  const over = new Set<string>();
  const hasBgImage = scene.background === "image";
  const mediaIds = scene.elements.filter((e) => e.type === "image" || e.type === "video" || e.type === "lottie").map((e) => e.id);
  for (const el of scene.elements) {
    if (el.type !== "text" && el.type !== "stat") continue;
    if (hasBgImage || mediaIds.length > 0) over.add(el.id); // v0 conservative: any media in scene
  }
  return over;
}

// ── Main entry ─────────────────────────────────────────────────────────────
export interface CompileResult {
  html: string;
  durationMs: number;
  fps: number;
  width: number;
  height: number;
  sceneBoundsMs: Array<{ id: string; startMs: number; endMs: number }>;
}

export function compile(score: ScoreT, projectDir = "."): CompileResult {
  const { width, height, fps } = score.meta;
  const scale = Math.min(width, height) / 1080;
  const p = score.style.palette;
  const durationMs = totalDurationMs(score);

  // Scene DOM + tween specs
  let scenesHtml = "";
  const tweens: TweenSpec[] = [];
  const lottieSpecs: Array<Record<string, unknown>> = [];
  const sceneBoundsMs: CompileResult["sceneBoundsMs"] = [];
  const textMeta: Array<{ sel: string; sceneId: string; color: string; overMedia: boolean }> = [];
  const narrationWordStarts = new Map(
    (score.audio?.narration?.words ?? []).map((word) => [
      word.id,
      (score.audio?.narration?.startMs ?? 0) + word.startMs,
    ]),
  );
  let cursor = 0;

  for (const scene of score.scenes) {
    const bg =
      scene.background === "image" && scene.backgroundImage
        ? `background:${p.bg} url('${esc(scene.backgroundImage)}') center/cover no-repeat;`
        : `background:${colorOf(p, scene.background)};`;
    const els = renderSceneElements(scene.elements, score, scale, scene.id, projectDir);
    scenesHtml += `<div class="scene" id="scene-${scene.id}" style="${bg}">${els}</div>\n`;
    for (const element of scene.elements) {
      if (element.type !== "lottie") continue;
      const data = loadLottieData(projectDir, element.src);
      const sourceStart = element.playback.startFrame ?? data.ip;
      const sourceEnd = element.playback.endFrame ?? data.op - 1;
      if (sourceStart < data.ip || sourceStart > data.op - 1 || sourceEnd < data.ip || sourceEnd > data.op - 1 || sourceEnd < sourceStart)
        throw new Error(`Lottie playback range ${sourceStart}–${sourceEnd} is outside ${data.ip}–${data.op - 1}: ${element.src}`);
      lottieSpecs.push({
        key: `${scene.id}--${element.id}`,
        data,
        sceneStartMs: cursor,
        startMs: element.playback.startMs,
        durationMs: element.playback.durationMs ?? scene.durationMs - element.playback.startMs,
        sourceStart,
        sourceEnd,
        iterations: element.playback.iterations,
        direction: element.playback.direction,
        preserveAspectRatio:
          element.fit === "stretch" ? "none"
          : element.fit === "cover" ? "xMidYMid slice"
          : "xMidYMid meet",
      });
    }

    const overMedia = textOverMedia(scene);
    for (const el of scene.elements) {
      if (el.type === "text" || el.type === "stat") {
        textMeta.push({
          sel: `#${scene.id}--${el.id}`,
          sceneId: scene.id,
          color: colorOf(p, (el as { color?: string }).color ?? "text"),
          overMedia: overMedia.has(el.id),
        });
      }
    }

    const resolved = resolveSceneTimeline(scene, {
      sceneStartMs: cursor,
      beats: score.audio?.music?.beats,
      fps,
      narrationWordStarts,
    });
    // Elements with an enter animation start hidden; compiler sets initial state.
    for (const r of resolved) tweens.push(...presetTweens(r, scene, cursor, score));

    sceneBoundsMs.push({ id: scene.id, startMs: cursor, endMs: cursor + scene.durationMs });
    cursor += scene.durationMs;
  }

  // Scene visibility + transitions on the master timeline.
  // Non-cut transitions overlap: the incoming scene becomes visible when the
  // transition starts and the outgoing scene (z-lifted above it) animates away.
  // fade-through-black instead drives a dedicated #blackout layer whose
  // fade-out extends into the incoming scene's first frames.
  const sceneCues: Array<Record<string, unknown>> = [];
  const setCues: Array<{ sel: string; vars: Record<string, unknown>; atMs: number }> = [];
  for (let i = 0; i < score.scenes.length; i++) {
    const sc = score.scenes[i];
    const b = sceneBoundsMs[i];
    const prevTr = i > 0 ? score.scenes[i - 1].transitionOut : null;
    const overlapMs =
      prevTr && (prevTr.type === "fade" || prevTr.type === "wipe" || prevTr.type === "push")
        ? DURATIONS[prevTr.duration as DurationToken]
        : 0;
    sceneCues.push({ sel: `#scene-${sc.id}`, showMs: b.startMs - overlapMs, hideMs: b.endMs, index: i });

    const tr = sc.transitionOut;
    if (tr.type !== "cut" && i < score.scenes.length - 1) {
      const trMs = DURATIONS[tr.duration as DurationToken];
      const start = b.endMs - trMs;
      if (tr.type === "fade-through-black") {
        tweens.push({ targets: "#blackout", from: {}, vars: { opacity: 1 }, atMs: start, durationMs: trMs, ease: EASINGS["move-through"], kind: "transition" });
        tweens.push({ targets: "#blackout", from: {}, vars: { opacity: 0 }, atMs: b.endMs, durationMs: trMs, ease: EASINGS["move-through"], kind: "transition" });
      } else {
        // Outgoing scene sits above the (already visible) incoming scene.
        setCues.push({ sel: `#scene-${sc.id}`, vars: { zIndex: 2 }, atMs: start });
        if (tr.type === "fade") {
          tweens.push({ targets: `#scene-${sc.id}`, from: {}, vars: { opacity: 0 }, atMs: start, durationMs: trMs, ease: EASINGS["move-through"], kind: "transition" });
        } else if (tr.type === "wipe") {
          tweens.push({ targets: `#scene-${sc.id}`, from: {}, vars: { clipPath: "inset(0% 100% 0% 0%)" }, atMs: start, durationMs: trMs, ease: EASINGS["move-through"], kind: "transition" });
        } else if (tr.type === "push") {
          tweens.push({ targets: `#scene-${sc.id}`, from: {}, vars: { xPercent: -100 }, atMs: start, durationMs: trMs, ease: EASINGS["move-through"], kind: "transition" });
        }
      }
    }
  }

  // ADR-0010/0028: collect scene3d specs, shader specs, and 2D canvas specs.
  let s3cursor = 0;
  const scene3dSpecs: Array<Record<string, unknown>> = [];
  const shaderSpecs: Array<Record<string, unknown>> = [];
  const canvasSpecs: Array<Record<string, unknown>> = [];
  for (const sc of score.scenes) {
    const resolved3d = resolveSceneTimeline(sc, {
      sceneStartMs: s3cursor,
      beats: score.audio?.music?.beats,
      fps,
      narrationWordStarts,
    });
    for (const el of sc.elements) {
      if (el.type === "shader") {
        shaderSpecs.push({
          key: `${sc.id}--${el.id}`,
          sceneStartMs: s3cursor,
          sceneDurationMs: sc.durationMs,
          seed: el.seed,
          fragmentSrc: el.fragmentSrc,
          palette: { bg: p.bg, primary: p.primary, accent: p.accent, text: p.text },
        });
      }
      if (el.type === "canvas") {
        canvasSpecs.push({
          key: `${sc.id}--${el.id}`,
          sceneStartMs: s3cursor,
          sceneDurationMs: sc.durationMs,
          seed: el.seed,
          drawBody: el.drawBody,
          palette: { bg: p.bg, surface: p.surface, primary: p.primary, accent: p.accent, text: p.text, textDim: p.textDim },
        });
      }
      if (el.type === "scene3d") {
        const track = resolved3d.find((item) => item.anim.preset === "three-keyframe-track" && item.anim.target === el.id);
        const frames = track?.anim.threeKeyframes;
        const segments = frames?.map((frame, index) => {
          const vars: Record<string, number> = {};
          const axes = ["x", "y", "z"] as const;
          for (const axis of axes) {
            const cap = axis.toUpperCase();
            if (frame.mesh?.position?.[axis] != null) vars[`meshPosition${cap}`] = frame.mesh.position[axis]!;
            if (frame.mesh?.rotationDeg?.[axis] != null) vars[`meshRotation${cap}`] = frame.mesh.rotationDeg[axis]!;
            if (frame.mesh?.scale?.[axis] != null) vars[`meshScale${cap}`] = frame.mesh.scale[axis]!;
            if (frame.camera?.position?.[axis] != null) vars[`cameraPosition${cap}`] = frame.camera.position[axis]!;
            if (frame.keyLight?.position?.[axis] != null) vars[`keyPosition${cap}`] = frame.keyLight.position[axis]!;
            if (frame.fillLight?.position?.[axis] != null) vars[`fillPosition${cap}`] = frame.fillLight.position[axis]!;
          }
          if (frame.camera?.fov != null) vars.cameraFov = frame.camera.fov;
          if (frame.keyLight?.intensity != null) vars.keyIntensity = frame.keyLight.intensity;
          if (frame.fillLight?.intensity != null) vars.fillIntensity = frame.fillLight.intensity;
          if (frame.exposure != null) vars.exposure = frame.exposure;
          return {
            atMs: (frame.frame / fps) * 1000,
            durationMs: index ? ((frame.frame - frames[index - 1].frame) / fps) * 1000 : 0,
            ease: EASINGS[(frame.easing ?? "move-through") as EasingToken],
            vars,
          };
        });
        scene3dSpecs.push({
          key: `${sc.id}--${el.id}`,
          primitive: el.primitive,
          base: colorOf(p, el.baseColor),
          env: el.envTint === "neutral" ? "#8a8a8a" : colorOf(p, el.envTint),
          metalness: el.metalness,
          roughness: el.roughness,
          spinDeg: el.spinDeg,
          tiltDeg: el.tiltDeg,
          exposure: el.exposure,
          frontTexture: el.frontTexture ? imageDataUrl(projectDir, el.frontTexture) : null,
          trackStartMs: track ? s3cursor + track.startMs : null,
          segments: segments ?? null,
          sceneStartMs: s3cursor,
        });
      }
    }
    s3cursor += sc.durationMs;
  }
  const hasScene3d = scene3dSpecs.length > 0;
  const hasLottie = lottieSpecs.length > 0;
  const lottieSpecsJson = JSON.stringify(lottieSpecs).replace(/</g, "\\u003c");
  const shaderSpecsJson = JSON.stringify(shaderSpecs).replace(/</g, "\\u003c");
  const canvasSpecsJson = JSON.stringify(canvasSpecs).replace(/</g, "\\u003c");
  const figureBoundsJson = JSON.stringify(
    (() => {
      let acc = 0;
      const out: Array<{ sceneId: string; startMs: number; durationMs: number }> = [];
      for (const sc of score.scenes) {
        if (sc.elements.some((e) => e.type === "figure")) {
          out.push({ sceneId: sc.id, startMs: acc, durationMs: sc.durationMs });
        }
        acc += sc.durationMs;
      }
      return out;
    })()
  );

  const grain =
    score.style.grain > 0
      ? `<svg class="grain" width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${score.meta.seed}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)" opacity="${score.style.grain}"/></svg>`
      : "";

  const fonts = fontFaces(score.style, projectDir);
  const requiredFaces = [
    { family: score.style.fonts.display, weight: score.style.displayWeight },
    { family: score.style.fonts.text, weight: score.style.textWeight },
    { family: score.style.fonts.mono, weight: 400 },
    ...score.scenes.flatMap((scene) => scene.elements.flatMap((element) => {
      if (element.type === "stat" && element.label)
        return [{ family: score.style.fonts.text, weight: 600 }];
      if (element.type !== "text") return [];
      const display = element.textRole === "display" || element.textRole === "headline" || element.textRole === "title";
      const weight = element.treatment?.weight ??
        (element.textRole === "kicker" ? 600 : display ? score.style.displayWeight : score.style.textWeight);
      return [{ family: display ? score.style.fonts.display : score.style.fonts.text, weight }];
    })),
  ].filter((face, index, faces) =>
    faces.findIndex((candidate) => candidate.family === face.family && candidate.weight === face.weight) === index);

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(score.meta.title)}</title>
<style>
${fonts}
*{margin:0;padding:0;box-sizing:border-box;animation:none!important;transition:none!important;}
html,body{background:#000;}
#stage{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${p.bg};}
.scene{position:absolute;inset:0;visibility:hidden;}
.pos{position:absolute;}
.el{will-change:transform,opacity;}
.comp{will-change:filter,opacity;min-width:0;min-height:0;}
.layout-managed>.pos{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;}
.layout-cell>.pos{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;}
#blackout{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:95;}
.grain{position:absolute;inset:0;pointer-events:none;z-index:99;}
.click-ring{position:absolute;border-radius:50%;border:2.5px solid #fff;opacity:0;box-shadow:0 0 12px rgba(255,255,255,0.35);}
.caret{display:inline-block;width:0.09em;margin-left:0.06em;vertical-align:-0.12em;opacity:0;}
.figure{font-family:var(--font-text);color:var(--text);}
.pfield{position:relative;}
.pdot{position:absolute;border-radius:50%;}
</style></head>
<body>
<div id="stage">
${scenesHtml}<div id="blackout"></div>${grain}
</div>
<script>${gsapSource()}</script>
${hasLottie ? `<script>${lottieSource()}</script>` : ""}
<script>
"use strict";
var SPECS = ${JSON.stringify(tweens)};
var CUES = ${JSON.stringify(sceneCues)};
var SETCUES = ${JSON.stringify(setCues)};
var TEXTMETA = ${JSON.stringify(textMeta)};
var DURATION_MS = ${durationMs};
var LOTTIE_SPECS = ${lottieSpecsJson};
var LOTTIE_INSTANCES = [];
var LOTTIE_STATE = {};
var LOTTIE_ERROR = null;
var LOTTIE_READY = LOTTIE_SPECS.length ? Promise.all(LOTTIE_SPECS.map(function (s) {
  return new Promise(function (resolve, reject) {
    var container = document.querySelector('[data-lottie="' + s.key + '"]');
    if (!container) return reject(new Error("missing Lottie container " + s.key));
    var settled = false;
    var timer = setTimeout(function () {
      if (!settled) reject(new Error("Lottie readiness timed out: " + s.key));
    }, 5000);
    function done() {
      if (settled) return;
      settled = true; clearTimeout(timer); resolve(true);
    }
    function failed(event) {
      if (settled) return;
      settled = true; clearTimeout(timer);
      reject(new Error("Lottie load failed: " + s.key + (event && event.type ? " (" + event.type + ")" : "")));
    }
    try {
      var anim = lottie.loadAnimation({
        container: container, renderer: "svg", loop: false, autoplay: false,
        animationData: s.data,
        rendererSettings: { preserveAspectRatio: s.preserveAspectRatio },
      });
      anim.addEventListener("DOMLoaded", done);
      anim.addEventListener("data_failed", failed);
      anim.addEventListener("error", failed);
      LOTTIE_INSTANCES.push({ spec: s, anim: anim });
      if (anim.isLoaded) Promise.resolve().then(done);
    } catch (error) { failed(error); }
  });
})).catch(function (error) {
  LOTTIE_ERROR = String(error && error.message ? error.message : error);
  return false;
}) : Promise.resolve(true);

function seekLotties(ms) {
  LOTTIE_INSTANCES.forEach(function (entry) {
    var s = entry.spec;
    var local = Math.max(0, Math.min(s.durationMs, ms - s.sceneStartMs - s.startMs));
    var normalized = s.durationMs > 0 ? local / s.durationMs : 0;
    var cycle, within;
    if (normalized >= 1) { cycle = s.iterations - 1; within = 1; }
    else {
      var traversed = normalized * s.iterations;
      cycle = Math.floor(traversed);
      within = traversed - cycle;
    }
    var progress = s.direction === "reverse" || (s.direction === "alternate" && cycle % 2 === 1)
      ? 1 - within : within;
    var frame = s.sourceStart + (s.sourceEnd - s.sourceStart) * progress;
    entry.anim.goToAndStop(frame, true);
    LOTTIE_STATE[s.key] = frame;
  });
}

function fmtStat(v, format, decimals) {
  var o = { maximumFractionDigits: decimals };
  if (format === "percent") return v.toFixed(decimals) + "%";
  if (format === "compact") o.notation = "compact";
  if (format === "currency-usd") { o.notation = "compact"; o.style = "currency"; o.currency = "USD"; }
  return new Intl.NumberFormat("en", o).format(v);
}

gsap.config({ autoSleep: 999999, force3D: true, nullTargetWarn: true });
gsap.ticker.lagSmoothing(0);
var tl = gsap.timeline({ paused: true });

// Scene visibility cues (set() = zero-duration, deterministic at boundaries)
CUES.forEach(function (c) {
  if (c.index === 0 || c.showMs <= 0) gsap.set(c.sel, { visibility: "visible" });
  else tl.set(c.sel, { visibility: "visible" }, c.showMs / 1000);
  if (c.hideMs < DURATION_MS) tl.set(c.sel, { visibility: "hidden" }, c.hideMs / 1000);
});
SETCUES.forEach(function (c) { tl.set(c.sel, c.vars, c.atMs / 1000); });

var MISSING = [];
SPECS.forEach(function (s) {
  var targets = gsap.utils.toArray(s.targets);
  if (!targets.length) { MISSING.push(s.targets); return; }
  var vars = { duration: s.durationMs / 1000, ease: s.ease, lazy: false };
  if (s.stagger) vars.stagger = { each: s.stagger.each, from: s.stagger.from };
  if (s.vars.__drawStroke) {
    targets.forEach(function (el) {
      var nodes = el.matches && el.matches("path,circle,rect,line,polyline,polygon")
        ? [el]
        : Array.prototype.slice.call(el.querySelectorAll("path,circle,rect,line,polyline,polygon"));
      if (!nodes.length) return;
      nodes.forEach(function (node) {
        var len = 1000;
        try { if (typeof node.getTotalLength === "function") len = Math.max(1, node.getTotalLength()); } catch (e) {}
        node.style.strokeDasharray = String(len);
        node.style.strokeDashoffset = String(len);
        tl.fromTo(node, { strokeDashoffset: len }, { strokeDashoffset: 0, duration: s.durationMs / 1000, ease: s.ease, lazy: false }, s.atMs / 1000);
      });
    });
    return;
  }
  if (s.vars.__countUp) {
    targets.forEach(function (el) {
      // The tween targets the element WRAPPER; the stat's data attributes live
      // on the inner .stat-num node (parseInt(null) -> NaN -> Intl RangeError
      // killed the whole runtime).
      var stat = el.querySelector(".stat-num") || el;
      var end = parseFloat(stat.getAttribute("data-value"));
      var format = stat.getAttribute("data-format");
      var dec = parseInt(stat.getAttribute("data-decimals"), 10);
      if (!Number.isFinite(end)) { MISSING.push(s.targets + " (no data-value for count-up)"); return; }
      if (!Number.isFinite(dec)) dec = 0;
      var proxy = { v: 0 };
      tl.to(proxy, { v: end, duration: s.durationMs / 1000, ease: s.ease, lazy: false,
        onUpdate: function () { stat.textContent = fmtStat(proxy.v, format, dec); } }, s.atMs / 1000);
      stat.textContent = fmtStat(0, format, dec);
    });
    return;
  }
  if (s.vars.__shimmer) {
    // ADR-0009: per-dot opacity twinkle, phase-offset by data-phase and anchored
    // at master time 0 so every seek is deterministic. Floor 0.22 (MO-PART-1:
    // dots never fully vanish). period = the preset duration.
    var period = s.durationMs / 1000;
    targets.forEach(function (dot) {
      var phase = parseFloat(dot.getAttribute("data-phase")) || 0;
      tl.to(dot, { opacity: 0.22, duration: period / 2, ease: "sine.inOut", yoyo: true, repeat: -1, lazy: false }, phase * period);
    });
    return;
  }
  if (s.vars.__morphDeltas) {
    var deltas = s.vars.__morphDeltas;
    targets.forEach(function (dot, i) {
      var d = deltas[i] || { x: 0, y: 0 };
      tl.to(dot, { x: d.x, y: d.y, duration: s.durationMs / 1000, ease: s.ease, lazy: false }, s.atMs / 1000);
    });
    return;
  }
  if (s.vars.__keyframeTrack) {
    var track = s.vars.__keyframeTrack;
    if (track.length < 2) return;
    var firstFrom = { immediateRender: true, lazy: false };
    for (var fk in track[0].vars) firstFrom[fk] = track[0].vars[fk];
    var firstTo = { duration: track[1].durationMs / 1000, ease: track[1].ease, lazy: false };
    for (var ftk in track[1].vars) firstTo[ftk] = track[1].vars[ftk];
    tl.fromTo(targets, firstFrom, firstTo, track[1].startMs / 1000);
    for (var ti = 2; ti < track.length; ti++) {
      var tv = { duration: track[ti].durationMs / 1000, ease: track[ti].ease, lazy: false };
      for (var tk in track[ti].vars) tv[tk] = track[ti].vars[tk];
      tl.to(targets, tv, track[ti].startMs / 1000);
    }
    return;
  }
  for (var k in s.vars) vars[k] = s.vars[k];
  if (s.from && Object.keys(s.from).length) {
    vars.immediateRender = true;
    var fromVars = { immediateRender: true, lazy: false };
    for (var k2 in s.from) fromVars[k2] = s.from[k2];
    tl.fromTo(targets, fromVars, vars, s.atMs / 1000);
  } else {
    tl.to(targets, vars, s.atMs / 1000);
  }
});

// Force initial state paint
tl.time(0, false); tl.pause(0);

// ADR-0007: video elements as frame swaps. VIDMETA carries scene-local timing;
// setMedia() (called by the renderer after pre-extraction) supplies frame dirs.
var VIDMETA = ${JSON.stringify(
      score.scenes.flatMap((scene) => {
        let acc = 0;
        for (const s of score.scenes) {
          if (s.id === scene.id) break;
          acc += s.durationMs;
        }
        return scene.elements
          .filter((e) => e.type === "video")
          .map((e) => ({ key: `${scene.id}--${e.id}`, sceneStartMs: acc, sceneEndMs: acc + scene.durationMs }));
      })
    )};
var MEDIA = {};
function pad5(n) { return ("0000" + n).slice(-5); }

// Deterministic WebGL GLSL fragment shaders & 2D procedural canvases
var SHADER_SPECS = ${shaderSpecsJson};
var CANVAS_SPECS = ${canvasSpecsJson};
var FIGURE_BOUNDS = ${figureBoundsJson};
var SHADER_ERROR = null;
var CANVAS_ERROR = null;

function hexToVec3(hex) {
  var h = String(hex || "#000000").replace("#", "");
  if (h.length !== 6) return [0, 0, 0];
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}
function mulberry32(a) {
  var t = a >>> 0;
  return function () {
    t += 0x6D2B79F5;
    var r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

var SHADER_RUNNERS = SHADER_SPECS.map(function (s) {
  var canvas = document.querySelector('canvas[data-shader="' + s.key + '"]');
  if (!canvas) return null;
  var gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, alpha: true, antialias: true })
    || canvas.getContext("experimental-webgl", { preserveDrawingBuffer: true, alpha: true, antialias: true });
  if (!gl) { SHADER_ERROR = "WebGL context unavailable for shader " + s.key; return null; }
  var vsSrc = "attribute vec2 a_pos; varying vec2 v_uv; void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }";
  function compileShader(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error("Shader compile error (" + s.key + "): " + gl.getShaderInfoLog(sh));
    }
    return sh;
  }
  try {
    var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl.FRAGMENT_SHADER, s.fragmentSrc);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("Shader link error (" + s.key + "): " + gl.getProgramInfoLog(prog));
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    var posLoc = gl.getAttribLocation(prog, "a_pos");
    var uTime = gl.getUniformLocation(prog, "u_time");
    var uProg = gl.getUniformLocation(prog, "u_progress");
    var uRes = gl.getUniformLocation(prog, "u_resolution");
    var uSeed = gl.getUniformLocation(prog, "u_seed");
    var uBg = gl.getUniformLocation(prog, "u_bg");
    var uPri = gl.getUniformLocation(prog, "u_primary");
    var uAcc = gl.getUniformLocation(prog, "u_accent");
    var uTxt = gl.getUniformLocation(prog, "u_text");
    return function (ms) {
      var localMs = Math.max(0, Math.min(s.sceneDurationMs, ms - s.sceneStartMs));
      var progress = s.sceneDurationMs > 0 ? localMs / s.sceneDurationMs : 0;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      if (uTime) gl.uniform1f(uTime, localMs / 1000);
      if (uProg) gl.uniform1f(uProg, progress);
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
      if (uSeed) gl.uniform1f(uSeed, s.seed);
      if (uBg) gl.uniform3fv(uBg, hexToVec3(s.palette.bg));
      if (uPri) gl.uniform3fv(uPri, hexToVec3(s.palette.primary));
      if (uAcc) gl.uniform3fv(uAcc, hexToVec3(s.palette.accent));
      if (uTxt) gl.uniform3fv(uTxt, hexToVec3(s.palette.text));
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
  } catch (err) {
    SHADER_ERROR = String(err && err.message ? err.message : err);
    return null;
  }
}).filter(Boolean);

var CANVAS_RUNNERS = CANVAS_SPECS.map(function (s) {
  var canvas = document.querySelector('canvas[data-canvas="' + s.key + '"]');
  if (!canvas) return null;
  var ctx = canvas.getContext("2d");
  if (!ctx) { CANVAS_ERROR = "2D context unavailable for canvas " + s.key; return null; }
  try {
    var fn = new Function("ctx", "t", "progress", "width", "height", "palette", "seed", "rand", s.drawBody);
    return function (ms) {
      var localMs = Math.max(0, Math.min(s.sceneDurationMs, ms - s.sceneStartMs));
      var progress = s.sceneDurationMs > 0 ? localMs / s.sceneDurationMs : 0;
      var w = canvas.width / 2, h = canvas.height / 2;
      var rand = mulberry32((s.seed + 1) * 2654435761);
      ctx.save();
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, w, h);
      fn(ctx, localMs / 1000, progress, w, h, s.palette, s.seed, rand);
      ctx.restore();
    };
  } catch (err) {
    CANVAS_ERROR = String(err && err.message ? err.message : err);
    return null;
  }
}).filter(Boolean);

window.__chitra = {
  durationMs: DURATION_MS,
  fps: ${fps},
  width: ${width},
  height: ${height},
  missingTargets: MISSING,
  setMedia: function (map) { MEDIA = map || {}; },
  seek: function (ms) {
    tl.time(Math.min(ms, DURATION_MS - 0.001) / 1000, false);
    seekLotties(ms);
    if (window.__three3d) window.__three3d.forEach(function (u) { u(ms); });
    SHADER_RUNNERS.forEach(function (u) { u(ms); });
    CANVAS_RUNNERS.forEach(function (u) {
      try { u(ms); } catch (err) { if (!CANVAS_ERROR) CANVAS_ERROR = String(err && err.message ? err.message : err); }
    });
    FIGURE_BOUNDS.forEach(function (fb) {
      var localMs = Math.max(0, Math.min(fb.durationMs, ms - fb.startMs));
      var prog = fb.durationMs > 0 ? (localMs / fb.durationMs).toFixed(5) : "0";
      document.querySelectorAll('.figure[data-chitra-scene="' + fb.sceneId + '"]').forEach(function (fig) {
        fig.style.setProperty("--chitra-progress", prog);
        fig.style.setProperty("--chitra-scene-ms", String(Math.round(localMs)));
      });
    });
    var waits = [];
    VIDMETA.forEach(function (v) {
      var m = MEDIA[v.key];
      var img = document.querySelector('img[data-vid="' + v.key + '"]');
      if (!m || !img) return;
      var local = Math.min(Math.max(ms - v.sceneStartMs, 0), v.sceneEndMs - v.sceneStartMs);
      var idx = Math.min(Math.floor((local / 1000) * m.fps), m.count - 1);
      var src = m.base + "/f" + pad5(idx + 1) + ".jpg";
      if (img.getAttribute("src") !== src) {
        img.setAttribute("src", src);
        if (img.decode) waits.push(img.decode().catch(function () {}));
      }
    });
    return waits.length ? Promise.all(waits).then(function () { return true; }) : true;
  },
  ready: function () {
    var faces = ${JSON.stringify(requiredFaces)};
    var need3d = ${hasScene3d};
    var wait3d = need3d
      ? new Promise(function (res) {
          var tries = 0;
          (function poll() {
            if (window.__three3dReady || tries++ > 200) return res();
            setTimeout(poll, 25);
          })();
        })
      : Promise.resolve();
    return Promise.all([wait3d, LOTTIE_READY]).then(function () { return Promise.all(
      faces.map(function (f) { return document.fonts.load(f.weight + " 16px '" + f.family + "'"); })
    ); }).then(function () {
      return document.fonts.ready;
    }).then(function () {
      // Images must be decoded before any capture — a late-arriving image
      // would make frames depend on load timing.
      return Promise.all(Array.prototype.map.call(document.images, function (img) {
        return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
      }));
    }).then(function () {
      var ok = faces.every(function (f) { return document.fonts.check(f.weight + " 16px '" + f.family + "'"); });
      var badImages = Array.prototype.filter.call(document.images, function (img) {
        // chitra-vid frames get src injected by the renderer post-load
        return img.getAttribute("src") && !(img.complete && img.naturalWidth > 0);
      }).map(function (img) { return img.getAttribute("src"); });
      return { fontsOk: ok, missingTargets: MISSING, badImages: badImages, glError: window.__three3dError || null, lottieError: LOTTIE_ERROR, shaderError: SHADER_ERROR, canvasError: CANVAS_ERROR };
    });
  },
  lottieState: function (key) { return LOTTIE_STATE[key] == null ? null : LOTTIE_STATE[key]; },
  textRegions: function () {
    var stageEl = document.getElementById("stage");
    var stage = stageEl.getBoundingClientRect();
    function insetValue(value, axis) {
      value = String(value || "0");
      if (value.slice(-1) === "%") return parseFloat(value) * axis / 100;
      return parseFloat(value) || 0;
    }
    function visibleBox(el, rect) {
      var left = rect.left, top = rect.top, right = rect.right, bottom = rect.bottom;
      var opacity = 1, current = el;
      while (current) {
        var style = getComputedStyle(current);
        opacity *= parseFloat(style.opacity || "1");
        if (style.display === "none" || style.visibility === "hidden" || opacity <= 0.05) return { visible: false, left: left, top: top, right: right, bottom: bottom };
        var box = current.getBoundingClientRect();
        if (style.overflowX !== "visible") { left = Math.max(left, box.left); right = Math.min(right, box.right); }
        if (style.overflowY !== "visible") { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
        var clip = String(style.clipPath || style.webkitClipPath || "");
        var match = clip.match(/^inset\\(([^)]*)\\)/i);
        if (match) {
          var parts = match[1].split(/\\s+round\\s+/i)[0].trim().split(/\\s+/);
          var values = parts.length === 1 ? [parts[0], parts[0], parts[0], parts[0]]
            : parts.length === 2 ? [parts[0], parts[1], parts[0], parts[1]]
            : parts.length === 3 ? [parts[0], parts[1], parts[2], parts[1]] : parts.slice(0, 4);
          top = Math.max(top, box.top + insetValue(values[0], box.height));
          right = Math.min(right, box.right - insetValue(values[1], box.width));
          bottom = Math.min(bottom, box.bottom - insetValue(values[2], box.height));
          left = Math.max(left, box.left + insetValue(values[3], box.width));
        }
        if (left >= right || top >= bottom) return { visible: false, left: left, top: top, right: right, bottom: bottom };
        if (current === stageEl) break;
        current = current.parentElement;
      }
      return { visible: true, left: left, top: top, right: right, bottom: bottom };
    }
    var regions = TEXTMETA.map(function (m) {
      var el = document.querySelector(m.sel);
      if (!el) return null;
      var st = getComputedStyle(el);
      var r = el.getBoundingClientRect();
      var box = visibleBox(el, r);
      var inner = el.querySelector(".txt") || el;
      var fs = parseFloat(getComputedStyle(inner).fontSize);
      return { sel: m.sel, scene: m.sceneId, visible: box.visible, overMedia: m.overMedia, color: m.color,
        fontSizePx: fs, x: box.left - stage.left, y: box.top - stage.top, w: Math.max(0, box.right - box.left), h: Math.max(0, box.bottom - box.top),
        origin: "score", text: (inner.textContent || "").trim() };
    }).filter(Boolean);
    function colorInfo(value) {
      var m = String(value || "").match(/rgba?\\(\\s*([\\d.]+)[, ]+\\s*([\\d.]+)[, ]+\\s*([\\d.]+)(?:\\s*[,/]\\s*([\\d.]+))?/i);
      if (!m) return { hex: "#000000", alpha: 1 };
      var h = function (n) { return Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, "0"); };
      return { hex: "#" + h(m[1]) + h(m[2]) + h(m[3]), alpha: m[4] == null ? 1 : Number(m[4]) };
    }
    Array.prototype.forEach.call(document.querySelectorAll(".figure[data-chitra-figure]"), function (figure) {
      var sceneId = figure.getAttribute("data-chitra-scene");
      var figureId = figure.getAttribute("data-chitra-figure");
      var walker = document.createTreeWalker(figure, NodeFilter.SHOW_TEXT);
      var node, textIndex = 0;
      while ((node = walker.nextNode())) {
        var index = textIndex++;
        var text = String(node.nodeValue || "").replace(/\\s+/g, " ").trim();
        var parent = node.parentElement;
        if (!text || !parent || /^(STYLE|SCRIPT|NOSCRIPT|TEMPLATE)$/.test(parent.tagName)) continue;
        var range = document.createRange();
        range.selectNodeContents(node);
        var r = range.getBoundingClientRect();
        var box = visibleBox(parent, r);
        var style = getComputedStyle(parent), color = colorInfo(style.color);
        if (color.alpha <= 0.05) box.visible = false;
        var inner = parent.closest("[id]");
        var innerId = inner && inner.id !== sceneId + "--" + figureId && /^[a-z][a-z0-9-]*$/.test(inner.id) ? inner.id : null;
        var target = innerId ? figureId + "/" + innerId : figureId;
        regions.push({
          sel: "#" + sceneId + "--" + figureId + "/" + (innerId || "text") + "::text[" + index + "]",
          scene: sceneId, visible: box.visible, overMedia: true, color: color.hex,
          fontSizePx: parseFloat(style.fontSize), x: box.left - stage.left, y: box.top - stage.top, w: Math.max(0, box.right - box.left), h: Math.max(0, box.bottom - box.top),
          origin: "figure", figureId: figureId, target: target, text: text
        });
      }
    });
    return regions;
  },
  layoutRegions: function () {
    var stageEl = document.getElementById("stage");
    var stage = stageEl.getBoundingClientRect();
    function visibleBox(el, rect) {
      var left = rect.left, top = rect.top, right = rect.right, bottom = rect.bottom;
      var opacity = 1, current = el;
      while (current) {
        var style = getComputedStyle(current);
        opacity *= parseFloat(style.opacity || "1");
        if (style.display === "none" || style.visibility === "hidden" || opacity <= 0.05)
          return { visible:false,left:left,top:top,right:right,bottom:bottom };
        var box = current.getBoundingClientRect();
        if (style.overflowX !== "visible") { left = Math.max(left, box.left); right = Math.min(right, box.right); }
        if (style.overflowY !== "visible") { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
        if (left >= right || top >= bottom)
          return { visible:false,left:left,top:top,right:right,bottom:bottom };
        if (current === stageEl) break;
        current = current.parentElement;
      }
      return { visible:true,left:left,top:top,right:right,bottom:bottom };
    }
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll(".scene .el[id]"), function (el) {
      var scene = el.closest(".scene");
      if (!scene) return;
      var sceneId = String(scene.id || "").replace(/^scene-/, "");
      var prefix = sceneId + "--";
      var target = String(el.id || "").indexOf(prefix) === 0 ? String(el.id).slice(prefix.length) : null;
      if (!target) return;
      var box = visibleBox(el, el.getBoundingClientRect());
      var comp = el.querySelector(":scope > .comp");
      var paintOpacity = parseFloat(el.getAttribute("data-chitra-paint-opacity") || "1");
      var compOpacity = comp ? parseFloat(getComputedStyle(comp).opacity || "1") : 1;
      if (paintOpacity * compOpacity <= 0.05) box.visible = false;
      out.push({ scene:sceneId,target:target,visible:box.visible,role:el.getAttribute("data-chitra-role") || null,
        x:box.left-stage.left,y:box.top-stage.top,w:Math.max(0,box.right-box.left),h:Math.max(0,box.bottom-box.top) });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".figure[data-chitra-figure] [id]"), function (el) {
      if (!/^[a-z][a-z0-9-]*$/.test(el.id)) return;
      var figure = el.closest(".figure[data-chitra-figure]");
      if (!figure) return;
      var sceneId = figure.getAttribute("data-chitra-scene");
      var figureId = figure.getAttribute("data-chitra-figure");
      var box = visibleBox(el, el.getBoundingClientRect());
      out.push({ scene:sceneId,target:figureId+"/"+el.id,visible:box.visible,role:null,
        x:box.left-stage.left,y:box.top-stage.top,w:Math.max(0,box.right-box.left),h:Math.max(0,box.bottom-box.top) });
    });
    return out;
  },
};
</script>
${hasScene3d ? `<script type="module">
${threeSource()}
(async function(){
  window.__three3d = [];
  window.__three3dState = {};
  window.__three3dTextureReady = {};
  window.__chitra.threeState = function (key) {
    var value = window.__three3dState[key];
    if (!value) return null;
    var copy = {};
    Object.keys(value).forEach(function (name) {
      if (name.charAt(0) !== "_" && typeof value[name] === "number") copy[name] = value[name];
    });
    copy.frontTextureReady = window.__three3dTextureReady[key] === true;
    return copy;
  };
  var SPECS3D = ${JSON.stringify(scene3dSpecs)};
  try {
    // Shared procedural environment per env tint (crimson/gold/neutral studio).
    for (const s of SPECS3D) {
      const canvas = document.querySelector('canvas[data-3d="' + s.key + '"]');
      if (!canvas) continue;
      const renderer = new WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      const renderWidth = canvas.width, renderHeight = canvas.height;
      renderer.setSize(renderWidth, renderHeight, false);
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = s.exposure;
      const scene = new Scene();
      const cam = new PerspectiveCamera(30, renderWidth / renderHeight, 0.1, 100);
      cam.position.set(0, 0, 7.5);
      // PMREM environment from a vertical gradient tinted by envTint.
      var pmrem = new PMREMGenerator(renderer);
      var envS = new Scene();
      var cv = document.createElement("canvas"); cv.width = 8; cv.height = 256;
      var ctx = cv.getContext("2d");
      var g = ctx.createLinearGradient(0, 0, 0, 256);
      // Studio softbox: bright top highlight (so clearcoat catches a sheen),
      // env tint mid, dark floor. A dark tint alone leaves metal near-black.
      g.addColorStop(0, "#eef0f4"); g.addColorStop(0.28, s.env); g.addColorStop(0.62, "#1a1012"); g.addColorStop(1, "#040203");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
      var envMat = new MeshBasicMaterial({ map: new CanvasTexture(cv), side: BackSide });
      envS.add(new Mesh(new SphereGeometry(50, 32, 32), envMat));
      scene.environment = pmrem.fromScene(envS).texture;
      const key = new DirectionalLight(0xfff2ee, 4.2); key.position.set(5, 6, 4); scene.add(key);
      const fill = new DirectionalLight(0xff5566, 1.6); fill.position.set(-6, -1, 3); scene.add(fill);
      scene.add(new AmbientLight(0x553033, 0.7));
      var geo;
      if (s.primitive === "coin") geo = new CylinderGeometry(1.7, 1.7, 0.18, 64);
      else if (s.primitive === "slab") geo = new BoxGeometry(2.2, 3.2, 0.14);
      else geo = new BoxGeometry(3.4, 2.14, 0.12); // card
      var mat = new MeshPhysicalMaterial({ color: parseInt(s.base.slice(1), 16), metalness: s.metalness, roughness: s.roughness, clearcoat: 1.0, clearcoatRoughness: 0.25, emissive: 0x0a0506, emissiveIntensity: 0.35 });
      var materials = mat;
      if (s.frontTexture) {
        var texture = await new TextureLoader().loadAsync(s.frontTexture);
        texture.colorSpace = SRGBColorSpace;
        var front = mat.clone(); front.color.set(0xffffff); front.map = texture; front.needsUpdate = true;
        materials = [mat, mat, mat, mat, front, mat];
      }
      window.__three3dTextureReady[s.key] = !!s.frontTexture;
      const mesh = new Mesh(geo, materials);
      if (s.primitive === "coin") mesh.rotation.x = Math.PI / 2;
      scene.add(mesh);
      const tilt = s.tiltDeg * Math.PI / 180, spin = s.spinDeg * Math.PI / 180;
      const baseX = mesh.rotation.x;
      const state = {
        meshPositionX: 0, meshPositionY: 0, meshPositionZ: 0,
        meshRotationX: (baseX + tilt * 0.4 + 0.04) * 180 / Math.PI,
        meshRotationY: -0.5 * 180 / Math.PI, meshRotationZ: 0,
        meshScaleX: 1, meshScaleY: 1, meshScaleZ: 1,
        cameraPositionX: 0, cameraPositionY: 0, cameraPositionZ: 7.5, cameraFov: 30,
        keyPositionX: 5, keyPositionY: 6, keyPositionZ: 4, keyIntensity: 4.2,
        fillPositionX: -6, fillPositionY: -1, fillPositionZ: 3, fillIntensity: 1.6,
        exposure: s.exposure
      };
      let stateTl = null, trackEndMs = 0;
      if (s.segments) {
        stateTl = window.gsap.timeline({ paused: true });
        stateTl.set(state, s.segments[0].vars, 0);
        for (var ti = 1; ti < s.segments.length; ti++) {
          var segment = s.segments[ti];
          stateTl.to(state, Object.assign({ duration: segment.durationMs / 1000, ease: segment.ease, lazy: false }, segment.vars), (segment.atMs - segment.durationMs) / 1000);
        }
        trackEndMs = s.segments[s.segments.length - 1].atMs;
        stateTl.pause(0);
      }
      const applyState = function () {
        var rad = Math.PI / 180;
        mesh.position.set(state.meshPositionX, state.meshPositionY, state.meshPositionZ);
        mesh.rotation.set(state.meshRotationX * rad, state.meshRotationY * rad, state.meshRotationZ * rad);
        mesh.scale.set(state.meshScaleX, state.meshScaleY, state.meshScaleZ);
        cam.position.set(state.cameraPositionX, state.cameraPositionY, state.cameraPositionZ);
        cam.fov = state.cameraFov; cam.updateProjectionMatrix(); cam.lookAt(0, 0, 0);
        key.position.set(state.keyPositionX, state.keyPositionY, state.keyPositionZ); key.intensity = state.keyIntensity;
        fill.position.set(state.fillPositionX, state.fillPositionY, state.fillPositionZ); fill.intensity = state.fillIntensity;
        renderer.toneMappingExposure = state.exposure;
        window.__three3dState[s.key] = state;
      };
      window.__three3d.push(function (ms) {
        var local = Math.max(0, ms - s.sceneStartMs);
        if (stateTl && ms >= s.trackStartMs) {
          stateTl.time(Math.min(Math.max(ms - s.trackStartMs, 0), trackEndMs) / 1000, false);
          applyState();
        } else {
          mesh.rotation.y = -0.5 + Math.sin(local / 1400) * spin;
          mesh.rotation.x = baseX + tilt * 0.4 + Math.cos(local / 1800) * 0.04;
        }
        renderer.render(scene, cam);
      });
      window.__three3d[window.__three3d.length - 1](0);
    }
    window.__three3dReady = true;
  } catch (e) { window.__three3dError = String(e && e.message || e); window.__three3dReady = true; }
})();
</script>` : ""}
</body></html>`;

  return { html, durationMs, fps, width, height, sceneBoundsMs };
}
