/**
 * The Chitra Motion IR — two tiers (ADR-0003).
 * Tier 1 (Direction): intent, written by director agents, read by critics.
 * Tier 2 (Score): deterministic execution, compiled to the render backend.
 * Both are zod-validated; validation IS Quality Engine layer 1 (ADR-0004).
 */
import { z } from "zod";
import {
  DURATIONS,
  EASINGS,
  IR_VERSION,
  PRESETS,
  REGISTERS,
  SAFE_ZONES,
  TRANSITIONS,
  TYPE_SCALE,
} from "../motion/tokens.js";
import { CAPABILITIES, CAPABILITY_IDS } from "../capabilities/index.js";
import { BUNDLED_FONT_FAMILIES, BUNDLED_FONT_WEIGHTS, FontFamily, FontWeight } from "../brand/index.js";

const id = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, "ids are kebab-case, start with a letter");
const frameTarget = z
  .string()
  .regex(/^[a-z][a-z0-9-]*(\/[a-z][a-z0-9-]*)?$/, "frame targets are element IDs or figureId/innerId");
const reason = z.string().min(8, "every creative decision carries a real reason");
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "6-digit hex color");
const projectAssetPath = z.string().min(1).refine(
  (value) => {
    const parts = value.split("/");
    return !value.startsWith("/") && !value.includes("\\") &&
      !/^[a-z][a-z0-9+.-]*:/i.test(value) &&
      parts.every((part) => part.length > 0 && part !== "." && part !== "..");
  },
  "asset path must be a normalized project-relative POSIX path without traversal"
);
const AssetUse = z.object({
  sourceId: id,
  kind: z.enum(["direct", "derived"]),
  note: reason,
});

const durationToken = z.enum(Object.keys(DURATIONS) as [string, ...string[]]);
const easingToken = z.enum(Object.keys(EASINGS) as [string, ...string[]]);
const presetName = z.enum(Object.keys(PRESETS) as [string, ...string[]]);
const register = z.enum(Object.keys(REGISTERS) as [string, ...string[]]);
const typeRole = z.enum(Object.keys(TYPE_SCALE) as [string, ...string[]]);
const transition = z.enum(TRANSITIONS);

// ── Tier 1: Direction ──────────────────────────────────────────────────────
export const DIRECTION_VERSION = "0.3.0";
export const STORYBOARD_VERSION = "0.1.0";

export const SceneDirection = z.object({
  id,
  narrativeRole: z.string().min(4), // e.g. "cold open — state the tension"
  shotIntent: z.string().min(8), // what the viewer should feel/notice
  heroMoment: z.string().optional(), // what visually peaks here, if anything
  pacingWeight: z.number().min(0.25).max(3).default(1), // relative hold emphasis
  sourceIds: z.array(id).min(1),
  preferenceIds: z.array(id).default([]),
});

export const Direction = z.object({
  directionVersion: z.literal(DIRECTION_VERSION),
  irVersion: z.literal(IR_VERSION),
  tier: z.literal("direction"),
  id,
  title: z.string().min(1),
  register,
  logline: z.string().min(10),
  narrativeArc: z.string().min(20), // setup → tension → peak → release
  tone: z.array(z.string()).min(1).max(5),
  audience: z.string().min(4),
  deliverable: z.object({
    targetDurationMs: z.number().int().min(1000).max(600000).optional(),
    width: z.number().int().min(320).max(4096).optional(),
    height: z.number().int().min(320).max(4096).optional(),
    channel: z.string().min(2).optional(),
  }).superRefine((value, ctx) => {
    if ((value.width == null) !== (value.height == null))
      ctx.addIssue({ code: "custom", message: "deliverable width and height must be supplied together" });
  }),
  creativeConcept: z.object({
    emotionalPromise: z.string().min(8),
    governingIdea: z.string().min(8),
    tension: z.string().min(8),
    resolution: z.string().min(8),
    visualThesis: z.string().min(8),
    soundThesis: z.string().min(8).optional(),
  }),
  productionApproach: z.object({
    requirements: z.array(z.object({
      id,
      description: z.string().min(8),
      importance: z.enum(["must", "should", "could"]),
      capabilityId: z.enum(CAPABILITY_IDS),
      support: z.enum(["native", "asset-assisted", "unsupported"]),
      approach: z.string().min(8),
      acceptanceTest: z.string().min(8),
      assetPath: projectAssetPath.optional(),
      risk: z.string().min(8).optional(),
    })).min(1),
  }),
  trace: z.object({
    intakeProjectId: id,
    objective: z.object({
      primary: z.string().min(8),
      audience: z.string().min(4),
      singleMessage: z.string().min(4),
    }),
    constraints: z.object({
      mustInclude: z.array(z.string().min(2)).default([]),
      mustAvoid: z.array(z.string().min(2)).default([]),
      legal: z.array(z.string().min(2)).default([]),
      accessibility: z.array(z.string().min(2)).default([]),
    }),
    sourceIds: z.array(id).min(1),
    preferenceIds: z.array(id).default([]),
    brandConstraintIds: z.array(id).default([]),
    assumptionIds: z.array(id).default([]),
  }),
  scenes: z.array(SceneDirection).min(1),
}).superRefine((value, ctx) => {
  const unique = (values: string[], path: Array<string | number>) => {
    const seen = new Set<string>();
    values.forEach((entry, index) => {
      if (seen.has(entry)) ctx.addIssue({ code: "custom", path: [...path, index], message: `duplicate trace id ${entry}` });
      seen.add(entry);
    });
  };
  unique(value.trace.sourceIds, ["trace", "sourceIds"]);
  unique(value.trace.preferenceIds, ["trace", "preferenceIds"]);
  unique(value.trace.brandConstraintIds, ["trace", "brandConstraintIds"]);
  unique(value.trace.assumptionIds, ["trace", "assumptionIds"]);
  unique(value.productionApproach.requirements.map((entry) => entry.id), ["productionApproach", "requirements"]);
  const capabilitySupport = new Map(CAPABILITIES.map((entry) => [entry.id, entry.support]));
  value.productionApproach.requirements.forEach((entry, index) => {
    const path = ["productionApproach", "requirements", index] as Array<string | number>;
    if (entry.support !== capabilitySupport.get(entry.capabilityId))
      ctx.addIssue({ code: "custom", path: [...path, "support"], message: `${entry.capabilityId} support must match the capability registry` });
    if (entry.importance === "must" && entry.support === "unsupported")
      ctx.addIssue({ code: "custom", path, message: "unsupported must-have blocks Direction approval" });
    if (entry.support === "asset-assisted" && !entry.assetPath)
      ctx.addIssue({ code: "custom", path: [...path, "assetPath"], message: "asset-assisted requirement needs a planned project-local asset path" });
  });
  const sceneIds = new Set<string>();
  value.scenes.forEach((scene, index) => {
    if (sceneIds.has(scene.id))
      ctx.addIssue({ code: "custom", path: ["scenes", index, "id"], message: `duplicate directed beat id ${scene.id}` });
    sceneIds.add(scene.id);
    unique(scene.sourceIds, ["scenes", index, "sourceIds"]);
    unique(scene.preferenceIds, ["scenes", index, "preferenceIds"]);
  });
});
export type DirectionT = z.infer<typeof Direction>;

