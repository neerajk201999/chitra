/**
 * Instant 60fps local live-reloading browser player (`chitra preview`).
 * Wraps the compiled deterministic page with a floating scrubber HUD,
 * safe-zone guide toggle, keyboard shortcuts, and SSE hot-reload on score edits.
 */
import http from "node:http";
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import path from "node:path";
import { validateScore } from "../ir/schema.js";
import { compile } from "../compile/index.js";
import { SAFE_ZONES, type SafeZone } from "../motion/tokens.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

function buildPreviewHtml(scoreFile: string): string {
  const raw = JSON.parse(readFileSync(scoreFile, "utf8"));
  const v = validateScore(raw);
  if (!v.ok) {
    const msgs = v.issues.map((i) => `${i.path}: ${i.message}`).join("\n");
    return `<!DOCTYPE html><html><body style="background:#111;color:#fca5a5;font-family:monospace;padding:32px;"><h2>Chitra Preview — Schema Error</h2><pre>${msgs}</pre><script>new EventSource('/__chitra_events').onmessage=()=>location.reload();</script></body></html>`;
  }
  const projectDir = path.dirname(path.resolve(scoreFile));
  const compiled = compile(v.score, projectDir);
  const zone = SAFE_ZONES[v.score.meta.safeZone as SafeZone];

  const hud = `
<style>
  html, body { background: #09090b !important; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; overflow: hidden; }
  #stage { transform-origin: center center; box-shadow: 0 24px 80px rgba(0,0,0,0.65); }
  #chitra-safezone {
    position: absolute; inset: 0; pointer-events: none; z-index: 9999; display: none;
    border-top: ${Math.round(compiled.height * zone.top)}px solid rgba(56,189,248,0.14);
    border-bottom: ${Math.round(compiled.height * zone.bottom)}px solid rgba(56,189,248,0.14);
    border-left: ${Math.round(compiled.width * zone.left)}px solid rgba(56,189,248,0.14);
    border-right: ${Math.round(compiled.width * zone.right)}px solid rgba(56,189,248,0.14);
    box-sizing: border-box;
  }
  #chitra-hud {
    position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); z-index: 10000;
    background: rgba(18, 18, 22, 0.92); backdrop-filter: blur(12px);
    border: 1px solid rgba(255,255,255,0.14); border-radius: 12px;
    padding: 8px 14px; display: flex; align-items: center; gap: 12px;
    color: #f4f4f5; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
  }
  #chitra-hud button {
    background: rgba(255,255,255,0.1); color: #fff; border: 0; border-radius: 6px;
    padding: 5px 10px; cursor: pointer; font: inherit;
  }
  #chitra-hud button:hover { background: rgba(255,255,255,0.2); }
  #chitra-scrub { width: 320px; accent-color: #38bdf8; }
</style>
<div id="chitra-hud">
  <button id="chitra-play">Play</button>
  <input id="chitra-scrub" type="range" min="0" max="${compiled.durationMs}" value="0" step="1"/>
  <span id="chitra-tc">00.00s / ${(compiled.durationMs / 1000).toFixed(2)}s</span>
  <button id="chitra-safe-btn">Safe Zone [G]</button>
</div>
<script>
(function(){
  const stage = document.getElementById("stage");
  const safeEl = document.createElement("div");
  safeEl.id = "chitra-safezone";
  stage.appendChild(safeEl);
  function fitStage(){
    const s = Math.min((window.innerWidth - 40) / ${compiled.width}, (window.innerHeight - 96) / ${compiled.height}, 1);
    stage.style.transform = "scale(" + s.toFixed(4) + ")";
  }
  fitStage();
  window.addEventListener("resize", fitStage);

  const scrub = document.getElementById("chitra-scrub");
  const tc = document.getElementById("chitra-tc");
  const playBtn = document.getElementById("chitra-play");
  const safeBtn = document.getElementById("chitra-safe-btn");
  let ms = 0, playing = false, raf = 0, lastTs = 0;

  function renderAt(nextMs) {
    ms = Math.max(0, Math.min(${compiled.durationMs}, nextMs));
    scrub.value = String(Math.round(ms));
    tc.textContent = (ms / 1000).toFixed(2).padStart(5, "0") + "s / ${(compiled.durationMs / 1000).toFixed(2)}s";
    window.__chitra.seek(ms);
  }
  function tick(ts) {
    if (!playing) return;
    if (lastTs) {
      ms += ts - lastTs;
      if (ms >= ${compiled.durationMs}) ms = 0;
      renderAt(ms);
    }
    lastTs = ts;
    raf = requestAnimationFrame(tick);
  }
  function togglePlay() {
    playing = !playing;
    playBtn.textContent = playing ? "Pause" : "Play";
    lastTs = 0;
    if (playing) raf = requestAnimationFrame(tick);
    else cancelAnimationFrame(raf);
  }
  playBtn.onclick = togglePlay;
  scrub.oninput = () => { if (playing) togglePlay(); renderAt(Number(scrub.value)); };
  safeBtn.onclick = () => { safeEl.style.display = safeEl.style.display === "block" ? "none" : "block"; };
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") { e.preventDefault(); togglePlay(); }
    else if (e.key === "ArrowRight") { if (playing) togglePlay(); renderAt(ms + 1000 / ${compiled.fps}); }
    else if (e.key === "ArrowLeft") { if (playing) togglePlay(); renderAt(ms - 1000 / ${compiled.fps}); }
    else if (e.key.toLowerCase() === "g") { safeBtn.click(); }
  });
  window.__chitra.ready().then(() => renderAt(0));
  const es = new EventSource("/__chitra_events");
  es.onmessage = () => location.reload();
})();
</script>`;
  return compiled.html.replace("</body>", `${hud}\n</body>`);
}

export function startPreviewServer(
  scoreFile: string,
  opts: { port?: number } = {}
): Promise<{ url: string; close: () => void }> {
  const absScore = path.resolve(scoreFile);
  if (!existsSync(absScore)) throw new Error(`score file not found: ${absScore}`);
  const projectDir = path.dirname(absScore);
  const clients = new Set<http.ServerResponse>();

  const watcher = watch(absScore, { persistent: false }, () => {
    for (const res of clients) {
      res.write("data: reload\n\n");
    }
  });

  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
    if (reqPath === "/__chitra_events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (reqPath === "/" || reqPath === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(buildPreviewHtml(absScore));
      return;
    }
    const rel = reqPath.replace(/^\/+/, "");
    const target = path.resolve(projectDir, rel);
    if (!target.startsWith(projectDir + path.sep) || !existsSync(target) || statSync(target).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
    res.end(readFileSync(target));
  });

  return new Promise((resolve) => {
    server.listen(opts.port ?? 4321, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : (opts.port ?? 4321);
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => {
          watcher.close();
          for (const res of clients) res.end();
          server.close();
        },
      });
    });
  });
}
