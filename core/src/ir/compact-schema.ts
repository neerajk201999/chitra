/**
 * Ultra-dense Motion IR schema summary (`chitra schema`).
 * Saves ~15,000 tokens per agent session by replacing full schema.ts reads
 * with a crisp ~750-token reference (or single-element detail).
 */
import { DURATIONS, EASINGS, IR_VERSION, PRESETS, REGISTERS, SAFE_ZONES, TRANSITIONS } from "../motion/tokens.js";

const ELEMENT_SPECS: Record<string, string> = {
  text: `text: { type:"text", id, role:"hero|support|ambient", content, textRole:"display|headline|title|body|caption|kicker", color:"text|primary|accent|text-dim|on-media", align:"left|center|right", maxWidth?:20..95, lineHeight?:0.9..1.8, uppercase?:bool, tracking?:number, position, treatment?, compositing? }`,
  shape: `shape: { type:"shape", id, role:"ambient|support", shape:"rect|circle|line|gradient-field", width:1..120, height:1..120, radius:0..50, color:"bg|surface|primary|accent|text|text-dim", opacity:0.02..1, position, compositing? }`,
  image: `image: { type:"image", id, role:"hero|support|ambient", src:"assets/...", width:5..100, height:5..100, fit:"cover|contain", radius:0..50, scrim:0..0.75, position, assetUse?, compositing? }`,
  video: `video: { type:"video", id, role:"hero|support|ambient", src:"assets/...", startMs:0.., width:10..100, height:10..100, fit:"cover|contain", radius:0..50, scrim:0..0.75, position, assetUse?, compositing? }`,
  lottie: `lottie: { type:"lottie", id, role:"hero|support|ambient", src:"assets/anim.json", width:5..100, height:5..100, playback?:"normal|reverse|alternate", iterations?:1..12, fit?:"contain|cover", position, assetUse?, compositing? }`,
  figure: `figure: { type:"figure", id, role:"hero|support", src:"assets/ui.html", width:10..100, height:10..100, radius:0..50, shadow?:bool, assets?:[{src,assetUse?}], position, compositing? }  # receives --chitra-progress (0..1) and --chitra-scene-ms`,
  cursor: `cursor: { type:"cursor", id, role:"support", variant:"arrow|pointer", size:1..8, position, compositing? }`,
  particles: `particles: { type:"particles", id, role:"hero|support|ambient", formation:"grid|ring|scatter|custom", count:8..600, cols?, rows?, points?:[{x,y,size?,opacity?,color?}], dotSize:0.15..3, color, seed:int, width:10..100, height:10..100, position, compositing? }`,
  scene3d: `scene3d: { type:"scene3d", id, role:"hero|support", primitive:"card|coin|slab", baseColor, envTint, frontTexture?:"assets/...", metalness:0..1, roughness:0..1, spinDeg:-360..360, tiltDeg:-45..45, exposure:0.4..2.5, width:20..100, height:20..100, position, compositing? }`,
  shader: `shader: { type:"shader", id, role:"hero|support|ambient", width:2..100, height:2..100, radius:0..50, fragmentSrc:"precision mediump float; uniform float u_time, u_progress, u_seed; uniform vec2 u_resolution; uniform vec3 u_bg, u_primary, u_accent, u_text; varying vec2 v_uv; void main(){...}", seed:int, position, compositing? }`,
  canvas: `canvas: { type:"canvas", id, role:"hero|support|ambient", width:2..100, height:2..100, radius:0..50, drawBody:"// args: (ctx, t, progress, width, height, palette, seed, rand)", seed:int, position, compositing? }`,
  stat: `stat: { type:"stat", id, role:"hero|support", value:number, format:"plain|percent|compact|currency-usd", decimals:0..2, label?, color:"text|primary|accent", position, compositing? }`,
  "chart-bar": `chart-bar: { type:"chart-bar", id, role:"hero|support", series:[{label,value}], highlight?:int, width:20..100, height:10..80, position, compositing? }`,
  group: `group: { type:"group", id, role:"hero|support|ambient", children:[id...], width:1..140, height:1..140, layout:{kind:"free"|"stack"|"grid",...}, overflow:"visible|hidden", position, compositing? }`,
};

export function renderCompactSchema(elementFilter?: string): string {
  if (elementFilter) {
    const key = elementFilter.trim().toLowerCase();
    const spec = ELEMENT_SPECS[key];
    if (!spec) {
      throw new Error(`unknown element type "${elementFilter}". Valid: ${Object.keys(ELEMENT_SPECS).join(", ")}`);
    }
    return `# Chitra IR Element: ${key}\n\n${spec}\n\nPosition: { anchor:"center|top-left|top|top-right|left|right|bottom-left|bottom|bottom-right", x?:number, y?:number }\nCompositing: { opacity?:0..1, blendMode?, isolation?, filters?:[...], clip?:{kind:"inset|circle|ellipse|polygon",...}, matte?:{kind:"asset|gradient",...} }\n`;
  }

  return `# Chitra Motion IR ${IR_VERSION} (Compact Reference)

## Top-Level Score
{
  "irVersion": "${IR_VERSION}", "tier": "score",
  "meta": { "title", "register": "${Object.keys(REGISTERS).join("|")}", "width": 1920, "height": 1080, "fps": 24|30|60, "seed": 1, "safeZone": "${Object.keys(SAFE_ZONES).join("|")}" },
  "style": { "name", "palette": { "bg","#hex","surface","primary","accent","text","textDim","onMedia" }, "fonts": { "display","text","mono" }, "fontAssets"?: [{family,src,weight}], "displayWeight": 100..900, "textWeight": 100..900, "trackingDisplay": -0.08..0.40, "grain": 0..0.12 },
  "audio"?: { "music"?: { "src","gainDb","fadeOutMs","bpm"?,"beats"?:[ms...] }, "narration"?: { "src","startMs","gainDb","ducking":{...},"words":[{id,text,startMs,endMs}] } },
  "scenes": [ { "id", "reason", "durationMs": 500..20000, "background": "bg|surface|primary|image", "backgroundImage"?, "elements": [...], "choreography": [...], "transitionOut": { "type": "${TRANSITIONS.join("|")}", "duration"?: "instant|quick|standard|emphasis|dramatic|cinematic" } } ]
}

## Elements (type)
${Object.values(ELEMENT_SPECS).map((s) => `- ${s}`).join("\n")}

## Choreography
{ "id", "target": "elId|groupId*|figId/innerId", "preset": "${Object.keys(PRESETS).join("|")}", "duration"?, "easing"?, "at": { "after": "scene-start|animId", "offsetMs": 0 } | { "onBeat": int } | { "onNarrationWord": wordId }, "distance"?, "direction"?, "waypoints"?, "stagger"?, "override"?: { "reason", "durationMs"?, "gsapEase"? }, "sfx"?: { "src","gainDb" } }

## Tokens
- Durations: ${Object.entries(DURATIONS).map(([k, v]) => `${k}=${v}ms`).join(" · ")}
- Easings: ${Object.keys(EASINGS).join(" · ")}
- Bundled Fonts: Inter (400,500,600) · Space Grotesk (400,500,700) · Instrument Serif (400) · JetBrains Mono (400,500)  (+ any WOFF2 via \`chitra font\`)
`;
}
