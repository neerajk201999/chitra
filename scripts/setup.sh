#!/usr/bin/env bash
# Chitra one-command source bootstrap: verify toolchain, build the core,
# link the CLI, compile skills, and run `chitra doctor`. Safe to re-run.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"
echo "→ Chitra setup ($ROOT)"

# 1. Node 22.12+
if ! command -v node >/dev/null 2>&1; then
  echo "✖ Node.js not found. Install Node 22.12+ (https://nodejs.org) and re-run." >&2
  exit 1
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if [ "$NODE_MAJOR" -lt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -lt 12 ]; }; then
  echo "✖ Node $(node -v) is too old. Chitra needs Node 22.12+." >&2
  exit 1
fi
echo "✓ node $(node -v)"

# 2. Build the core
echo "→ installing dependencies + building core…"
cd "$ROOT/core"
npm ci --no-audit --no-fund
npm run build

# 3. Compile agent skill artifacts
cd "$ROOT"
node scripts/build-skills.mjs

# 4. Link the `chitra` command globally (best-effort; falls back to node path)
cd "$ROOT/core"
if npm link >/dev/null 2>&1; then
  echo "✓ 'chitra' command linked globally"
  CHITRA="chitra"
else
  echo "• could not npm link (permissions?) — use: node $ROOT/core/dist/cli/index.js <cmd>"
  CHITRA="node $ROOT/core/dist/cli/index.js"
fi

# 5. Run full environment doctor
echo "→ running chitra doctor…"
$CHITRA doctor || true

cat <<EOF

✓ Chitra source build complete.
  Next:
    mkdir my-film && cd my-film
    $CHITRA init --style night --title "My film"
    $CHITRA check score.json
    $CHITRA render score.json -o out.mp4 -q draft

  Agents: read AGENTS.md (or skills/create-video/SKILL.md) for the full taste-driven workflow.
EOF
