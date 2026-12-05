# Chitra

**The open-source creative harness that turns any coding agent into a top 0.1% motion-design studio.**

Generative video models hallucinate UI and cannot obey a brand system. Code renderers give agents a blank canvas with zero taste. **Chitra solves the missing layer**: it gives **Claude Code, Codex, Google Antigravity, Cursor, and Gemini CLI** grounded visual research, liberated multi-medium rendering (UI, GLSL shaders, 2D canvas, 3D, Lottie, footage, generative clips), parallel deterministic rendering, 40+ spatial & temporal pixel gates, and research-backed VLM critique — with **zero API keys and zero hosted lock-in**.

---

## Why Chitra Exists

| Tool | What It Solves | What Breaks |
| :--- | :--- | :--- |
| **Generative Video** *(Sora, Veo, Runway, Kling)* | Cinema textures & photorealistic B-roll | Hallucinates UI text; non-deterministic; changing one word forces a full re-roll. |
| **Code Renderers** *(Remotion, Motion Canvas, Manim)* | Programmatic frame rendering | Blank canvas with **zero taste**, no visual research, no pixel self-verification, no critique loop. |
| **Prompt-to-HTML** *(HyperFrames)* | Fast LLM HTML-to-MP4 | Raw unpatchable HTML; no typed IR, no scene-hash cache, no pixel contrast/overlap gates. |
| **Chitra** *(Open Source, MIT)* | **Taste + Determinism + Any Medium + Self-Verification** | **Grounded research (`inspire`/`decompose`), liberated mediums (`shader`/`canvas`/`figure`/`scene3d`/`video`), parallel cached renders, 40+ pixel gates, surgical `patch`, and built-in `mcp`.** |

---

## Who Uses It & What You Can Build

- **Founders & Product Teams:** Launch films, changelog drops, and interactive product demos grounded in your real UI & brand typography (`chitra inspire`, `chitra snap`, `chitra font`).
- **Design Engineers & Creative Technologists:** Procedural GLSL WebGL shaders (`shader`), seek-driven 2D generative art (`canvas`), kinetic typography (`100..900` weights, `-0.08..0.40em` tracking), SVG path drawing (`draw-stroke`), and deterministic Three.js (`scene3d`).
- **Creators & Video Editors:** Word-addressed talking-head & podcast cuts (`transcript-lock`, `edit-render`), hybrid Sora/Veo B-roll + crisp UI overlays (`media-info`), and instant 9:16 social reflow (`chitra reflow`).
- **Docs & Web Teams:** Transparent overlays (`--alpha` `.webm`/`.mov`) and looping `.webp`/`.gif` hero animations for GitHub READMEs.

---

## Start in 30 Seconds (Any Agent Client)

Requirements: **Node.js 22.12+**, **FFmpeg** on `PATH`, and Chrome, Chromium, or Edge.

### 1. Install CLI + Skills Across All Clients

```bash
npx --yes chitra-video@next setup
```

Target a specific harness if desired: `--agent claude-code | codex | antigravity | cursor | gemini-cli`.

Or from source:

```bash
git clone https://github.com/neerajk201999/chitra.git && cd chitra
./scripts/setup.sh
```

### 2. Optional Built-In MCP Server (`chitra mcp`)

Add Chitra to **Claude Code, Codex, Antigravity, Cursor, or Gemini CLI** via stdio MCP so your agent gets typed JSON tools (`chitra_doctor`, `chitra_schema`, `chitra_patch`, `chitra_check`, `chitra_frame`, `chitra_inspire`, `chitra_media_info`, `chitra_reflow`):

```json
{
  "mcpServers": {
    "chitra": {
      "command": "chitra",
      "args": ["mcp"]
    }
  }
}
```

### 3. Ask Your Agent for Any Film

> Run `chitra doctor` and `chitra schema --compact`. Research visual references for **\<your product or concept\>**, pick the sharpest medium (UI, GLSL shader, 2D canvas, 3D, or footage), and direct a 20-second film. Iterate with `chitra patch` until `chitra check` has 0 hard defects and the critique passes.

---

## Built for Speed & Token Efficiency (Swiss-Knife Architecture)

