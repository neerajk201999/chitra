# Chitra — Agent Entry Point

Chitra is an open-source, liberated creative harness for coding agents: you **think, choose the sharpest medium, research real inspiration, and direct**, while a deterministic core validates, renders in parallel, runs spatial + temporal pixel gates, and verifies releases.

**To create or edit any video:** follow [skills/create-video/SKILL.md](skills/create-video/SKILL.md). Choose the mode that fits the prompt:
- **Express Mode** (clear prompt / rapid build): `chitra doctor` → `chitra schema --compact` → optional `chitra inspire` / `chitra font` → author `score.json` → `chitra check` → `chitra frame` / `chitra preview` → `chitra render` (`.mp4`, `.webm --alpha`, `.webp`, `.gif`).
- **Studio Mode** (flagship launch / open brief): add `chitra inspire` + `chitra decompose` → `intake.lock.json` → Conceit Gate (3 Kill Tests) → `direction-probes` / `board` stills → `score.json` → isolated critique (`critique-video`, `chitra patch` ≤3 passes) → `chitra release` + `chitra verify-release`.
- **Footage / Hybrid Mode** (user video / Sora / Veo / TTS): `chitra media-info` → `transcript-lock` / `transcript-pack` / `edit-render` → composite in `score.json`.

**Token-saving rules:**
- NEVER read `core/src/ir/schema.ts` wholesale — run `chitra schema --compact` (~750 tokens) or `chitra schema --element <type>`.
- NEVER rewrite entire `score.json` files for revisions — run `chitra patch score.json --set '<path>=<json>'`.
- Use `chitra mcp` when your host client prefers typed MCP tool calls over shell commands.

**Toolchain:** `chitra <doctor|inspire|font|schema|patch|media-info|reflow|preview|mcp|capabilities|intake|brand-lock|brand-conform|direction-search-lock|direction-probes|direction-select|transcript-lock|transcript-pack|edit-check|edit-render|edit-evidence|decompose|compare|snap|fetch|bed|sfx-kit|analyze-audio|plan|board|stage-check|conform|creative-check|review-validate|review-score|review-calibrate|memory-validate|memory-context|validate|check|frame|render|evidence|release|verify-release|clean|probe>`.

**The law:** [docs/motion/motion-language.md](docs/motion/motion-language.md), [docs/creative/craft-model.md](docs/creative/craft-model.md), and [docs/research/reference-compendium.md](docs/research/reference-compendium.md). Working example: [examples/launch-film/score.json](examples/launch-film/score.json).

If you are developing Chitra itself (not using it), read [CLAUDE.md](CLAUDE.md) instead.