// ── Tier 1.5: Storyboard ──────────────────────────────────────────────────
const storyboardElementType = z.enum([
  "text", "shape", "image", "video", "lottie", "figure", "cursor", "particles",
  "scene3d", "shader", "canvas", "stat", "chart-bar",
]);

export const StoryboardShot = z.object({
  id,
  directionBeatId: id,
  reason: z.string().min(8),
  whyNow: z.string().min(8),
  shotIntent: z.string().min(8),
  sourceIds: z.array(id).min(1),
  preferenceIds: z.array(id).default([]),
  hero: z.object({
    description: z.string().min(4),
    elementType: storyboardElementType.optional(),
  }).optional(),
  composition: z.object({
    layout: z.string().min(4),
    hierarchy: z.string().min(4),
    negativeSpace: z.string().min(4),
  }),
  camera: z.object({
    movement: z.enum(["locked", "push", "pull", "pan", "tilt", "orbit", "ui-follow", "other"]),
    reason: z.string().min(8),
  }),
  typography: z.object({
    intent: z.string().min(4),
    onScreenCopy: z.array(z.string().min(1)).max(10).default([]),
  }),
  colorIntent: z.string().min(4),
  audioIntent: z.string().min(4).optional(),
  targetDurationMs: z.number().int().min(500).max(20000),
  transition: z.object({
    intent: z.string().min(4),
    preferredType: transition.optional(),
  }),
});

export const Storyboard = z.object({
  storyboardVersion: z.literal(STORYBOARD_VERSION),
  tier: z.literal("storyboard"),
  title: z.string().min(1),
  register,
  directionId: id,
  deliverable: z.object({
    targetDurationMs: z.number().int().min(1000).max(600000).optional(),
    width: z.number().int().min(320).max(4096).optional(),
    height: z.number().int().min(320).max(4096).optional(),
    channel: z.string().min(2).optional(),
  }).superRefine((value, ctx) => {
    if ((value.width == null) !== (value.height == null))
      ctx.addIssue({ code: "custom", message: "deliverable width and height must be supplied together" });
  }),
  shots: z.array(StoryboardShot).min(1).max(60),
}).superRefine((value, ctx) => {
  const shotIds = new Set<string>();
  value.shots.forEach((shot, index) => {
    if (shotIds.has(shot.id))
      ctx.addIssue({ code: "custom", path: ["shots", index, "id"], message: `duplicate storyboard shot id ${shot.id}` });
    shotIds.add(shot.id);
    if (new Set(shot.sourceIds).size !== shot.sourceIds.length)
      ctx.addIssue({ code: "custom", path: ["shots", index, "sourceIds"], message: "shot source IDs must be unique" });
    if (new Set(shot.preferenceIds).size !== shot.preferenceIds.length)
      ctx.addIssue({ code: "custom", path: ["shots", index, "preferenceIds"], message: "shot preference IDs must be unique" });
  });
});
export type StoryboardT = z.infer<typeof Storyboard>;

// ── Tier 2: Score — shared pieces ─────────────────────────────────────────
const Anchor = z.enum([
  "center",
  "top-left",
  "top",
  "top-right",
  "left",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
]);

/** Position on a 100×100 unit stage; anchor defines the reference point. */
const Position = z.object({
  anchor: Anchor.default("center"),
  x: z.number().min(-20).max(120).optional(), // stage units; omit → anchor default
  y: z.number().min(-20).max(120).optional(),
});

/** ADR-0042: deterministic browser-native compositing. This stays typed and
 * dependency-free instead of accepting arbitrary CSS strings. */