- **Adaptive Execution Modes:** Simple prompts run in **Express Mode** (straight to `score.json` → `check` → `render`); flagship launches run in **Studio Mode** (grounded `inspire` moodboard → Conceit Gate + 3 Kill Tests → still-first `direction-probes` → `release`); raw clips run in **Footage Mode** (`transcript-lock` → `edit-render`).
- **80–90% Fewer Tokens:** `chitra schema --compact` replaces reading 1,200-line schema files (~750 tokens); `chitra patch` applies surgical JSON diffs without rewriting whole files; `moodboard.png` replaces inspecting 6 separate screenshots.
- **3x–5x Faster Parallel Rendering:** Multi-scene films render across a bounded parallel Chrome worker pool (`--concurrency`), skip unchanged scenes via SHA-256 scene caching, and stream directly to FFmpeg.
- **0.1s Instant Live Player (`chitra preview`):** Scrub at 60fps in your browser with safe-zone guides (`[G]`) and live hot-reload whenever `score.json` changes.
- **40+ Spatial & Temporal Pixel Gates (`chitra check`):** Measures real rendered pixel contrast (WCAG 2.1), safe-zone clipping, overlaps, reading speed, blank frames, and temporal physics (`QE-JANK-1`, `QE-STALL-1`). Hard physics defects block; artistic style choices stay liberated.

---

## Command Reference

```bash
# Readiness & token-saving IR tools
chitra doctor [--json]                         # audit Node, FFmpeg, Chrome, skills & tools (yt-dlp, whisper, gh)
chitra capabilities --json                     # inspect native / asset-assisted / unsupported capabilities
chitra schema [--compact | --element shader]   # ultra-dense Motion IR cheat sheet (~750 tokens)
chitra font "Plus Jakarta Sans" --weights 400,700,900  # fetch & SHA-256 lock any open-source WOFF2 font
chitra patch score.json --set 'scenes[0].durationMs=3200'  # validated surgical JSON patch

# Research, inspiration & resource collection
chitra inspire <urls...> -o research/          # 2x screenshots + live palette/type/polarity + moodboard.png
chitra snap <url> -o assets/ui.png             # capture a clean high-DPI product screenshot
chitra fetch <url> -o assets/hero.png          # download & normalize imagery with SHA-256 provenance
chitra media-info clip.mp4 --json              # probe resolution, durationMs, fps, codec, audio & SHA-256
chitra decompose ref.mp4 -o style-dna.json     # dissect reference video cuts, colors & Style DNA
chitra bed / chitra sfx-kit / chitra analyze-audio  # license-free audio beds, SFX & beat detection

# Direction, footage editing & reflow
chitra intake / brand-lock / direction-probes  # locked briefs, brand rules & still-first search
chitra transcript-lock / edit-render           # word-addressed footage editing preserving clip audio
chitra reflow score.json --aspect 9:16 -o social.score.json  # adapt 16:9 ↔ 9:16 ↔ 1:1

# Preview, gate, render, critique & ship
chitra preview score.json                      # instant 60fps local player with safe-zone HUD & hot-reload
chitra check score.json                        # static + spatial + temporal pixel gates
chitra frame score.json -t 1500 -o peek.png    # single-frame PNG preview in seconds
chitra evidence score.json -o out/evidence     # contact sheet + hero frames + cut strips for VLM critique
chitra render score.json -o out/draft.mp4 -q draft          # parallel cached draft render
chitra render score.json -o out/overlay.webm --alpha        # transparent overlay (.webm / .mov / .webp / .gif)
chitra release intake.lock.json direction.json storyboard.json score.json -o out/final.mp4 -e out/evidence -r out/release.json
chitra verify-release out/release.json         # cryptographically verify inputs, assets, video & evidence
chitra mcp                                     # start stdio MCP server
```

---

## Repository Map

- [`AGENTS.md`](AGENTS.md) · [`GEMINI.md`](GEMINI.md) — Universal client entry points (Claude Code, Codex, Antigravity, Cursor, Gemini CLI)
- [`skills/`](skills/) — Canonical skills (`create-video`, `critique-video`, `video-workflows`)
- [`core/`](core/) — TypeScript engine, Motion IR compiler (`shader`, `canvas`, `scene3d`, `figure`, `lottie`), parallel renderer, gates, preview server & MCP server
- [`examples/`](examples/) — Ready-to-run examples (`launch-film`, `social-short`, `intake`, `brand-system`)
- [`docs/`](docs/) — [Install guide](docs/INSTALL.md), [Motion language](docs/motion/motion-language.md), [Craft model](docs/creative/craft-model.md), [Reference compendium](docs/research/reference-compendium.md), and [ADRs](docs/decisions/README.md)
- [`benchmarks/`](benchmarks/) — Determinism, gate catch-rate, calibration, and release-integrity benchmarks

## Contributing

Maintainers start at [`CLAUDE.md`](CLAUDE.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md). Run the shared acceptance contract with:

```bash
node scripts/verify.mjs --quick   # build, unit tests, repo checks, skill integrity, example gates
node scripts/verify.mjs           # full benchmark suite + runtime probe + npm pack dry-run
```

MIT licensed.
