# chitra-video

The deterministic core of **[Chitra](https://github.com/neerajk201999/chitra)** — the AI-native creative harness for cinematic motion-design video.

Chitra pairs your coding agent's reasoning with grounded visual research (`chitra inspire`), real asset & reference dissection (`chitra decompose`, `chitra snap`, `chitra fetch`), typed Motion IR contracts, deterministic headless rendering, 40+ quality gates, isolated visual critique, and verified releases. No API keys. No hosted service.

Requirements: **Node 22.12+**, **FFmpeg** on `PATH`, and an installed Chromium-family browser (Chrome, Chromium, or Edge).

## Quick start

```bash
# Install the CLI, matching agent skills, and verify your environment
npx --yes chitra-video@next setup
chitra doctor

# Research visual references -> direct -> render -> verify
chitra inspire https://linear.app https://stripe.com -o research/inspiration
chitra init --style night --register brand-film --title "My Film"
chitra check score.json
chitra render score.json -o out/preview.mp4 -q draft
```

To target a single agent explicitly: `chitra setup --agent cursor` (or `claude-code`, `codex`, `gemini-cli`).

Full documentation, agent skills, motion language, examples, and benchmarks live at **[github.com/neerajk201999/chitra](https://github.com/neerajk201999/chitra)**. MIT licensed.
