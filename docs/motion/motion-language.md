# The Chitra Motion Language (seed v0.1)

The encoded design judgment of the system. Directors compose with these tokens; the compiler enforces them; gates test them; critics cite them. This file is the human-readable law; `core/motion/` will carry the machine-readable mirror. Every rule is ID-tagged and must be evidence-linked (source or A/B result) before promotion from `draft` to `enforced`.

Sources: Apple HIG motion & spring model, Material duration/easing tokens, Emil Kowalski / Linear rules, GSAP easing families, Impeccable's motion seeds, HyperFrames' motion-principles — unified and extended to cinema. See docs/research/landscape.md for citations.

## Registers (which rulebook applies)

| Register | Feel | Motion ratio | Cut rhythm |
|---|---|---|---|
| `brand-film` | Distinctive, cinematic, earns attention | high | musical, beat-synced |
| `product-demo` | The tool disappears into the task; calm, precise | medium | content-driven holds |
| `social-short` | Dense, front-loaded, retention-aware | high | fast, pattern-interrupt |

A video declares exactly one register; gates and critic rubrics switch on it.

## Duration scale (MO-DUR)

Tokens, not milliseconds: `instant` 100ms · `quick` 200ms · `standard` 300ms · `emphasis` 500ms · `dramatic` 800ms · `cinematic` 1200ms. 
- MO-DUR-1 (enforced): UI-scale elements never animate slower than `emphasis`; hero/cinematic moments never faster than `standard`.
- MO-DUR-2 (enforced): exits run at ~75% of the paired entrance duration.

## Easing families (MO-EASE)

`exit-swift` (ease-in family, exits only) · `enter-settle` (ease-out family — the default for entrances) · `move-through` (ease-in-out, on-screen travel) · `spring-standard` / `spring-energetic` (perceptual duration + bounce, never raw stiffness) · `linear` (only for continuous ambient motion: scrolls, rotations, particles).
- MO-EASE-1 (enforced): no raw cubic-bezier in IR without `override.reason`.
- MO-EASE-2 (enforced): entrances are never ease-in; nothing on screen ever `linear`-jumps to a stop.

## Choreography (MO-CHOR)

- MO-CHOR-1: stagger children ≤ 60ms apart, total stagger ≤ `emphasis`; more than 8 simultaneously-animating elements per scene is a violation.
- MO-CHOR-2: one hero motion per scene — everything else supports it (scale hierarchy: hero amplitude ≥ 2× supporting amplitude).
- MO-CHOR-3: transform composition is compiler-managed; authors use curated intent presets by default. Frame-addressed transform tracks are the explicit, reasoned exception in MO-KEY-1.
- IR-GROUP-1: a `group` establishes a bounded local coordinate/compositing
  context and may own nested groups to depth eight; every child has exactly one
  owner, and missing, duplicate, multiply-owned, cyclic, or over-depth
  hierarchies are P1. *(schema + static + compiler — ADR-0021/0042)*
- MO-CHOR-4 (draft): motion enters from narrative direction — continuity of screen direction across cuts unless a pattern-interrupt is declared.
- MO-CHOR-5: one entrance per element per scene — a second enter without an exit between re-hides it first and reads as a blink; event reactions use `pulse` (never touches opacity). *(P2, static)*

- MO-PART-1: particle field structure must be valid: shimmer opacity floors at 0.22 (dots never fully vanish); `morphTo` only appears on `particle-morph`; custom formations have normalized in-bounds points; custom morph source/destination counts match. *(P1 hard defect, schema + static — ADR-0009/0020)*
- MO-PART-2: fields above 400 dots require a visible performance/density review; high density is permitted when intentional. *(P1 style flag, static — ADR-0009/0020/0041)*

- MO-AUD-4: `at.onBeat` requires a declared `audio.music.beats` grid (from `chitra analyze-audio`); out-of-range beat index is a hard error. Motion snaps to the actual track. *(P1, static — ADR-0011)*
- MO-AUD-5: `at.onNarrationWord` must cite one declared word whose absolute
  start occurs inside the animation's scene. Word-addressed motion shares the
  frozen narration clock; missing or cross-scene cues are hard errors.
  *(P1, static — ADR-0044)*

- MO-3D-1: a 3D hero subject settles — gentle oscillation ≤30°, never a perpetual spin (screensaver = slop). Real 3D via curated `scene3d` primitives (card/coin/slab), Three.js driven by the seek clock, SwiftShader-deterministic. *(P2, static — ADR-0010)*
- MO-3D-2: exact internal 3D tracks use `three-keyframe-track` on one `scene3d` target, begin at relative frame 0, remain within their scene, use only typed mesh/camera/key-light/fill-light/exposure properties and token easings, and carry `override.reason`. The final frame sets duration; incompatible preset controls and multiple internal-track owners are forbidden. A DOM `keyframe-track` may independently animate the containing canvas. *(P1, schema + static — ADR-0028)*

