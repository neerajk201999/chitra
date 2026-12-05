# chitra-video

Motion-design video engine and CLI for **[Chitra](https://github.com/neerajk201999/chitra)**.

Your coding agent handles research and direction; `chitra` handles typed schemas, visual reference capture, deterministic rendering, pixel checks, live preview, and exports. Runs locally with zero API keys.

Requirements: **Node 22.12+**, **FFmpeg** on `PATH`, and Chrome, Chromium, or Edge.

## Quick Start

```bash
npx --yes chitra-video@next setup
chitra doctor

chitra inspire https://linear.app https://stripe.com -o research/inspiration
chitra init --style night --register brand-film --title "My Film"
chitra check score.json
chitra render score.json -o out/preview.mp4 -q draft
```

Target a single client: `chitra setup --agent cursor` (or `claude-code`, `codex`, `antigravity`, `gemini-cli`).

Full docs, agent skills, examples, and benchmarks: **[github.com/neerajk201999/chitra](https://github.com/neerajk201999/chitra)**. MIT licensed.
