/**
 * Aspect-ratio reflow (`chitra reflow`).
 * Adapts a Score between 16:9 widescreen, 9:16 social portrait, and 1:1 square
 * while preserving scenes, style, assets, and adapting safe zones + wide boxes.
 */
import { validateScore, type ScoreT } from "./schema.js";

export type ReflowAspect = "9:16" | "1:1" | "16:9";

const ASPECT_CONFIG: Record<ReflowAspect, { width: number; height: number; safeZone: "9x16-social" | "16x9-standard"; maxBoxWidth: number }> = {
  "9:16": { width: 1080, height: 1920, safeZone: "9x16-social", maxBoxWidth: 84 },
  "1:1": { width: 1080, height: 1080, safeZone: "16x9-standard", maxBoxWidth: 88 },
  "16:9": { width: 1920, height: 1080, safeZone: "16x9-standard", maxBoxWidth: 96 },
};

export function reflowScore(score: ScoreT, aspect: ReflowAspect): ScoreT {
  const cfg = ASPECT_CONFIG[aspect];
  const next = structuredClone(score) as Record<string, unknown>;
  const meta = next.meta as Record<string, unknown>;
  meta.width = cfg.width;
  meta.height = cfg.height;
  meta.safeZone = cfg.safeZone;

  const scenes = next.scenes as Array<{ elements: Array<Record<string, unknown>> }>;
  for (const scene of scenes) {
    for (const el of scene.elements) {
      if (typeof el.maxWidth === "number" && el.maxWidth > cfg.maxBoxWidth) {
        el.maxWidth = cfg.maxBoxWidth;
      }
      if (typeof el.width === "number" && el.width > cfg.maxBoxWidth && el.role !== "ambient") {
        el.width = cfg.maxBoxWidth;
      }
    }
  }

  const parsed = validateScore(next);
  if (!parsed.ok) {
    throw new Error(`reflow produced invalid score: ${parsed.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  }
  return parsed.score;
}
