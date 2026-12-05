# Changelog

All notable user-visible changes are recorded here. The format follows Keep a
Changelog; versions follow Semantic Versioning. Motion IR compatibility is
versioned separately.

## [1.1.0] — 2026-12-05

### Added

- **Liberated Motion IR mediums**: deterministic WebGL GLSL fragment shaders (`shader`), seek-driven 2D procedural canvas (`canvas`), SVG stroke drawing (`draw-stroke`), and live `--chitra-progress` / `--chitra-scene-ms` CSS variables inside `figure` fragments.
- **Open typography (`chitra font`)**: fetch any open-source Fontsource WOFF2 family locally with SHA-256 provenance, plus widened weights (`100..900`) and display tracking (`-0.08..0.40em`).
- **Token-saving Swiss-knife CLI**: `chitra schema --compact` (~750-token IR reference replacing full schema reads), `chitra patch` (validated RFC-6902 / dot-path surgical updates), `chitra media-info` (universal image/video/audio probe), and `chitra reflow` (`9:16`, `1:1`, `16:9`).
- **Instant 60fps local player (`chitra preview`)**: scrubbable local server with safe-zone guide toggle and SSE hot-reload on `score.json` edits.
- **Built-in stdio MCP server (`chitra mcp`)**: native JSON-RPC tool integration alongside Skills and CLI across Claude Code, Codex, Antigravity, Cursor, and Gemini CLI.
- **Parallel turbo rendering & multi-format export**: bounded multi-Chrome scene worker pool (`--concurrency`), transparent `--alpha` export (`.webm` VP9 alpha / `.mov` ProRes 4444), looping `.webp`/`.gif`, and cross-platform FFmpeg discovery (`resolveFfmpegBinary`).
- **Temporal motion-physics gates**: `QE-JANK-1` and `QE-STALL-1` intra-scene frame-delta checks.

## [1.0.0] — 2026-12-05

### Added

- **Unified Chitra release** merging the full deterministic engine, 4-tier
  creative ladder, Frame Systems, reference dissection, transcript editing, and
  release verification into `neerajk201999/chitra`.
- **Visual Research & Inspiration engine (`chitra inspire`)**: captures clean
  high-DPI screenshots of real product/design URLs, extracts live computed
  palette, typography scale, polarity, and motion signals, and builds a labeled
  `moodboard.png` + `inspiration.json` with SHA-256 provenance.
- **Environment & Tooling Doctor (`chitra doctor [--json]`)**: audits Node.js,
  FFmpeg (`libx264` + `ebur128`), Chromium-family browser, installed agent
  skills, and optional creative/research tools (`yt-dlp`, `whisper`, `gh`) with
  OS-specific install hints.
- **Thinker & Taste-First skill workflow**: added
  `skills/create-video/references/research-and-taste.md`, ported the Conceit
  Gate & 3 Kill Tests (`0046-concept-first-creation.md`), `reference-compendium.md`,
  `creative-systems.md`, and one-command source bootstrap `scripts/setup.sh`.

### Fixed

- Ported `namespaceFragmentIds()` compiler fix so reused SVG figures with
  internal `<defs>` (gradients, clips, filters) render cleanly across multiple
  scenes without clipping.
- Ported `count-up` runtime fix targeting `.stat-num` with `Number.isFinite`
  guards, preventing `Intl.NumberFormat` `RangeError` crashes.

### Changed

- Removed 7.2 MiB of unused starter binaries (`core/audio-library/`,
  `core/figures-library/`) and consolidated style presets into `core/styles/`.
- Rewrote `README.md`, `AGENTS.md`, `core/README.md`, and plugin manifests for
  clean, user-facing Chitra branding and agentic ergonomics.

## [0.6.0-rc.2] — 2026-07-23

### Changed

- Separate gate priority from release policy: hard defects block, style flags
  remain visible and non-blocking, required-copy legibility resolves from
  locked Intake/Storyboard context, and unknown rule IDs fail closed.
- Advance release receipts to 0.2.0 with policy and optional exact
  rule/path/reason style acceptance bound into the release fingerprint while
  retaining verification compatibility for 0.1 receipts.
