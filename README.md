# Chitra

**Turn any coding agent into a motion-design studio.**

Generative video models struggle with crisp UI text, brand consistency, and surgical edits. Code renderers give agents a timeline with no research tools or visual checks. Chitra bridges that gap: your agent researches real references, authors videos in structured code, verifies every frame against real pixels, and ships reproducible exports — locally, with zero API keys.

---

## Why Chitra

| Approach | Strength | Gap |
| :--- | :--- | :--- |
| **Generative video** *(Sora, Veo, Runway)* | Photorealistic B-roll and textures | Hallucinates UI text; non-deterministic; one word change forces a full re-render. |
| **Code renderers** *(Remotion, Motion Canvas)* | Programmatic frame rendering | No built-in visual research, design checks, or review loop. |
| **Prompt-to-HTML** *(HyperFrames)* | Fast HTML-to-MP4 | Unstructured HTML with no diffable IR, scene caching, or pixel contrast gates. |
| **Chitra** *(MIT)* | **Research + Any Medium + Pixel Checks** | **Live web moodboards, custom shaders/2D canvas/UI/3D/footage, parallel cached renders, pixel verification, surgical `patch`, and built-in `mcp`.** |

---

## What You Can Build

- **Product launches & UI demos:** Capture live screenshots (`snap`), style with any open-source font (`font`), and animate real DOM/SVG interfaces with cursor choreography.
- **Shaders & generative motion:** Render seek-driven WebGL GLSL `shader` scenes, 2D `canvas` visuals, SVG `draw-stroke` paths, and Three.js `scene3d` models.
- **Founder & podcast edits:** Cut talking-head footage by exact transcript words (`transcript-lock`, `edit-render`) and layer crisp titles on top.
- **Multi-format exports:** Reflow 16:9 to `9:16` or `1:1` (`reflow`), export `.mp4`, transparent `--alpha` `.webm`/`.mov`, or looping `.webp`/`.gif`.

---

## Quick Start

Requirements: **Node.js 22.12+**, **FFmpeg** on `PATH`, and Chrome, Chromium, or Edge.

### 1. Install CLI & Agent Skills

```bash
npx --yes chitra-video@next setup
```

Target a specific client with `--agent claude-code | codex | antigravity | cursor | gemini-cli`, or install from source:

```bash
git clone https://github.com/neerajk201999/chitra.git && cd chitra
./scripts/setup.sh
```

### 2. Optional MCP Server (`chitra mcp`)

Add Chitra as a stdio MCP server in Claude Code, Codex, Antigravity, Cursor, or Gemini CLI:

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

### 3. Prompt Your Agent

> Run `chitra doctor` and `chitra schema --compact`. Research visual references for **\<your product or idea\>**, choose the right medium, and build a 20-second video. Iterate with `chitra patch` until `chitra check` passes with 0 hard defects.

---

## How It Works

1. **Research:** `chitra inspire <urls...>` captures 2x screenshots, extracts computed palettes, fonts, and polarity, and builds `moodboard.png` for your agent to inspect. `chitra decompose` extracts cuts and colors from reference videos.
2. **Plan:** Simple prompts go straight to `score.json`. Larger launches can lock constraints (`intake`), test concepts, and verify hero stills before animating.
3. **Build:** Author scenes with text, UI figures, GLSL shaders, 2D canvas, 3D primitives, particles, Lottie, video plates, and audio. Edit surgically with `chitra patch` instead of rewriting whole files.
4. **Check & Preview:** `chitra check` inspects real rendered frames for contrast (WCAG), safe zones, overlap, blank scenes, and frame-to-frame jank. `chitra preview` opens a local 60fps hot-reloading browser player.
5. **Export:** Render in parallel across scenes with SHA-256 scene caching (`chitra render`), or generate a hash-verified release bundle (`chitra release`).

---

## Commands

```bash
# Setup & schema
chitra doctor [--json]                         # check Node, FFmpeg, Chrome, skills, and tools (yt-dlp, whisper, gh)
chitra capabilities --json                     # inspect supported native vs asset-assisted features
chitra schema [--compact | --element shader]   # compact IR reference (~750 tokens)
chitra font "Plus Jakarta Sans"                # download and hash-lock open-source WOFF2 weights locally
chitra patch score.json --set 'scenes[0].durationMs=3200'  # validated surgical edit

# Research & media
chitra inspire <urls...> -o research/          # screenshots + palette/font extraction + moodboard.png
chitra snap <url> -o assets/ui.png             # high-DPI webpage screenshot
chitra fetch <url> -o assets/hero.png          # download image with SHA-256 log
chitra media-info clip.mp4 --json              # inspect dimensions, duration, fps, codec, audio, and SHA-256
chitra decompose ref.mp4 -o style-dna.json     # extract cuts and color profile from a reference video
chitra bed / chitra sfx-kit / chitra analyze-audio  # synthesized audio beds, SFX, and beat detection

# Planning & editing
chitra intake / brand-lock / direction-probes  # lock brief, brand rules, and still comparisons
chitra transcript-lock / edit-render           # word-addressed video cutting with preserved audio
chitra reflow score.json --aspect 9:16 -o social.score.json  # adapt 16:9 <-> 9:16 <-> 1:1

# Preview, check & render
chitra preview score.json                      # 60fps local browser player with safe-zone guides & live reload
chitra check score.json                        # static + rendered-frame pixel checks
chitra frame score.json -t 1500 -o peek.png    # single-frame PNG preview
chitra evidence score.json -o out/evidence     # contact sheet + hero frames + cut strips
chitra render score.json -o out/draft.mp4 -q draft          # parallel cached render
chitra render score.json -o out/overlay.webm --alpha        # transparent overlay (.webm / .mov / .webp / .gif)
chitra release intake.lock.json direction.json storyboard.json score.json -o out/final.mp4 -e out/evidence -r out/release.json
chitra verify-release out/release.json         # verify input, asset, output, and evidence hashes
chitra mcp                                     # start stdio MCP server
```

---

## Repository Structure

- [`AGENTS.md`](AGENTS.md) · [`GEMINI.md`](GEMINI.md) — Agent entry points (Claude Code, Codex, Antigravity, Cursor, Gemini CLI)
- [`skills/`](skills/) — Agent skills (`create-video`, `critique-video`, `video-workflows`)
- [`core/`](core/) — TypeScript engine, compiler, parallel renderer, pixel checks, preview server, and MCP server
- [`examples/`](examples/) — Ready-to-run examples (`launch-film`, `social-short`, `intake`, `brand-system`)
- [`docs/`](docs/) — [Install guide](docs/INSTALL.md), [Motion language](docs/motion/motion-language.md), [Craft model](docs/creative/craft-model.md), [Reference compendium](docs/research/reference-compendium.md), and [ADRs](docs/decisions/README.md)
- [`benchmarks/`](benchmarks/) — Determinism, pixel-check, calibration, and release benchmarks

## Contributing

See [`CLAUDE.md`](CLAUDE.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md). Run the test contract with:

```bash
node scripts/verify.mjs --quick   # build, unit tests, repo links, skill hashes, example checks
node scripts/verify.mjs           # full benchmark suite + runtime probe + package dry-run
```

MIT licensed.
