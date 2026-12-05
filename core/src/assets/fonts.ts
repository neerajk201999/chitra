/**
 * Project-local open-source font fetcher (`chitra font`).
 * Downloads verified WOFF2 typefaces from Fontsource CDN into `assets/fonts/`
 * and logs provenance in `assets/sources.jsonl` so scores remain 100% offline
 * and byte-deterministic (MO-TYPE-5) without restricting authors to 4 fonts.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BUNDLED_FONT_FAMILIES } from "../brand/index.js";
import { writeAssetLog } from "./index.js";

export interface FetchedFontAsset {
  family: string;
  weight: number;
  src: string;
  sha256: string;
  bytes: number;
  url: string;
}

export interface FontFetchResult {
  family: string;
  slug: string;
  fontAssets: FetchedFontAsset[];
}

export function fontSlug(family: string): string {
  return family
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function fontsourceUrls(family: string, weights: number[]): { weight: number; url: string; fileName: string }[] {
  const slug = fontSlug(family);
  if (!slug) throw new Error("font family name cannot be empty");
  const cleanWeights = [...new Set(weights)].filter((w) => Number.isInteger(w) && w >= 100 && w <= 900 && w % 100 === 0);
  if (cleanWeights.length === 0) throw new Error("provide valid 100-step weights (e.g. 400,500,700)");
  return cleanWeights.map((weight) => ({
    weight,
    url: `https://cdn.jsdelivr.net/fontsource/fonts/${slug}@latest/latin-${weight}-normal.woff2`,
    fileName: `${slug}-${weight}.woff2`,
  }));
}

export async function fetchFontFamily(
  family: string,
  opts: { projectDir?: string; weights?: number[]; outSubdir?: string } = {}
): Promise<FontFetchResult> {
  const trimmed = family.trim();
  if ((BUNDLED_FONT_FAMILIES as readonly string[]).some((b) => b.toLowerCase() === trimmed.toLowerCase())) {
    throw new Error(`"${trimmed}" is already bundled natively in Chitra (no download required)`);
  }
  const projectDir = path.resolve(opts.projectDir ?? ".");
  const outSubdir = opts.outSubdir ?? "assets/fonts";
  const weights = opts.weights?.length ? opts.weights : [400, 500, 600, 700];
  const entries = fontsourceUrls(trimmed, weights);
  const targetDir = path.join(projectDir, outSubdir);
  mkdirSync(targetDir, { recursive: true });

  const fontAssets: FetchedFontAsset[] = [];
  for (const entry of entries) {
    const res = await fetch(entry.url, { headers: { "user-agent": "chitra-font-fetch/1.1" }, redirect: "follow" });
    if (!res.ok) {
      throw new Error(`failed to fetch ${trimmed} weight ${entry.weight} from ${entry.url} (HTTP ${res.status})`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new Error(`downloaded empty font payload for ${trimmed} weight ${entry.weight}`);
    const relPath = path.posix.join(outSubdir.replace(/\\/g, "/"), entry.fileName);
    const absPath = path.join(projectDir, relPath);
    writeFileSync(absPath, buf);
    const sha256 = createHash("sha256").update(buf).digest("hex");
    writeAssetLog(projectDir, {
      out: relPath,
      width: 0,
      height: 0,
      bytes: buf.length,
      sha256,
      source: entry.url,
    });
    fontAssets.push({
      family: trimmed,
      weight: entry.weight,
      src: relPath,
      sha256,
      bytes: buf.length,
      url: entry.url,
    });
  }
  return { family: trimmed, slug: fontSlug(trimmed), fontAssets };
}