const FilterOperation = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("blur"), px: z.number().min(0).max(200) }).strict(),
  z.object({ kind: z.literal("brightness"), amount: z.number().min(0).max(4) }).strict(),
  z.object({ kind: z.literal("contrast"), amount: z.number().min(0).max(4) }).strict(),
  z.object({ kind: z.literal("saturate"), amount: z.number().min(0).max(4) }).strict(),
  z.object({ kind: z.literal("hue-rotate"), deg: z.number().min(-360).max(360) }).strict(),
  z.object({ kind: z.literal("grayscale"), amount: z.number().min(0).max(1) }).strict(),
  z.object({ kind: z.literal("sepia"), amount: z.number().min(0).max(1) }).strict(),
]);
const ClipShape = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("inset"),
    top: z.number().min(0).max(100).default(0),
    right: z.number().min(0).max(100).default(0),
    bottom: z.number().min(0).max(100).default(0),
    left: z.number().min(0).max(100).default(0),
    radius: z.number().min(0).max(50).default(0),
  }).strict(),
  z.object({
    kind: z.literal("circle"),
    radius: z.number().min(0).max(100),
    x: z.number().min(0).max(100).default(50),
    y: z.number().min(0).max(100).default(50),
  }).strict(),
  z.object({
    kind: z.literal("ellipse"),
    radiusX: z.number().min(0).max(100),
    radiusY: z.number().min(0).max(100),
    x: z.number().min(0).max(100).default(50),
    y: z.number().min(0).max(100).default(50),
  }).strict(),
  z.object({
    kind: z.literal("polygon"),
    points: z.array(z.object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    }).strict()).min(3).max(32),
  }).strict(),
]);
const Matte = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("asset"),
    src: projectAssetPath.refine(
      (value) => /\.(?:png|jpe?g|webp|svg)$/i.test(value),
      "matte asset must be PNG, JPEG, WebP, or SVG",
    ),
    assetUse: AssetUse.optional(),
    mode: z.enum(["alpha", "luminance"]).default("alpha"),
    fit: z.enum(["cover", "contain", "stretch"]).default("cover"),
    positionX: z.number().min(0).max(100).default(50),
    positionY: z.number().min(0).max(100).default(50),
  }).strict(),
  z.object({
    kind: z.literal("linear-gradient"),
    angleDeg: z.number().min(-360).max(360).default(90),
    stops: z.array(z.object({
      offset: z.number().min(0).max(1),
      opacity: z.number().min(0).max(1),
    }).strict()).min(2).max(8),
  }).strict(),
  z.object({
    kind: z.literal("radial-gradient"),
    x: z.number().min(0).max(100).default(50),
    y: z.number().min(0).max(100).default(50),
    stops: z.array(z.object({
      offset: z.number().min(0).max(1),
      opacity: z.number().min(0).max(1),
    }).strict()).min(2).max(8),
  }).strict(),
]).superRefine((value, ctx) => {
  if (value.kind === "asset") return;
  for (let index = 1; index < value.stops.length; index++) {
    if (value.stops[index].offset <= value.stops[index - 1].offset)
      ctx.addIssue({ code: "custom", path: ["stops", index, "offset"], message: "matte stop offsets must be strictly increasing" });
  }
});
const Compositing = z.object({
  opacity: z.number().min(0).max(1).default(1),
  blendMode: z.enum([
    "normal", "multiply", "screen", "overlay", "darken", "lighten",
    "color-dodge", "color-burn", "hard-light", "soft-light", "difference",
    "exclusion", "hue", "saturation", "color", "luminosity", "plus-lighter",
  ]).default("normal"),
  isolation: z.boolean().default(false),
  filters: z.array(FilterOperation).max(8).default([]),
  clip: ClipShape.optional(),
  matte: Matte.optional(),
}).strict().superRefine((value, ctx) => {
  const clip = value.clip;
  if (clip?.kind === "inset" && (clip.left + clip.right >= 100 || clip.top + clip.bottom >= 100))
    ctx.addIssue({ code: "custom", path: ["clip"], message: "clip inset must preserve a positive visible area" });
  if (clip?.kind === "circle" && clip.radius <= 0)
    ctx.addIssue({ code: "custom", path: ["clip", "radius"], message: "clip circle radius must be positive" });
  if (clip?.kind === "ellipse" && (clip.radiusX <= 0 || clip.radiusY <= 0))
    ctx.addIssue({ code: "custom", path: ["clip"], message: "clip ellipse radii must be positive" });
  if (clip?.kind === "polygon") {
    const area = Math.abs(clip.points.reduce((sum, point, index) => {
      const next = clip.points[(index + 1) % clip.points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0)) / 2;
    if (area < 0.01)
      ctx.addIssue({ code: "custom", path: ["clip", "points"], message: "clip polygon must preserve a positive visible area" });
  }
  if (value.matte && value.matte.kind !== "asset" && value.matte.stops.every((stop) => stop.opacity <= 0))
    ctx.addIssue({ code: "custom", path: ["matte", "stops"], message: "gradient matte must preserve some visible area" });
});
const compositing = Compositing.default({
  opacity: 1,
  blendMode: "normal",
  isolation: false,
  filters: [],
});

const TextElement = z.object({
  type: z.literal("text"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("support"),
  textRole: typeRole,
  content: z.string().min(1),
  color: z.enum(["text", "text-dim", "primary", "accent", "on-media"]).default("text"),
  maxWidth: z.number().min(10).max(100).optional(), // stage units
  align: z.enum(["left", "center", "right"]).default("center"),
  /** ADR-0045: bounded optical override. Type roles remain the default system;
   * treatments require a reason and never admit raw CSS. */
  treatment: z.object({
    reason,
    sizePx1080: z.number().min(12).max(240).optional(),
    lineHeight: z.number().min(0.8).max(2).optional(),
    weight: z.number().int().min(300).max(700).optional(),
    trackingEm: z.number().min(-0.08).max(0.2).optional(),
    case: z.enum(["preserve", "upper", "lower"]).default("preserve"),
    wrap: z.enum(["normal", "balance", "nowrap"]).default("normal"),
  }).strict().optional(),
  position: Position.default({ anchor: "center" }),
  compositing,
});

const ShapeElement = z.object({
  type: z.literal("shape"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("ambient"),
  shape: z.enum(["rect", "line", "circle", "gradient-field"]),
  color: z.enum(["primary", "accent", "surface", "text-dim"]).default("surface"),
  opacity: z.number().min(0).max(1).default(1),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(0).max(140).default(20),
  height: z.number().min(0).max(140).default(20),
  radius: z.number().min(0).max(50).default(0), // corner radius, stage units
  compositing,
});

const ImageElement = z.object({
  type: z.literal("image"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("support"),
  // Project-relative path only. Remote URLs are forbidden by ADR-0006: the render
  // path never touches the network — acquisition is `chitra fetch`/`chitra snap`.
  src: projectAssetPath,
  assetUse: AssetUse.optional(),
  fit: z.enum(["cover", "contain"]).default("cover"),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(1).max(140).default(100),
  height: z.number().min(1).max(140).default(100),
  radius: z.number().min(0).max(50).default(0),
  scrim: z.number().min(0).max(0.8).default(0), // darkening overlay for text legibility
  compositing,
});

const VideoElement = z.object({
  type: z.literal("video"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("hero"),
  // Same hermetic rule as images (ADR-0006/0007): project-relative only.
  src: projectAssetPath,
  assetUse: AssetUse.optional(),
  startMs: z.number().int().min(0).default(0), // offset into the source clip
  fit: z.enum(["cover", "contain"]).default("cover"),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(1).max(140).default(100),
  height: z.number().min(1).max(140).default(100),
  radius: z.number().min(0).max(50).default(0),
  scrim: z.number().min(0).max(0.8).default(0),
  compositing,
});

/** ADR-0043: offline, seek-driven vector animation import. The runtime and JSON
 * are inlined by the compiler; the Score never admits user JavaScript. */
const LottieElement = z.object({
  type: z.literal("lottie"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("support"),
  src: projectAssetPath.refine((value) => /\.json$/i.test(value), "lottie source must be JSON"),
  assetUse: AssetUse.optional(),
  fit: z.enum(["contain", "cover", "stretch"]).default("contain"),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(1).max(140).default(40),
  height: z.number().min(1).max(140).default(40),
  playback: z.object({
    startMs: z.number().int().min(0).max(19950).default(0),
    durationMs: z.number().int().min(50).max(20000).optional(),
    startFrame: z.number().min(0).max(1_000_000).optional(),
    endFrame: z.number().min(0).max(1_000_000).optional(),
    iterations: z.number().int().min(1).max(20).default(1),
    direction: z.enum(["normal", "reverse", "alternate"]).default("normal"),
  }).strict().default({ startMs: 0, iterations: 1, direction: "normal" }),
  compositing,
}).superRefine((value, ctx) => {
  if (value.playback.startFrame != null && value.playback.endFrame != null && value.playback.endFrame <= value.playback.startFrame)
    ctx.addIssue({ code: "custom", path: ["playback", "endFrame"], message: "lottie endFrame must be greater than startFrame" });
});

/** ADR-0009/0020: deterministic dot-matrix particle field. Authors pick a
 *  generated formation or supply bounded, ordered custom coordinates. */
const ParticleCoordinate = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
}).strict();
const ParticlePoint = ParticleCoordinate.extend({
  /** ADR-0025: bounded per-dot appearance; absent values preserve uniform fields. */
  size: z.number().min(0.25).max(2).optional(),
  opacity: z.number().min(0.05).max(1).optional(),
});

const ParticlesElement = z.object({
  type: z.literal("particles"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("ambient"),
  formation: z.enum(["grid", "ring", "scatter", "custom"]).default("grid"),
  /** ADR-0020: ordered normalized coordinates for a bounded custom formation. */
  points: z.array(ParticlePoint).min(4).max(400).optional(),
  color: z.enum(["primary", "accent", "text", "on-media"]).default("accent"),
  cols: z.number().int().min(2).max(24).default(8), // grid columns
  rows: z.number().int().min(2).max(24).default(6), // grid rows
  count: z.number().int().min(4).max(400).default(48), // ring/scatter dot count
  radius: z.number().min(5).max(60).default(20), // ring radius, stage units
  dotSize: z.number().min(1).max(40).default(7), // px at 1080
  glow: z.number().min(0).max(4).default(1.5), // shadow-radius multiplier
  seed: z.number().int().min(0).max(99999).default(1),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(5).max(140).default(40),
  height: z.number().min(5).max(140).default(40),
  compositing,
}).superRefine((value, ctx) => {
  if (value.formation === "custom" && !value.points)
    ctx.addIssue({ code: "custom", path: ["points"], message: "custom particle formation requires points" });
  if (value.formation !== "custom" && value.points)
    ctx.addIssue({ code: "custom", path: ["points"], message: "particle points are only valid with formation custom" });
});

/** ADR-0008: agent-authored UI mockup — a sandboxed, token-themed HTML fragment.
 *  Scripts/handlers/external refs are stripped at compile; gates run on its pixels. */
const FigureElement = z.object({
  type: z.literal("figure"),
  id,
  role: z.enum(["hero", "support"]).default("hero"),
  src: projectAssetPath.refine((value) => value.endsWith(".html"), "figure src must be an .html fragment"),
  assets: z.array(z.object({ src: projectAssetPath, assetUse: AssetUse })).max(32).default([]),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(5).max(140).default(60),
  height: z.number().min(5).max(140).default(60),
  radius: z.number().min(0).max(50).default(0),
  shadow: z.boolean().default(true), // soft elevation, theme-aware
  compositing,
}).superRefine((value, ctx) => {
  const seen = new Set<string>();
  value.assets.forEach((asset, index) => {
    if (seen.has(asset.src)) ctx.addIssue({ code: "custom", path: ["assets", index, "src"], message: `duplicate figure asset ${asset.src}` });
    seen.add(asset.src);
  });
});

/** ADR-0008: stylized pointer for staged interaction moments. */
const CursorElement = z.object({
  type: z.literal("cursor"),
  id,
  role: z.literal("support").default("support"),
  variant: z.enum(["arrow", "hand"]).default("arrow"),
  position: Position.default({ anchor: "center" }),
  scale: z.number().min(0.6).max(2).default(1),
  compositing,
});

/** ADR-0010: real 3D via a curated Three.js scene driven by our seek clock.
 *  Authors pick a primitive + params; we own the scene code (no user script). */
const Scene3dElement = z.object({
  type: z.literal("scene3d"),
  id,
  role: z.enum(["hero", "support"]).default("hero"),
  primitive: z.enum(["card", "coin", "slab"]).default("card"),
  frontTexture: projectAssetPath.refine(
    (value) => /\.(?:png|jpe?g|webp)$/i.test(value),
    "scene3d frontTexture must be PNG, JPEG, or WebP"
  ).optional(),
  frontTextureAssetUse: AssetUse.optional(),
  // Palette-driven look; hexes resolved from style at compile.
  baseColor: z.enum(["surface", "primary", "accent", "text"]).default("surface"),
  envTint: z.enum(["primary", "accent", "neutral"]).default("accent"),
  metalness: z.number().min(0).max(1).default(0.5),
  roughness: z.number().min(0.05).max(1).default(0.3),
  spinDeg: z.number().min(0).max(40).default(16), // gentle oscillation amplitude, degrees
  tiltDeg: z.number().min(-30).max(30).default(12),
  exposure: z.number().min(0.5).max(2.5).default(1.4),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(10).max(140).default(70),
  height: z.number().min(10).max(140).default(50),
  compositing,
}).superRefine((value, ctx) => {
  if (value.frontTexture && value.primitive === "coin")
    ctx.addIssue({ code: "custom", path: ["frontTexture"], message: "scene3d coin front textures are unsupported" });
  if (value.frontTextureAssetUse && !value.frontTexture)
    ctx.addIssue({ code: "custom", path: ["frontTextureAssetUse"], message: "frontTextureAssetUse requires frontTexture" });
});

const StatElement = z.object({
  type: z.literal("stat"),
  id,
  role: z.enum(["hero", "support"]).default("hero"),
  value: z.number(),
  format: z.enum(["plain", "percent", "compact", "currency-usd"]).default("plain"),
  decimals: z.number().int().min(0).max(2).default(0),
  label: z.string().optional(),
  color: z.enum(["text", "primary", "accent"]).default("text"),
  position: Position.default({ anchor: "center" }),
  compositing,
});

const ChartBarElement = z.object({
  type: z.literal("chart-bar"),
  id,
  role: z.enum(["hero", "support"]).default("hero"),
  series: z
    .array(z.object({ label: z.string(), value: z.number().min(0) }))
    .min(2)
    .max(8),
  highlight: z.number().int().min(0).optional(), // index of emphasized bar
  position: Position.default({ anchor: "center" }),
  width: z.number().min(20).max(100).default(60),
  height: z.number().min(10).max(80).default(40),
  compositing,
});

/** ADR-0021/0042: reference-addressed local composition. Children remain in
 * the scene's flat registry for stable selectors and asset provenance, while
 * nested groups establish bounded local coordinate systems. */
const GroupElement = z.object({
  type: z.literal("group"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("support"),
  children: z.array(id).min(1).max(32),
  position: Position.default({ anchor: "center" }),
  width: z.number().min(1).max(140).default(100),
  height: z.number().min(1).max(140).default(100),
  /** ADR-0045: browser-native deterministic layout inside a local composition.
   * Child position is authoritative only for `free`. */
  layout: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("free") }).strict(),
    z.object({
      kind: z.literal("stack"),
      axis: z.enum(["horizontal", "vertical"]),
      itemSizing: z.enum(["intrinsic", "equal"]).default("intrinsic"),
      gap: z.number().min(0).max(20).default(2),
      padding: z.number().min(0).max(20).default(0),
      align: z.enum(["start", "center", "end", "stretch"]).default("center"),
      justify: z.enum(["start", "center", "end", "space-between"]).default("start"),
    }).strict(),
    z.object({
      kind: z.literal("grid"),
      columns: z.number().int().min(1).max(12),
      columnGap: z.number().min(0).max(20).default(2),
      rowGap: z.number().min(0).max(20).default(2),
      padding: z.number().min(0).max(20).default(0),
      align: z.enum(["start", "center", "end", "stretch"]).default("stretch"),
      justify: z.enum(["start", "center", "end", "stretch"]).default("stretch"),
    }).strict(),
  ]).default({ kind: "free" }),
  overflow: z.enum(["visible", "hidden"]).default("visible"),
  compositing,
}).superRefine((value, ctx) => {
  const seen = new Set<string>();
  value.children.forEach((childId, index) => {
    if (seen.has(childId))
      ctx.addIssue({ code: "custom", path: ["children", index], message: `duplicate composition child ${childId}` });
    seen.add(childId);
  });
});

const ShaderElement = z.object({
  type: z.literal("shader"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("ambient"),
  width: z.number().min(2).max(100).default(100),
  height: z.number().min(2).max(100).default(100),
  radius: z.number().min(0).max(50).default(0),
  fragmentSrc: z.string().min(20).max(16000),
  seed: z.number().int().min(0).default(1),
  position: Position.default({ anchor: "center" }),
  compositing,
});

const FORBIDDEN_CANVAS_PATTERN = /\b(?:fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB)\b|\bimport\s*\(|document\.cookie/i;

const CanvasElement = z.object({
  type: z.literal("canvas"),
  id,
  role: z.enum(["hero", "support", "ambient"]).default("hero"),
  width: z.number().min(2).max(100).default(100),
  height: z.number().min(2).max(100).default(100),
  radius: z.number().min(0).max(50).default(0),
  drawBody: z.string().min(10).max(16000).refine(
    (code) => !FORBIDDEN_CANVAS_PATTERN.test(code),
    "canvas drawBody must be deterministic and cannot access network, storage, cookies, or dynamic imports"
  ),
  seed: z.number().int().min(0).default(1),
  position: Position.default({ anchor: "center" }),
  compositing,
});

export const Element = z.discriminatedUnion("type", [
  TextElement,
  ShapeElement,
  ImageElement,
  VideoElement,
  LottieElement,
  FigureElement,
  CursorElement,
  ParticlesElement,
  Scene3dElement,
  ShaderElement,
  CanvasElement,
  StatElement,
  ChartBarElement,
  GroupElement,
]);
export type ElementT = z.infer<typeof Element>;

// ── Choreography ───────────────────────────────────────────────────────────
/** Relational timing: after scene-start or a named animation, plus offset. */
const At = z.object({
  after: z.union([z.literal("scene-start"), id]).default("scene-start"),
  offsetMs: z.number().int().min(0).max(10000).default(0),
  /** ADR-0011: fire at detected beat index N (absolute, from audio.music.beats),
   *  converted to scene-relative at compile. Overrides `after` when present. */
  onBeat: z.number().int().min(0).max(1999).optional(),
  /** ADR-0044: exact ID in audio.narration.words. The word clock is global;
   * the compiler converts it to this animation's scene-relative time. */
  onNarrationWord: id.optional(),
}).superRefine((value, ctx) => {
  if (value.onBeat != null && value.onNarrationWord != null)
    ctx.addIssue({ code: "custom", message: "animation timing cannot combine onBeat with onNarrationWord" });
});

const Stagger = z.object({
  eachMs: z.number().int().min(10).max(60), // MO-CHOR-1 cap encoded in schema
  from: z.enum(["start", "center", "end"]).default("start"),
});

/** ADR-0013: an exact, frame-addressed transform state. Values are deliberately
 *  typed and bounded; this is not an arbitrary GSAP/JavaScript escape hatch. */
const TransformKeyframe = z
  .object({
    frame: z.number().int().min(0).max(1200), // max scene: 20s × 60fps
    x: z.number().min(-200).max(200).optional(), // stage-unit offset
    y: z.number().min(-200).max(200).optional(),
    scale: z.number().min(0.01).max(20).optional(),
    scaleX: z.number().min(0.01).max(20).optional(),
    scaleY: z.number().min(0.01).max(20).optional(),
    rotationXDeg: z.number().min(-1440).max(1440).optional(),
    rotationYDeg: z.number().min(-1440).max(1440).optional(),
    rotationZDeg: z.number().min(-1440).max(1440).optional(),
    opacity: z.number().min(0).max(1).optional(),
    perspectivePx: z.number().min(100).max(5000).optional(),
    origin: Anchor.optional(),
    easing: easingToken.optional(), // easing of the segment arriving here
  })
  .refine(
    (k) =>
      k.x != null || k.y != null || k.scale != null || k.scaleX != null ||
      k.scaleY != null || k.rotationXDeg != null || k.rotationYDeg != null ||
      k.rotationZDeg != null || k.opacity != null || k.perspectivePx != null ||
      k.origin != null,
    { message: "a keyframe must set at least one transform/compositing property" }
  )
  .refine((k) => k.scale == null || (k.scaleX == null && k.scaleY == null), {
    message: "a keyframe cannot combine uniform scale with axis scale",
  });

const KeyframeTrack = z
  .array(TransformKeyframe)
  .min(2)
  .max(1201)
  .superRefine((frames, ctx) => {
    if (frames[0]?.frame !== 0)
      ctx.addIssue({ code: "custom", path: [0, "frame"], message: "a keyframe track must begin at frame 0" });
    for (let i = 1; i < frames.length; i++) {
      if (frames[i].frame <= frames[i - 1].frame)
        ctx.addIssue({ code: "custom", path: [i, "frame"], message: "keyframe indices must be strictly increasing" });
    }
  });

/** ADR-0028: bounded state inside Chitra's curated Three.js subject. */
const ThreeVector = z.object({
  x: z.number().min(-50).max(50).optional(),
  y: z.number().min(-50).max(50).optional(),
  z: z.number().min(-50).max(50).optional(),
}).strict().refine((value) => value.x != null || value.y != null || value.z != null, "a 3D vector must set at least one axis");
const ThreeRotation = z.object({
  x: z.number().min(-1440).max(1440).optional(),
  y: z.number().min(-1440).max(1440).optional(),
  z: z.number().min(-1440).max(1440).optional(),
}).strict().refine((value) => value.x != null || value.y != null || value.z != null, "a 3D rotation must set at least one axis");
const ThreeScale = z.object({
  x: z.number().min(0.01).max(20).optional(),
  y: z.number().min(0.01).max(20).optional(),
  z: z.number().min(0.01).max(20).optional(),
}).strict().refine((value) => value.x != null || value.y != null || value.z != null, "a 3D scale must set at least one axis");
const ThreeKeyframe = z.object({
  frame: z.number().int().min(0).max(1200),
  mesh: z.object({ position: ThreeVector.optional(), rotationDeg: ThreeRotation.optional(), scale: ThreeScale.optional() }).strict().optional(),
  camera: z.object({ position: ThreeVector.optional(), fov: z.number().min(10).max(100).optional() }).strict().optional(),
  keyLight: z.object({ position: ThreeVector.optional(), intensity: z.number().min(0).max(20).optional() }).strict().optional(),
  fillLight: z.object({ position: ThreeVector.optional(), intensity: z.number().min(0).max(20).optional() }).strict().optional(),
  exposure: z.number().min(0.25).max(5).optional(),
  easing: easingToken.optional(),
}).strict().refine((value) => value.mesh || value.camera || value.keyLight || value.fillLight || value.exposure != null, {
  message: "a three keyframe must set at least one internal 3D property",
});
const ThreeKeyframeTrack = z.array(ThreeKeyframe).min(2).max(1201).superRefine((frames, ctx) => {
  if (frames[0]?.frame !== 0)
    ctx.addIssue({ code: "custom", path: [0, "frame"], message: "a three keyframe track must begin at frame 0" });
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].frame <= frames[i - 1].frame)
      ctx.addIssue({ code: "custom", path: [i, "frame"], message: "three keyframe indices must be strictly increasing" });
  }
});

export const Animation = z.object({
  id,
  /** Element id; group prefix with trailing '*'; or `figureId/innerId` to
   *  choreograph an element INSIDE a figure fragment (ADR-0008 nested comps).
   *  Inner ids are author-defined in the fragment; unresolved selectors fail
   *  loudly at session open (missingTargets). */
  target: z
    .string()
    .regex(/^[a-z][a-z0-9-]*(\*|\/[a-z][a-z0-9-]*)?$/, "target is an element id, a group prefix ending in *, or figureId/innerId"),
  preset: presetName,
  duration: durationToken.optional(), // defaults from preset
  easing: easingToken.optional(), // defaults from preset
  at: At.default({ after: "scene-start", offsetMs: 0 }),
  stagger: Stagger.optional(),
  distance: z.number().min(1).max(60).optional(), // travel in stage units (slide/fade-up/drift)
  direction: z.enum(["up", "down", "left", "right"]).optional(),
  /** ADR-0008: cursor-move only (gated IR-CUR-1) — the sole waypoint surface in the IR. */
  waypoints: z
    .array(z.object({ x: z.number().min(-20).max(120), y: z.number().min(-20).max(120) }))
    .min(1)
    .max(8)
    .optional(),
  /** ADR-0009: particle-morph only (gated MO-PART-1) — target formation for a dot field. */
  morphTo: z.enum(["grid", "ring", "scatter", "custom"]).optional(),
  /** ADR-0020: destination coordinates for morphTo custom. A custom source may
   *  omit these to return to its own ordered base points. */
  morphPoints: z.array(ParticleCoordinate).min(4).max(400).optional(),
  /** ADR-0013: only valid with `keyframe-track`; MO-KEY-1 enforces the pairing,
   *  explicit reason, and scene bounds. */
  keyframes: KeyframeTrack.optional(),
  /** ADR-0028: typed internal scene3d state; paired by MO-3D-2. */
  threeKeyframes: ThreeKeyframeTrack.optional(),
  /** Escape hatch (MO-EASE-1): raw values allowed ONLY with a reason. Flagged by gates. */
  override: z
    .object({ reason, durationMs: z.number().min(50).max(5000).optional(), gsapEase: z.string().optional() })
    .optional(),
  /** ADR-0007: a sound fired at this animation's resolved start (mixed at mux).
   *  Sparse by rule (MO-AUD-3) — hero entrances and transitions, not every move. */
  sfx: z
    .object({
      src: projectAssetPath,
      assetUse: AssetUse.optional(),
      gainDb: z.number().min(-40).max(6).default(-14),
    })
    .optional(),
}).superRefine((value, ctx) => {
  if (value.morphPoints && value.morphTo !== "custom")
    ctx.addIssue({ code: "custom", path: ["morphPoints"], message: "morphPoints require morphTo custom" });
});
export type AnimationT = z.infer<typeof Animation>;

// ── Scene ──────────────────────────────────────────────────────────────────
export const Scene = z.object({
  id,
  reason, // why this scene exists (OpenMontage's best idea)
  durationMs: z.number().int().min(500).max(20000),
  background: z.enum(["bg", "surface", "primary", "image"]).default("bg"),
  backgroundImage: projectAssetPath.optional(),
  backgroundAssetUse: AssetUse.optional(),
  elements: z.array(Element).min(1).max(64),
  /** ADR-0045: authored spatial intent checked against rendered geometry. */
  frame: z.object({
    intent: reason,
    representativeMs: z.number().int().min(0).max(20000).optional(),
    focalTarget: frameTarget,
    readingOrder: z.array(frameTarget).min(1).max(16),
    relationships: z.array(z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("align"),
        id,
        targets: z.array(frameTarget).min(2).max(12),
        edge: z.enum(["left", "center-x", "right", "top", "center-y", "bottom"]),
        tolerancePx: z.number().min(0).max(32).default(2),
      }).strict(),
      z.object({
        kind: z.literal("gap"),
        id,
        from: frameTarget,
        to: frameTarget,
        axis: z.enum(["horizontal", "vertical"]),
        minPx: z.number().min(0).max(4096),
        maxPx: z.number().min(0).max(4096),
      }).strict(),
    ])).max(24).default([]),
  }).strict().optional(),
  choreography: z.array(Animation).default([]),
  transitionOut: z
    .object({ type: transition, duration: durationToken.default("standard") })
    .default({ type: "cut", duration: "standard" }),
}).superRefine((value, ctx) => {
  if (value.background === "image" && !value.backgroundImage)
    ctx.addIssue({ code: "custom", path: ["backgroundImage"], message: "image background requires backgroundImage" });
  if (value.background !== "image" && (value.backgroundImage || value.backgroundAssetUse))
    ctx.addIssue({ code: "custom", path: ["backgroundImage"], message: "backgroundImage and backgroundAssetUse require background image" });
  if (value.backgroundAssetUse && !value.backgroundImage)
    ctx.addIssue({ code: "custom", path: ["backgroundAssetUse"], message: "backgroundAssetUse requires backgroundImage" });
  const elementIds = new Set<string>();
  value.elements.forEach((element, index) => {
    if (elementIds.has(element.id))
      ctx.addIssue({ code: "custom", path: ["elements", index, "id"], message: `duplicate scene element id ${element.id}` });
    elementIds.add(element.id);
    if (element.type === "lottie") {
      if (element.playback.startMs >= value.durationMs)
        ctx.addIssue({ code: "custom", path: ["elements", index, "playback", "startMs"], message: "lottie playback must start before the scene ends" });
      if (element.playback.durationMs != null && element.playback.startMs + element.playback.durationMs > value.durationMs)
        ctx.addIssue({ code: "custom", path: ["elements", index, "playback", "durationMs"], message: "lottie playback must remain within the scene" });
    }
  });
  if (value.frame) {
    if (value.frame.representativeMs != null && value.frame.representativeMs >= value.durationMs)
      ctx.addIssue({ code: "custom", path: ["frame", "representativeMs"], message: "representative frame must occur inside the scene" });
    const targets = [
      value.frame.focalTarget,
      ...value.frame.readingOrder,
      ...value.frame.relationships.flatMap((relationship) =>
        relationship.kind === "align" ? relationship.targets : [relationship.from, relationship.to]),
    ];
    if (new Set(targets).size > 32)
      ctx.addIssue({ code: "custom", path: ["frame"], message: "frame contract may cite at most 32 unique rendered targets" });
    targets.forEach((target) => {
      const root = target.split("/")[0];
      if (!elementIds.has(root))
        ctx.addIssue({ code: "custom", path: ["frame"], message: `frame target ${target} cites missing element ${root}` });
      if (target.includes("/") && value.elements.find((element) => element.id === root)?.type !== "figure")
        ctx.addIssue({ code: "custom", path: ["frame"], message: `nested frame target ${target} requires a figure root` });
    });
    if (new Set(value.frame.readingOrder).size !== value.frame.readingOrder.length)
      ctx.addIssue({ code: "custom", path: ["frame", "readingOrder"], message: "frame reading-order targets must be unique" });
    const relationshipIds = value.frame.relationships.map((relationship) => relationship.id);
    if (new Set(relationshipIds).size !== relationshipIds.length)
      ctx.addIssue({ code: "custom", path: ["frame", "relationships"], message: "frame relationship IDs must be unique" });
    value.frame.relationships.forEach((relationship, index) => {
      if (relationship.kind === "align" && new Set(relationship.targets).size !== relationship.targets.length)
        ctx.addIssue({ code: "custom", path: ["frame", "relationships", index, "targets"], message: "frame alignment targets must be unique" });
      if (relationship.kind === "gap" && relationship.from === relationship.to)
        ctx.addIssue({ code: "custom", path: ["frame", "relationships", index], message: "frame gap endpoints must be distinct" });
      if (relationship.kind === "gap" && relationship.maxPx < relationship.minPx)
        ctx.addIssue({ code: "custom", path: ["frame", "relationships", index, "maxPx"], message: "frame gap maxPx must be greater than or equal to minPx" });
    });
  }
  const animationIds = new Set<string>();
  value.choreography.forEach((animation, index) => {
    if (animationIds.has(animation.id))
      ctx.addIssue({ code: "custom", path: ["choreography", index, "id"], message: `duplicate scene animation id ${animation.id}` });
    animationIds.add(animation.id);
  });
});
export type SceneT = z.infer<typeof Scene>;