- Split particle structural corruption (`MO-PART-1`, hard) from intentional
  high-density review (`MO-PART-2`, style), make mixed contract policies
  explicit, and prevent short decorative substrings from being mistaken for
  required copy.
- Add a professional launch-film board/animatic checkpoint to the create-video
  harness and re-audit HyperFrames at source commit `7a294f1`.

### Added

- `npx --yes chitra-video@next setup`: persists the exact CLI globally,
  installs the same packaged skills for detected or named agent harnesses, and
  verifies FFmpeg plus a real system browser. The package now carries a frozen
  agent kit, avoiding a mutable repository/CLI mismatch during installation.
- ADR-0045 Frame System 0.1: native free/stack/grid local layout, bounded
  reasoned optical typography treatments, rendered focal/reading/alignment/gap
  contracts, all-element browser geometry, and `chitra stage-check` ownership
  across static board, motion, and sound/master Scores. Includes seeded
  geometry/stage-drift and backward-seek browser evidence with no new runtime
  dependency.
- ADR-0044 provider-neutral Score narration: frozen local voice with strict word
  clock and provenance, `at.onNarrationWord` choreography, typed music ducking,
  narration/music/SFX measured final bus, release/cache identity, and
  real-browser plus frequency-isolated audio proof.
- Explicit image-pipe input codecs for reliable fresh JPEG draft encoding on
  FFmpeg 8.
- ADR-0043 typed seekable Lottie: project-local vector-only JSON, a pinned MIT
  SVG runtime included only when used, compile-time trust-boundary validation,
  normal/reverse/alternate scene-time mapping, local composition/compositing,
  provenance and cache/release identity, and random/backward real-browser proof.
- ADR-0042 typed compositing and local compositions: static clips,
  alpha/luminance and gradient mattes, blend/filter/isolation controls, nested
  local coordinates to depth eight, separate motion/appearance layers, matte
  provenance/cache identity, and a real-browser pixel/determinism benchmark.
- Phase 0 production-readiness audit with explicit first-party evidence limits,
  reproduced gate-policy/package defects, edge-case ledger, and Definition-of-
  Done status instead of a rounded-up production claim.
- Packed-package library boundary verification for both ESM `import` and
  CommonJS `require` on the declared Node runtime.

- ADR-0040 Brand System 0.1 with deterministic source/font locking,
  `brand-lock`/`brand-conform`, CC-BRAND-3..6 exact rule/palette/type survival,
  project-local WOFF2 rendering, provenance, cache/release identity, and a real-
  browser benchmark covering six brand drifts and six trust-boundary defects.
- ADR-0038 complete render-transaction telemetry for setup, capture, encode,
  finalization, and browser shutdown, plus repeatable p50/p95 preview benchmarks.

- ADR-0032 Revision Memory 0.1 with strict project/brand/universal scope,
  evidence-required accepted outcomes, independently calibrated universal
  promotion, `memory-validate`, and deterministic budgeted `memory-context`.
- A 200-entry benchmark proving exact-brand isolation, byte-identical complete-
  context compilation, rejected-proposal retention, and a 6,000-character ceiling.
- A current source-backed competitor capability matrix and workflow/product-
  differentiation report with explicit adopt/improve/replace/omit decisions.
- ADR-0034 Transcript/Edit IR 0.1 with exact footage locking, compact phrase
  packs, quote-conformed word-addressed EDLs, source-audio-preserving FFmpeg
  rendering, mixed silent-source support, cut fades, and hash receipts.
- `transcript-lock`, `transcript-pack`, `edit-check`, and `edit-render`, plus a
  generated audiovisual benchmark proving deterministic three-cut output and
  all-silent behavior, and rejection of stale digest, quote drift, traversal,
  changed source bytes, locked-source overwrite, and symlink output targets.
- ADR-0035 Footage Evidence 0.1 and `edit-evidence`: content-addressed,
  EDL-selected word filmstrips, audio/explicit-silence waveforms, four-frame
  adjacent-cut strips, and neutral RGB/luma/RMS diagnostics without whole-video
  context or false aesthetic thresholds.
- A generated moving/silent footage benchmark proving bounded source-end-safe
  sampling, CLI/library equivalence, exact cache reuse, and rejection of stale
  edits, unknown segments, changed sources, and changed cached artifacts.
