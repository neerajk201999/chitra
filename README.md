# Chitra

**The AI-native creative harness for cinematic motion-design video.**

Point your coding agent at Chitra and describe the film you want. Chitra gives your agent **taste, visual research, real asset collection, deterministic rendering, and quality gates that refuse slop** — so the output aims at Apple, Linear, Stripe, and A24-grade craft instead of generic "AI video."

No API keys. No hosted service. Your agent thinks, researches, and directs; Chitra handles the pixels, contracts, and proof.

---

## Start in 30 seconds — hand it to your agent

In **Claude Code, Cursor, Codex, Gemini CLI, or Google Antigravity**, paste:

> Install Chitra (`npx --yes chitra-video@next setup`), run `chitra doctor`, read `AGENTS.md`, research the best visual references for **\<your product or idea\>**, and direct a 20-second launch film. Iterate until `chitra check` is green and the critique passes.

Or from a cloned repo:

> Clone `https://github.com/neerajk201999/chitra`, run `./scripts/setup.sh`, read `AGENTS.md`, and build a 20-second launch film for **\<your product or URL\>**.

Your agent handles the entire loop: environment check → visual research & moodboard → conceit & direction → storyboard & still proof → Motion IR score → deterministic render → isolated critique → surgical revision → verified release.

---

## Install & first render (Human CLI)

Requirements: **Node.js 22.12+**, **FFmpeg** on `PATH`, and an installed Chromium-family browser (Chrome, Chromium, or Edge).

### Option A — One-command install (recommended)

```bash
npx --yes chitra-video@next setup
```

Installs the `chitra` CLI globally, installs matching Chitra skills for your detected coding agents (`--agent cursor|claude-code|codex|gemini-cli`), and verifies FFmpeg + Chrome.

### Option B — From source

```bash
git clone https://github.com/neerajk201999/chitra.git && cd chitra
./scripts/setup.sh
```

### Your first video in 60 seconds

```bash
mkdir my-film && cd my-film
chitra doctor                                               # verify toolchain & optional creative tools
chitra init . --style night --register brand-film --title "Launch"
chitra check score.json                                     # 40+ static & rendered-frame quality gates
chitra render score.json -o out/preview.mp4 -q draft        # fast 12fps diagnostic preview
```

See [Install and use Chitra](docs/INSTALL.md) for per-agent plugin setup (Claude Code, Codex, Cursor, Gemini CLI) and [Quickstarts](docs/quickstarts/README.md) for ready-to-use prompts.

---

## How Chitra adds *taste*

Frontier models can already write valid code. What separates forgettable AI output from top 0.1% motion design is **grounded visual research, a real conceit, and an unforgiving critique loop**:

```text
brief + links/footage
   → research & dissect (chitra inspire / decompose / snap / fetch)
   → conceit & kill tests (guessability · no-words · brief-specificity)
   → still-first direction & storyboard (chitra direction-probes / board)
   → Motion IR score + deterministic render (GSAP · SVG · Three.js · Lottie · audio)
   → 40+ quality gates (chitra check) + isolated visual critique (CR-*)
   → surgical revision (≤3 passes) → verified release (chitra release)
```

- **Grounded visual research (`chitra inspire`)** — Captures high-DPI screenshots of real products and design benchmarks, extracts live palettes, typography scales, polarity, and motion signals, and builds a composite `moodboard.png` + `inspiration.json` so your agent designs from real craft instead of training-data clichés.
- **Reference dissection (`chitra decompose` & `chitra compare`)** — Measures real reference videos into exact cut rhythms, shot strips, and Style DNA, and compares your output frame-by-frame against the target.
- **The Conceit Gate** — Refuses "dark bg + glow + fade-up" defaults. Every film declares a brief-specific visual conceit and survives three kill tests (*Guessability*, *No-Words*, *Brief-Specificity*) before animating.
- **Deterministic rendering & 40+ quality gates** — Same `score.json`, byte-identical frames (SHA-256 verified). Gates inspect real rendered pixels for contrast (WCAG), safe zones, overlap, reading time, dead air, hierarchy, and slop signatures — mapping every finding to an exact IR path.
- **Word-addressed footage editing** — Cut talking-head or product footage by exact words and meaning (`chitra transcript-lock`, `chitra edit-render`, `chitra edit-evidence`) while preserving clip audio.
- **Environment & tooling awareness (`chitra doctor`)** — Tells your agent exactly what's installed (Node, FFmpeg codecs/filters, Chrome, agent skills, `yt-dlp`, `whisper`, `gh`) with one-line install hints.