// ── Style (resolved house style; styles/ presets produce this) ────────────
const StyleFontAsset = z.object({
  family: FontFamily,
  src: projectAssetPath.refine((value) => value.toLowerCase().endsWith(".woff2"), "custom font must be a local .woff2 file"),
  weight: FontWeight,
  assetUse: AssetUse.optional(),
});

export const Style = z.object({
  name: z.string(),
  palette: z.object({
    bg: hex,
    surface: hex,
    primary: hex,
    accent: hex,
    text: hex,
    textDim: hex,
    onMedia: hex.default("#ffffff"),
  }),
  fonts: z.object({
    display: FontFamily,
    text: FontFamily,
    mono: FontFamily.default("JetBrains Mono"),
  }),
  fontAssets: z.array(StyleFontAsset).max(18).default([]),
  displayWeight: z.number().int().min(100).max(900).default(500),
  textWeight: z.number().int().min(100).max(900).default(400),
  trackingDisplay: z.number().min(-0.08).max(0.40).default(-0.02), // em
  grain: z.number().min(0).max(0.12).default(0), // film-grain opacity
}).superRefine((value, ctx) => {
  const faces = new Set<string>();
  const usedFamilies = new Set([value.fonts.display, value.fonts.text, value.fonts.mono]);
  value.fontAssets.forEach((face, index) => {
    const key = `${face.family}:${face.weight}`;
    if (faces.has(key)) ctx.addIssue({ code: "custom", path: ["fontAssets", index], message: `duplicate custom font face ${key}` });
    faces.add(key);
    if ((BUNDLED_FONT_FAMILIES as readonly string[]).includes(face.family))
      ctx.addIssue({ code: "custom", path: ["fontAssets", index, "family"], message: `bundled family ${face.family} cannot be overridden` });
    if (!usedFamilies.has(face.family))
      ctx.addIssue({ code: "custom", path: ["fontAssets", index, "family"], message: `custom family ${face.family} is not assigned to a typography role` });
  });
  for (const [role, family, weight] of [
    ["display", value.fonts.display, value.displayWeight],
    ["text", value.fonts.text, value.textWeight],
    ["mono", value.fonts.mono, 400],
  ] as const) {
    if ((BUNDLED_FONT_FAMILIES as readonly string[]).includes(family) &&
      !(BUNDLED_FONT_WEIGHTS as Record<string, readonly number[]>)[family].includes(weight))
      ctx.addIssue({ code: "custom", path: ["fonts", role], message: `bundled family ${family} does not include weight ${weight}` });
    else if (!(BUNDLED_FONT_FAMILIES as readonly string[]).includes(family) && !faces.has(`${family}:${weight}`))
      ctx.addIssue({ code: "custom", path: ["fonts", role], message: `custom family ${family} requires declared weight ${weight}` });
  }
});
export type StyleT = z.infer<typeof Style>;

