/**
 * Cross-platform FFmpeg / FFprobe binary discovery.
 * Checks explicit env overrides, PATH, and standard Homebrew/system locations
 * so GUI/sandboxed agent shells (which often omit /opt/homebrew/bin) still find
 * installed FFmpeg reliably.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export function ffmpegCandidates(
  name: "ffmpeg" | "ffprobe" = "ffmpeg",
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string[] {
  const envKey = name === "ffmpeg" ? "CHITRA_FFMPEG_PATH" : "CHITRA_FFPROBE_PATH";
  const explicit = env[envKey] ? [env[envKey]!] : [];
  const lookup = platform === "win32" ? "where" : "which";
  const res = spawnSync(lookup, [name], { encoding: "utf8", env });
  const fromPath =
    res.status === 0
      ? (res.stdout || "")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  if (platform === "win32") {
    const roots = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter((v): v is string => !!v);
    return [
      ...explicit,
      ...fromPath,
      ...roots.map((r) => path.join(r, "ffmpeg/bin", `${name}.exe`)),
    ];
  }

  return [
    ...explicit,
    ...fromPath,
    `/opt/homebrew/bin/${name}`,
    `/usr/local/bin/${name}`,
    `/opt/local/bin/${name}`,
    `/usr/bin/${name}`,
  ];
}

export function resolveFfmpegBinary(
  name: "ffmpeg" | "ffprobe" = "ffmpeg",
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  for (const candidate of [...new Set(ffmpegCandidates(name, env, platform))]) {
    if (existsSync(candidate)) return candidate;
  }
  return name;
}