---

## What you can build

| Workflow | Just ask your agent… |
| :--- | :--- |
| **Product launch film** | *"Inspect `https://yourproduct.com`, capture real UI screenshots, and direct a 25s launch film."* |
| **Feature / changelog demo** | *"Build a 15s crisp UI walkthrough of our new command palette using our brand colors and fonts."* |
| **Reference-matched film** | *"Dissect `reference.mp4` and create an original 20s film with the same pacing and typographic discipline."* |
| **Talking-head / founder cut** | *"Tighten `founder-raw.mp4` into a 45s story cut using the transcript, add title cards and subtle audio bed."* |
| **Social short (9:16)** | *"Make a 12s beat-synced 9:16 teaser with a strong visual hook in the first second."* |

---

## Command cheat sheet

### 1. Setup & readiness
```bash
chitra doctor [--json]                         # audit Node, FFmpeg, Chrome, skills & creative tools
chitra capabilities --json                     # inspect native / asset-assisted / unsupported capabilities
chitra init . --style night --title "My Film"  # create a gate-passing starter score
```

### 2. Research, inspiration & resource collection
```bash
chitra inspire <urls...> -o research/          # screenshots + live palette/type extraction + moodboard.png
chitra snap <url> -o assets/ui.png             # capture a clean high-DPI product screenshot
chitra fetch <url> -o assets/hero.png          # download & normalize imagery with SHA-256 provenance
chitra decompose ref.mp4 -o style-dna.json     # dissect a reference video into cuts, palette & evidence
chitra bed / chitra sfx-kit / chitra analyze-audio  # license-free audio beds, SFX & beat detection
```

### 3. Direction, brand & footage editing
```bash
chitra intake intake.json -o intake.lock.json  # lock brief, sources, preferences & anti-references
chitra brand-lock brand.json -o brand.lock.json # lock reusable brand palette, rules & local fonts
chitra direction-probes ... / chitra board ... # prove visual stills before paying to animate
chitra transcript-lock / edit-render / edit-evidence # word-addressed footage editing
```

### 4. Gate, render, critique & ship
```bash
chitra validate score.json                     # instant schema + static taste gates
chitra check score.json                        # + rendered-frame pixel gates (contrast, overlap, safe zones)
chitra frame score.json -t 1800 -o peek.png    # single-frame preview in seconds
chitra evidence score.json -o out/evidence     # contact sheet + hero frames + cut strips for critique
chitra render score.json -o out/draft.mp4 -q draft  # fast half-res preview (dirty scenes only)
chitra release intake.lock.json direction.json storyboard.json score.json \
  -o out/final.mp4 -e out/evidence -r out/release.json
chitra verify-release out/release.json         # cryptographically verify inputs, assets, video & evidence
```

---

## Repository map

- [`AGENTS.md`](AGENTS.md) — Universal agent entry point (Claude Code, Cursor, Codex, Gemini CLI, Antigravity)
- [`skills/`](skills/) — Canonical agent skills (`create-video`, `critique-video`, `video-workflows`)
- [`core/`](core/) — TypeScript deterministic engine, Motion IR compiler, gates, renderer, and CLI
- [`examples/`](examples/) — Working examples (`launch-film`, `social-short`, `intake`, `brand-system`)
- [`docs/`](docs/) — [Motion language](docs/motion/motion-language.md), [Craft model](docs/creative/craft-model.md), [Reference compendium](docs/research/reference-compendium.md), [ADRs](docs/decisions/README.md), and [Roadmap](docs/roadmap/roadmap.md)
- [`benchmarks/`](benchmarks/) — Executable determinism, gate, calibration, and release-integrity benchmarks

## Contributing

Contributors start at [`CLAUDE.md`](CLAUDE.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md). Run the shared acceptance contract locally with:

```bash
node scripts/verify.mjs --quick   # fast loop: build, unit tests, repo checks, skill integrity
node scripts/verify.mjs           # full verification: + probe, benchmarks, package dry-run
```

MIT licensed.