// ── Tier 2 root: Score ─────────────────────────────────────────────────────
const NarrationWord = z.object({
  id,
  text: z.string().min(1).max(120),
  startMs: z.number().int().min(0).max(600000),
  endMs: z.number().int().min(1).max(600000),
}).strict().refine((word) => word.endMs > word.startMs, {
  path: ["endMs"],
  message: "narration word endMs must be greater than startMs",
});

const NarrationTrack = z.object({
  src: projectAssetPath.refine(
    (value) => /\.(?:wav|mp3|m4a|aac|flac|ogg|opus)$/i.test(value),
    "narration source must be WAV, MP3, M4A, AAC, FLAC, OGG, or Opus",
  ),
  assetUse: AssetUse.optional(),
  startMs: z.number().int().min(0).max(600000).default(0),
  gainDb: z.number().min(-24).max(12).default(0),
  script: z.string().min(1).max(30000),
  words: z.array(NarrationWord).min(1).max(4000),
  ducking: z.object({
    threshold: z.number().min(0.001).max(0.5).default(0.02),
    ratio: z.number().min(1).max(20).default(8),
    attackMs: z.number().int().min(1).max(2000).default(20),
    releaseMs: z.number().int().min(10).max(5000).default(250),
  }).strict().default({ threshold: 0.02, ratio: 8, attackMs: 20, releaseMs: 250 }),
}).strict().superRefine((value, ctx) => {
  const ids = new Set<string>();
  value.words.forEach((word, index) => {
    if (ids.has(word.id))
      ctx.addIssue({ code: "custom", path: ["words", index, "id"], message: `duplicate narration word id ${word.id}` });
    ids.add(word.id);
    if (index > 0 && word.startMs < value.words[index - 1].endMs)
      ctx.addIssue({ code: "custom", path: ["words", index, "startMs"], message: "narration words must be ordered and non-overlapping" });
  });
  const normalize = (text: string) => text.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (normalize(value.words.map((word) => word.text).join(" ")) !== normalize(value.script))
    ctx.addIssue({ code: "custom", path: ["words"], message: "narration words must exactly cover the locked script in order" });
});

