/**
 * Environment & creative-toolchain readiness doctor (`chitra doctor`).
 * Reports required render dependencies, installed agent skills, and optional
 * research/media power-tools so both humans and coding agents know exactly
 * what is ready and what can be installed to unlock richer workflows.
 */
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { resolveBrowserExecutable } from "../browser/index.js";
import { resolveFfmpegBinary } from "../browser/ffmpeg.js";

export interface DoctorCheck {
  id: string;
  label: string;
  category: "core" | "agent" | "creative-tools";
  required: boolean;
  ok: boolean;
  detail: string;
  installHint?: string;
}

export interface DoctorReport {
  status: "ready" | "degraded" | "blocked";
  platform: NodeJS.Platform;
  nodeVersion: string;
  checks: DoctorCheck[];
}

function cmdOutput(command: string, args: string[]): { ok: boolean; output: string } {
  const res = spawnSync(command, args, { encoding: "utf8" });
  if (res.error || res.status !== 0) return { ok: false, output: "" };
  return { ok: true, output: (res.stdout || res.stderr || "").trim() };
}

function which(command: string): string | null {
  const lookup = process.platform === "win32" ? "where" : "which";
  const res = cmdOutput(lookup, [command]);
  return res.ok ? res.output.split(/\r?\n/)[0]?.trim() || null : null;
}

export function checkNodeVersion(versionStr: string = process.versions.node): { ok: boolean; detail: string } {
  const [maj, min] = versionStr.split(".").map((n) => parseInt(n, 10));
  const ok = maj > 22 || (maj === 22 && min >= 12);
  return { ok, detail: `v${versionStr} (requires >= 22.12)` };
}

export function classifyDoctorStatus(checks: DoctorCheck[]): DoctorReport["status"] {
  if (checks.some((c) => c.required && !c.ok)) return "blocked";
  if (checks.some((c) => !c.required && !c.ok)) return "degraded";
  return "ready";
}

export function runDoctor(opts: { platform?: NodeJS.Platform; homeDir?: string; cwd?: string } = {}): DoctorReport {
  const platform = opts.platform ?? process.platform;
  const home = opts.homeDir ?? os.homedir();
  const cwd = opts.cwd ?? process.cwd();
  const isMac = platform === "darwin";
  const checks: DoctorCheck[] = [];

  // 1. Core: Node.js
  const node = checkNodeVersion();
  checks.push({
    id: "node",
    label: "Node.js runtime",
    category: "core",
    required: true,
    ok: node.ok,
    detail: node.detail,
    installHint: isMac ? "brew install node@22" : "Install Node.js 22.12+ via nvm or nodejs.org",
  });

  // 2. Core: FFmpeg + libx264 + ebur128
  const ffmpegBin = resolveFfmpegBinary("ffmpeg");
  const ff = cmdOutput(ffmpegBin, ["-version"]);
  const ffFirstLine = ff.output.split(/\r?\n/)[0] ?? "not found";
  const ffEncoders = ff.ok ? cmdOutput(ffmpegBin, ["-hide_banner", "-encoders"]).output : "";
  const ffFilters = ff.ok ? cmdOutput(ffmpegBin, ["-hide_banner", "-filters"]).output : "";
  const hasH264 = ffEncoders.includes("libx264");
  const hasLoudness = ffFilters.includes("ebur128");
  checks.push({
    id: "ffmpeg",
    label: "FFmpeg (H.264 + EBU R128)",
    category: "core",
    required: true,
    ok: ff.ok && hasH264 && hasLoudness,
    detail: ff.ok
      ? `${ffFirstLine} (${ffmpegBin})${!hasH264 ? " [missing libx264]" : ""}${!hasLoudness ? " [missing ebur128]" : ""}`
      : "ffmpeg not found on PATH or standard install locations",
    installHint: isMac ? "brew install ffmpeg" : "sudo apt-get install -y ffmpeg",
  });

  // 3. Core: Chromium-family browser
  let browserPath = "";
  let browserOk = false;
  try {
    browserPath = resolveBrowserExecutable();
    browserOk = true;
  } catch (err) {
    browserPath = err instanceof Error ? err.message : String(err);
  }
  checks.push({
    id: "browser",
    label: "Chromium-family browser",
    category: "core",
    required: true,
    ok: browserOk,
    detail: browserPath,
    installHint: isMac
      ? "Install Google Chrome or run: brew install --cask google-chrome"
      : "Install Chromium/Chrome or set CHITRA_BROWSER_PATH=/path/to/chrome",
  });

  // 4. Agent skills presence
  const skillLocations = [
    { name: "Claude Code", dir: path.join(home, ".claude", "skills", "create-video") },
    { name: "Cursor", dir: path.join(home, ".cursor", "skills", "create-video") },
    { name: "Codex", dir: path.join(home, ".codex", "skills", "create-video") },
    { name: "Gemini / Antigravity", dir: path.join(home, ".gemini", "skills", "create-video") },
    { name: "Workspace (.claude)", dir: path.join(cwd, ".claude", "skills", "create-video") },
    { name: "Repo (skills/)", dir: path.join(cwd, "skills", "create-video") },
  ];
  const installedTargets = skillLocations.filter((s) => existsSync(s.dir)).map((s) => s.name);
  checks.push({
    id: "agent-skills",
    label: "Chitra agent skills",
    category: "agent",
    required: false,
    ok: installedTargets.length > 0,
    detail: installedTargets.length > 0 ? `Detected: ${installedTargets.join(", ")}` : "No installed skills detected",
    installHint: "npx --yes chitra-video setup",
  });

  // 5. Optional creative & research power-tools (unlock video reference collection & speech transcription)
  const ytDlp = which("yt-dlp");
  checks.push({
    id: "yt-dlp",
    label: "yt-dlp (reference video collection)",
    category: "creative-tools",
    required: false,
    ok: !!ytDlp,
    detail: ytDlp ?? "not installed (optional: lets agents pull reference videos for `chitra decompose`)",
    installHint: isMac ? "brew install yt-dlp" : "pipx install yt-dlp",
  });

  const whisper = which("whisper") ?? which("whisper-cli");
  checks.push({
    id: "whisper",
    label: "Whisper CLI (word-timed transcription)",
    category: "creative-tools",
    required: false,
    ok: !!whisper,
    detail: whisper ?? "not installed (optional: generates word-level transcripts for `chitra transcript-lock`)",
    installHint: isMac ? "brew install whisper-cpp" : "pipx install openai-whisper",
  });

  const gh = which("gh");
  checks.push({
    id: "gh",
    label: "GitHub CLI (repo research & release)",
    category: "creative-tools",
    required: false,
    ok: !!gh,
    detail: gh ?? "not installed (optional: lets agents inspect repos and brand assets on GitHub)",
    installHint: isMac ? "brew install gh" : "https://cli.github.com/",
  });

  return {
    status: classifyDoctorStatus(checks),
    platform,
    nodeVersion: process.versions.node,
    checks,
  };
}