- ADR-0036 Directorial Search/Direction Selection 0.1: two to four locked,
  pairwise-distinct Directions; one to three comparable still probes; an
  identity-free packet/contact sheet; a private digest-bound map; and a complete
  blind selection receipt that authorizes the exact winning Direction.
- A generated three-concept benchmark proving comparable identity-free probes,
  exact cache reuse, CLI/library receipt agreement, rejection of changed
  Direction/evidence, and blocking of pixel-near-identical rendered searches.

### Changed

- CLI starter Scores now import the authoritative Motion IR version instead of
  repeating it, and architecture docs scope determinism/cache claims to measured
  behavior.

- ADR-0039 keeps all 12fps draft motion samples while capturing at half spatial
  resolution. The fixed 9.6s fixture improves from 8.76s to 6.02s local p50 and
  from 3.0 to 1.3 MiB cache; CLI/library results expose actual output geometry,
  odd H.264 dimensions are safely padded, and a generated compact-UI comparison
  preserves the explicit diagnostic-not-release quality boundary.

- ADR-0033 replaces complete Three.js and four Fontsource runtime dependencies
  with the exact licensed module/font bytes Chitra executes. The isolated
  installed footprint falls from 93.7 MiB to 62.8 MiB with no browser download;
  runtime assets carry versions, hashes, sources, and license texts.
- ADR-0037 adds an immutable GitHub prerelease fallback while npm authentication
  is unavailable. The exact public tarball is SHA-256 pinned and exercised in a
  fresh prefix through probe, Intake, initialization, validation, and a real
  browser frame; it does not claim stable npm 0.5.0 publication.

## [0.5.0] — 2026-07-17

### Fixed

- Cursor-first installation now uses an existing Chrome/Chromium/Edge through
  `puppeteer-core`, downloads no browser during npm install, publishes an
  executable CLI, and makes `chitra probe` launch the resolved browser.
- Draft rendering is a true preview profile: at most 12fps JPEG capture,
  profile-isolated cache, disk preflight, and explicit fps/cache reporting.

### Added

- ADR-0031 capability-fit gate, machine-readable `chitra capabilities`, typed
  Direction 0.3 production requirements, and Score conformance for required
  asset-assisted heroes.
- Progressive create-video references, sparse-evidence-before-motion workflow,
  and whole-skill-tree integrity hashes to reduce agent context duplication.
- Install and draft-preview regression benchmarks derived from the first
  independent Cursor run.

## [0.4.0] — 2026-07-17

### Added

- ADR-0030 Independent Calibration Study 0.1: at least three blind reviewers per
  case, reviewer/candidate provenance and consent, subject binding,
  register/motion/audio coverage, explicit consensus/disagreement, separate
  panel/candidate metrics, `chitra review-calibrate`, and a deterministic
  contract benchmark.
- ADR-0029 Creative Review 0.1 with 28 stable multidisciplinary craft
  principles, isolated visual-assessment provenance, subject digests, fourteen
  evidence-bound domains, actionable findings, deterministic hidden-label
  scoring, CLI validation/scoring, and an anti-spam contract benchmark.
- Typed multimodal Intake IR for objectives, mixed-source provenance, rights
  state, preferences and anti-references, brand constraints, assumptions, open
  questions, and evidence links.
- `chitra intake <file> -o <lock>` deterministic source locking with SHA-256,
  byte counts, claimed-hash verification, traversal/symlink protection, and no
  implicit network acquisition.
- Mixed-input benchmark covering inline prompts, local references, uncaptured
  URLs, evidence, and repeatable locks.
- Direction 0.2 creative concept and Intake trace fields, plus Storyboard 0.1
  shot-level composition, camera, typography/copy, colour, timing, transition,
  audio, and provenance intent.
- Deterministic Intake→Direction→Storyboard→Score conformance gates,
  `chitra board`, generic adjacent-tier `chitra conform`, complete-chain
  `chitra creative-check`, and a three-defect creative-ladder benchmark.
- `chitra compare` and typed Comparison 0.2 reports with exhaustive strict
  frame-index mode, explicitly normalized progress mode, per-frame RGB MAE/
  PSNR/global-luma SSIM, deterministic difference images, worst-frame evidence,
  limited audio energy-envelope alignment, and named ROI/pair-range diagnostics
  with deterministic cropped diffs and strict validation.