export const Score = z.object({
  irVersion: z.literal(IR_VERSION),
  tier: z.literal("score"),
  meta: z.object({
    title: z.string().min(1),
    register,
    width: z.number().int().min(320).max(4096).default(1920),
    height: z.number().int().min(320).max(4096).default(1080),
    fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).default(30),
    seed: z.number().int().min(0).default(1),
    safeZone: z.enum(Object.keys(SAFE_ZONES) as [string, ...string[]]).default("16x9-standard"),
    reconstruction: z.object({
      mode: z.enum(["clean-room", "source-assisted"]),
      referenceSourceIds: z.array(id).min(1).refine((ids) => new Set(ids).size === ids.length, "reference source IDs must be unique"),
      reason,
    }).optional(),
    brand: z.object({
      brandId: id,
      brandSystemDigest: z.string().regex(/^[0-9a-f]{64}$/, "Brand System digest is 64 lowercase hex characters"),
    }).optional(),
  }),
  style: Style,
  scenes: z.array(Scene).min(1),
  /** Audio v1: music bed with loudness normalization and an optional declared beat grid. */
  audio: z
    .object({
      music: z
        .object({
          src: projectAssetPath,
          assetUse: AssetUse.optional(),
          gainDb: z.number().min(-30).max(0).default(-6), // pre-normalization trim
          bpm: z.number().min(40).max(220).optional(), // declared tempo → enables MO-AUD-2 beat-cut gate
          firstBeatMs: z.number().int().min(0).default(0), // offset of beat 1 in the music file
          // ADR-0011: detected beat times (ms from start) from `chitra analyze-audio`.
          // Enables at.onBeat — motion snapped to the actual track.
          beats: z.array(z.number().int().min(0)).max(2000).optional(),
          fadeOutMs: z.number().int().min(0).max(5000).default(800),
        })
        .optional(),
      /** ADR-0044: provider-neutral frozen voice plus exact word clock. */
      narration: NarrationTrack.optional(),
    })
    .strict()
    .optional(),
}).superRefine((value, ctx) => {
  const declaredFaces = new Set(value.style.fontAssets.map((face) => `${face.family}:${face.weight}`));
  const validateRenderedFace = (
    family: string,
    weight: number,
    path: (string | number)[],
    description: string,
  ) => {
    const bundled = (BUNDLED_FONT_FAMILIES as readonly string[]).includes(family);
    if (bundled && !(BUNDLED_FONT_WEIGHTS as Record<string, readonly number[]>)[family].includes(weight))
      ctx.addIssue({ code: "custom", path, message: `bundled family ${family} does not include ${description} weight ${weight}` });
    else if (!bundled && !declaredFaces.has(`${family}:${weight}`))
      ctx.addIssue({ code: "custom", path, message: `custom family ${family} requires declared ${description} weight ${weight}` });
  };
  value.scenes.forEach((scene, sceneIndex) => {
    scene.elements.forEach((element, elementIndex) => {
      if (element.type === "stat" && element.label) {
        validateRenderedFace(value.style.fonts.text, 600,
          ["scenes", sceneIndex, "elements", elementIndex, "label"], "stat-label");
        return;
      }
      if (element.type !== "text") return;
      const display = element.textRole === "display" || element.textRole === "headline" || element.textRole === "title";
      const weight = element.treatment?.weight ?? (element.textRole === "kicker" ? 600 : null);
      if (weight == null) return;
      validateRenderedFace(display ? value.style.fonts.display : value.style.fonts.text, weight,
        ["scenes", sceneIndex, "elements", elementIndex, element.treatment?.weight == null ? "textRole" : "treatment", "weight"],
        element.treatment?.weight == null ? `${element.textRole} implicit` : "treatment");
    });
  });
  const narration = value.audio?.narration;
  if (!narration) return;
  const durationMs = value.scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
  const finalWord = narration.words.at(-1);
  if (narration.startMs >= durationMs)
    ctx.addIssue({ code: "custom", path: ["audio", "narration", "startMs"], message: "narration must start before the film ends" });
  if (finalWord && narration.startMs + finalWord.endMs > durationMs)
    ctx.addIssue({ code: "custom", path: ["audio", "narration", "words", narration.words.length - 1, "endMs"], message: "narration word clock must remain within the film" });
});
export type ScoreT = z.infer<typeof Score>;

export type ValidationIssue = { path: string; message: string };

export function validateScore(data: unknown): { ok: true; score: ScoreT } | { ok: false; issues: ValidationIssue[] } {
  const r = Score.safeParse(data);
  if (r.success) return { ok: true, score: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
}

export function validateDirection(data: unknown): { ok: true; direction: DirectionT } | { ok: false; issues: ValidationIssue[] } {
  const r = Direction.safeParse(data);
  if (r.success) return { ok: true, direction: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
}

export function validateStoryboard(data: unknown): { ok: true; storyboard: StoryboardT } | { ok: false; issues: ValidationIssue[] } {
  const result = Storyboard.safeParse(data);
  if (result.success) return { ok: true, storyboard: result.data };
  return {
    ok: false,
    issues: result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
  };
}
