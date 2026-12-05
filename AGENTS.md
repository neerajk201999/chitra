# Chitra — Agent Entry Point

Chitra turns coding agents into a motion-design studio: you research real references, choose the right medium, and author a structured `score.json`, while the CLI handles rendering, pixel checks, live preview, and exports.

**Create or edit a video:** follow [skills/create-video/SKILL.md](skills/create-video/SKILL.md). Pick the workflow that matches the request:
- **Direct (clear prompt):** `chitra doctor` → `chitra schema --compact` → optional `chitra inspire` / `chitra font` → `score.json` → `chitra check` → `chitra frame` / `chitra preview` → `chitra render`.
- **Full production (launch film / open brief):** add `chitra inspire` + `chitra decompose` → `intake.lock.json` → still proof (`direction-probes` / `board`) → `score.json` → visual critique (`critique-video` + `chitra patch`) → `chitra release` + `chitra verify-release`.
- **Footage / voiceover:** `chitra media-info` → `transcript-lock` / `transcript-pack` / `edit-render` → composite into `score.json`.

**Token discipline:**
- Read `chitra schema --compact` (~750 tokens) or `chitra schema --element <type>` instead of reading `core/src/ir/schema.ts`.
- Use `chitra patch score.json --set '<path>=<json>'` for edits instead of rewriting whole files.
- Use `chitra mcp` if your client prefers typed MCP tools.

**References:** [docs/motion/motion-language.md](docs/motion/motion-language.md), [docs/creative/craft-model.md](docs/creative/craft-model.md), [docs/research/reference-compendium.md](docs/research/reference-compendium.md), and [examples/launch-film/score.json](examples/launch-film/score.json).

Contributors developing Chitra itself: read [CLAUDE.md](CLAUDE.md).
