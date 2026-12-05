# Chitra — Agent Entry Point

Chitra is a creative motion-design harness for coding agents: you **think, research, gather real visual inspiration, and direct** through typed JSON artifacts, while a deterministic core validates, renders, gates, and verifies releases.

**To create or edit a video:** follow [skills/create-video/SKILL.md](skills/create-video/SKILL.md) — `chitra doctor` → research & visual inspiration (`chitra inspire`, `chitra snap`, `chitra decompose`, [research-and-taste.md](skills/create-video/references/research-and-taste.md)) → locked `intake.json` → conceit & still-first Direction → `storyboard.json` → `score.json` → `chitra evidence` + `chitra check` → draft preview → isolated critique (≤3 passes) → `chitra release` + `chitra verify-release`.

**To critique a render:** follow [skills/critique-video/SKILL.md](skills/critique-video/SKILL.md) — watch before reading intent or gates; emit an evidence-bound Creative Review 0.1 with `CR-*` principles, concrete fixes, expected effects, and uncertainty.

**Toolchain:** use installed `chitra <doctor|inspire|capabilities|intake|brand-lock|brand-conform|direction-search-lock|direction-probes|direction-select|transcript-lock|transcript-pack|edit-check|edit-render|edit-evidence|decompose|compare|snap|fetch|bed|sfx-kit|analyze-audio|plan|board|stage-check|conform|creative-check|review-validate|review-score|review-calibrate|memory-validate|memory-context|validate|check|frame|render|evidence|release|verify-release|clean|probe>`. Repository development may use `node core/dist/cli/index.js`. Requires Node 22.12+, FFmpeg, and a system Chromium-family browser.

**The law:** [docs/motion/motion-language.md](docs/motion/motion-language.md) (tokens & MO-rules), [docs/creative/craft-model.md](docs/creative/craft-model.md) (CR-* principles), and [docs/research/reference-compendium.md](docs/research/reference-compendium.md) (vetted domain mastery). Authoritative IR schema: [core/src/ir/schema.ts](core/src/ir/schema.ts). Working example: [examples/launch-film/score.json](examples/launch-film/score.json).

If you are developing Chitra itself (not using it), read [CLAUDE.md](CLAUDE.md) instead.
