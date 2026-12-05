/**
 * Universal media inspector (`chitra media-info`).
 * Inspects any local image, video, or audio asset (including external Sora/Veo
 * plates or ElevenLabs narration files) so agents can sync scene durations,
 * resolutions, and SHA-256 provenance without guessing.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import sharp from "sharp";
import { resolveFfmpegBinary } from "../browser/ffmpeg.js";

export interface MediaInfoReport {
  path: string;
  kind: "image" | "video" | "audio" | "unknown";
  bytes: number;
  sha256: string;
  width?: number;
  height?: number;
  durationMs?: number;
  fps?: number;
  codec?: string;
  hasAudio?: boolean;
  hasAlpha?: boolean;
  format?: string;
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".tiff"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".aac", ".m4a", ".ogg", ".flac", ".opus"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v"]);

export async function inspectMediaFile(filePath: string): Promise<MediaInfoReport> {
  const abs = path.resolve(filePath);
  if (!existsSync(abs)) throw new Error(`media file not found: ${abs}`);
  const buf = readFileSync(abs);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const ext = path.extname(abs).toLowerCase();

  if (IMAGE_EXTS.has(ext)) {
    const meta = await sharp(buf).metadata();
    return {
      path: abs,
      kind: "image",
      bytes: buf.length,
      sha256,
      width: meta.width,
      height: meta.height,
      hasAlpha: meta.hasAlpha,
      format: meta.format,
    };
  }

  const ffprobe = resolveFfmpegBinary("ffprobe");
  const probe = spawnSync(
    ffprobe,
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", abs],
    { encoding: "utf8" }
  );
  if (probe.status !== 0) {
    return {
      path: abs,
      kind: VIDEO_EXTS.has(ext) ? "video" : AUDIO_EXTS.has(ext) ? "audio" : "unknown",
      bytes: buf.length,
      sha256,
    };
  }
  const parsed = JSON.parse(probe.stdout) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string; duration?: string }>;
    format?: { duration?: string; format_name?: string };
  };
  const streams = parsed.streams ?? [];
  const v = streams.find((s) => s.codec_type === "video");
  const a = streams.find((s) => s.codec_type === "audio");
  const durSec = Number(parsed.format?.duration ?? v?.duration ?? a?.duration);
  let fps: number | undefined;
  if (v?.r_frame_rate && v.r_frame_rate.includes("/")) {
    const [num, den] = v.r_frame_rate.split("/").map(Number);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) fps = Number((num / den).toFixed(3));
  }

  return {
    path: abs,
    kind: v ? "video" : a ? "audio" : "unknown",
    bytes: buf.length,
    sha256,
    width: v?.width,
    height: v?.height,
    durationMs: Number.isFinite(durSec) ? Math.round(durSec * 1000) : undefined,
    fps,
    codec: v?.codec_name ?? a?.codec_name,
    hasAudio: !!a,
    format: parsed.format?.format_name,
  };
}