- MO-KEY-1: exact transform tracks use `keyframe-track`, begin at relative frame 0, remain within their scene, use only typed properties/token easings, and carry `override.reason` explaining why a curated preset is insufficient. A track's final frame determines duration from the score FPS; it never mixes duration, distance, direction, stagger, waypoint, morph, or raw-easing controls. *(P1, schema + static — ADR-0013)*

## Pacing & editing (MO-EDIT)

- MO-EDIT-1: hold time for text ≥ reading time at 200 wpm × 1.4 safety, +0.3s for scene entry.
- MO-EDIT-2: cut rhythm per register (brand-film: cuts land within 80ms of a beat-grid line; product-demo: holds are content-length-driven).
- MO-EDIT-3: adjacent scenes must differ on ≥ 2 of {composition, scale, palette emphasis, motion direction} (anti-slideshow).
- MO-EDIT-4 (draft): tension curve — density/scale/tempo should rise toward the `hero_moment` and release after; critics score the measured curve against Tier-1 intent.
- MO-EDIT-5 (enforced): no dead air — the first non-ambient entrance in a scene begins within max(600ms, 20% of scene duration) of scene start. A scene that opens on an empty or static frame wastes its cut. *Origin: critic-calibration run-001 (empty `in` samples on the monotony case).*
- QE-JANK-1 (advisory style flag): sudden mid-scene intra-frame luminance/pixel jump (>45% mean pixel delta away from a scene cut).
- QE-STALL-1 (advisory style flag): unintended frozen scene where 3+ consecutive intra-scene samples spanning ≥2400ms show zero pixel change despite active choreography.

## Typography in motion (MO-TYPE)

- MO-TYPE-1: minimum rendered text size 24px @1080p (48px for social-short), enforced per frame.
- MO-TYPE-2: WCAG AA contrast held on *every frame* text is visible, including over moving media.
- MO-TYPE-3: text animates as blocks or lines; per-character effects only in `brand-film` with `override.reason` (the classic AI tell).
- MO-TYPE-4: platform safe zones (per-target caption/UI margins) are gate-enforced.
- MO-TYPE-5: non-bundled brand fonts are project-local WOFF2 faces declared at
  the exact used weight with source provenance; bytes are embedded offline and
  participate in cache/release identity. Remote fonts and silent fallback are
  forbidden. *(P1, schema + compiler + conformance — ADR-0040)*

## Audio (MO-AUD)

- MO-AUD-1 (enforced): the delivered mix is loudness-normalized to −14 LUFS integrated, −1.5 dBTP — the streaming/social target. Applied in the mux, not trusted from the source file.
- MO-AUD-2 (enforced): when a beat grid is declared (`audio.music.bpm`), `brand-film` cuts land within 80ms of a beat; the gate reports the exact nudge. Undeclared tempo disables the rule — never guess a grid.
- MO-AUD-3 (draft): music tails fade over 500–1200ms and end *with* the picture; audio that outlives the last frame is a P1.
- **MO-AUD-3** — SFX are sparse and attached to choreography: sounds fire at an animation's resolved start, max 2 per scene; bed at −14 LUFS integrated, mix limited to −1 dBTP. Sound marks hero moments, never every move. *(P2, static gate; ADR-0007)*

## Media (MO-MED)

- **MO-MED-1** — Text over media requires a scrim ≥ 0.3 or the `on-media` color. Raw type on a photograph is unreadable half the time and slop the other half. *(P2, static + frame gates)*
- **MO-MED-2** — Media never appears untreated. Every image carries at least one of: radius, scrim, the style's grain, or a surface frame. A raw rectangular photo drop reads as a stock-asset slideshow. *(P3, review)*
- **MO-MED-3** — Media moves at most once, slowly. One drift or scale-settle per image; media never uses text presets (blur-focus, line-reveal). Ken-Burns-everything is the video equivalent of MO-SLOP-1. *(P2, review)*
- **MO-MED-4** — Assets are project-local and provenance-logged (`assets/sources.jsonl`); scores never reference URLs. *(P1, schema — ADR-0006)*

## Media (video) addendum — MO-MED applies to `video` elements identically; MO-MED-3's one-slow-move rule is why clips never also drift.

## Slop registry (MO-SLOP) — match and refuse

Named tells, maintained on a saturation cadence: purple-gradient-on-dark default aesthetic · per-character rainbow text reveals · everything-fades-in uniformity · stock-footage + TTS + karaoke-caption assembly · drop-shadow abuse · emoji-as-design · fake blur glassmorphism everywhere · uniform 500ms-everything timing · centered-text-slide sequences (slideshow risk) · zoom-drift on static images as the only motion.
Two-altitude test (from Impeccable, adapted): *first order* — could you guess this video's look from its category alone? *second order* — could you guess its evasion? Both yes → P1 finding.

---
**Growth protocol:** new rules enter as `draft` with evidence links; promotion to `enforced` requires a gate implementation + a benchmark case in ChitraBench. Rules never live only in prose (OpenMontage's failure mode).
