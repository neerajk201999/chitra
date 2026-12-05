# Over-engineering audit — 2026-07-23

Scope: complexity and removable repository weight only. This is not a
correctness, security, performance, or creative-quality review. Findings are
recommendations; no deletion was applied by this audit.

1. `delete:` *(applied in v1.0.0)* removed the 7.2 MiB committed starter audio binaries; the published
   package excludes them and `chitra bed` / `chitra sfx-kit` already generate
   deterministic replacements. Keep only provenance for generated assets.
   (`core/audio-library/`)
2. `delete:` *(applied in v1.0.0)* removed the unused 12 KiB browser/phone starter fragments. No code, package file list, benchmark, or skill consumes
   them. (`core/figures-library/`)
3. `shrink:` *(applied in v1.0.0)* kept `core/styles/` as the single style-preset source and removed
   the duplicate root `styles/` plus prepack copy step. Development and the
   installed CLI already resolve `core/styles/`.
   [`scripts/prepare-package.mjs`](../../scripts/prepare-package.mjs)

Net possible: approximately **−90 text lines, −7.2 MiB tracked bytes,
−0 dependencies**. Apply only with a migration note and package/install
verification; the media deletion changes source-checkout convenience even
though it does not change the published package.