- ADR-0020 typed custom particle constellations and same-count custom morph
  targets with deterministic point-index mapping.
- ADR-0021 one-level transform composition groups with stable child ownership
  and independent parent/child choreography.
- ADR-0023 typed clean-room/source-assisted reconstruction metadata, rendered-
  asset Intake lineage and rights gates, normalized project-only paths, safe
  local resolution, and declared figure dependencies included in scene hashes.
- Generated source-assisted benchmark proving licensed nested-asset rendering,
  cache invalidation, exact repeated capture, and rejection of reference-only
  use and false clean-room labels.
- ADR-0024 rendered figure-DOM text registration for minimum size, three-instant
  pixel contrast, safe zones, reading time, and overlap gates, plus a real-
  browser defect/control benchmark.
- ADR-0025 bounded per-point size/opacity and field glow for deterministic
  heterogeneous custom particle constellations, with a real-browser benchmark.
- ADR-0026 project-local figure copy participates in Storyboard→Score copy
  conformance instead of producing false missing-copy blockers.
- ADR-0027 `chitra release` and `verify-release`: bounded temporal frame gates,
  staged non-overwriting outputs, hash-bound creative/render/evidence inputs,
  measured final-mux loudness/peak, and stale receipt rejection.
- ADR-0028 rights-traced front textures for curated card/slab `scene3d`
  subjects and reason-gated, frame-addressed internal mesh, camera, studio-light,
  and exposure tracks, with exact random-seek and repeated-frame verification.

### Fixed

- Figure text no longer bypasses deterministic typography gates; media
  contrast now runs at bounded frame intervals and choreography/transition
  neighborhoods, while the midpoint capture is reused for blank-frame analysis.
- Beat-grid timing now invalidates frame caches, and music/SFX are normalized
  and measured on the encoded final bus rather than trusting the source bed.

### Benchmarked

- Generated textured-3D benchmark lands 3/3 authored internal states in
  non-monotonic seek order and repeats the same PNG byte-identically.

- Registered the immutable 274-frame Card Vault target and published an
  exhaustive freeze-frame lower baseline plus worst-frame indices.
- Authored clean-room Card Vault 0.6 across all 274 frames without copied
  reference pixels/audio. Custom particles improved mean SSIM from 0.353047 to
  0.363459; exact reconstruction and competitive-quality claims remain open.
- Card Vault 0.7 parent scaling improves mean SSIM again to 0.367146 but slightly
  worsens MAE/PSNR; both sides of the metric tradeoff are retained.
- Card Vault Comparison 0.2 localizes the remaining carousel error: pairs
  111–140 in the phone/card ROI measure MAE 0.089867 and 14.212 dB PSNR versus
  whole-film 0.027557 and 23.637 dB; regional metrics remain diagnostic only.

## [0.3.0] — 2026-07-16

### Added

- `chitra decompose` for deterministic, typed Style DNA and per-shot evidence.
- Generated three-shot benchmark covering cut timing, palette, motion energy,
  semantic honesty, bounded sampling, and byte-identical repeated JSON/evidence.
- Native Claude Code, Codex, and Cursor plugin manifests plus a Gemini entry
  point, all sharing the canonical skills tree.
- Isolated install benchmark covering package install, probe, init, validation,
  and an installed-package browser frame.

### Changed

- Agent workflows now decompose supplied references before direction.
- Creation intake explicitly supports prompt-only direction or any combination
  of references, assets, links, footage, audio, preferences, and anti-references.
- Package metadata points only to the isolated `Chitra-v2` repository.

## [0.2.0] — 2026-07-16

### Added

- Creative Intelligence architecture, constitution, Direction planning, and
  Direction↔Score conformance gates.
- Deterministic particles, curated seek-driven Three.js scenes, beat detection,
  `at.onBeat`, and typed frame-addressed transform tracks.
- Browser benchmark for exact authored keyframe states.

### Changed

- Package entry points and version identity are publishable as 0.2.0.
- Agent creation skill documents exact-track usage and honest capability limits.

### Fixed

- Compiler cache invalidates after transform-track runtime changes.
- Shipped 3D/audio ADR status and capability-gap documentation are current.
