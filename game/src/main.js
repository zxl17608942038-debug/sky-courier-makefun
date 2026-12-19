"use strict";
/* Sky Courier — Dawn Post.
   An original browser flight game. You fly the dawn post between sky
   stations: thread the golden rings, gather star-stamps, dodge storm
   clouds and startled geese, and ride the telegraphed wind gusts.
   Keyboard, mouse and touch all steer; no network, no assets. */

const W = 960, H = 540;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const shot = new URLSearchParams(location.search).get("shot");

const PALETTES = [
  { name: "First Light",  top: "#7fb2dd", mid: "#cfe6f2", low: "#f7dfae", sun: "#fff3c4", far: "#8aa7c4", near: "#5d7d9c", sea: "#a8c8dc" },
  { name: "Amber Coast",  top: "#6fa8cf", mid: "#f2d8a7", low: "#f9c784", sun: "#ffe9a8", far: "#7d9bb5", near: "#52738c", sea: "#93b8cc" },
  { name: "Rose Cliffs",  top: "#8d9fd6", mid: "#eec9c9", low: "#f7bfa5", sun: "#ffe3b3", far: "#8b93b8", near: "#5d648c", sea: "#a9b4d4" },
  { name: "Violet Reach", top: "#5d6fb8", mid: "#a8a3d9", low: "#e8b7c8", sun: "#ffd9a0", far: "#6d74a8", near: "#454d7d", sea: "#7e8cc0" },
  { name: "Night Post",   top: "#1d2a52", mid: "#3d4a7d", low: "#7d6a9c", sun: "#f4ead0", far: "#33406e", near: "#232f52", sea: "#2c3a66" },
];

let seed = 20261219;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function rr(a, b) { return a + rnd() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

/* ---------- synthesised sound (WebAudio, no files) ---------- */
const Sound = {
  ac: null, muted: false,
  ensure() {
    if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* silent */ } }
    if (this.ac && this.ac.state === "suspended") this.ac.resume();
  },
  tone(freq, dur, type, gain, slideTo) {
    if (!this.ac || this.muted) return;
    const t = this.ac.currentTime, o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ac.destination); o.start(t); o.stop(t + dur);
  },
  ring(combo) { this.tone(660 + combo * 60, 0.22, "sine", 0.09); this.tone(990 + combo * 60, 0.3, "sine", 0.06); },
  star() { this.tone(1320, 0.14, "triangle", 0.07, 1760); },
  hurt() { this.tone(220, 0.28, "sawtooth", 0.07, 110); },
  gust() { this.tone(330, 0.5, "sine", 0.035, 520); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.32, "triangle", 0.08), i * 110)); },
  over() { [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, "triangle", 0.08), i * 170)); },
};

/* ---------- game state ---------- */
const G = {
  state: "title",           // title | play | clear | over | win
  level: 1, score: 0, best: 0, hull: 3, combo: 0, bestCombo: 0,
  distance: 0, goal: 2600, ringsHit: 0, starsGot: 0, mail: 0,
  time: 0, shake: 0, flash: 0, paused: false, msg: "", msgT: 0,
  wind: 0, windNext: 9, windWarn: 0, endless: false,
};
const plane = { x: 180, y: 270, vx: 0, vy: 0, tilt: 0, boost: 1, invuln: 0, trail: [] };
let rings = [], stars = [], storms = [], geese = [], particles = [], clouds = [], popups = [];
let spawnT = 0, starT = 0, stormT = 0, gooseT = 0;

try { G.best = Number(localStorage.getItem("sky-courier-best") || 0) || 0; } catch (e) { G.best = 0; }

function levelSpeed() { return 215 + (G.level - 1) * 34; }
function palette() { return PALETTES[Math.min(G.level - 1, PALETTES.length - 1)]; }

function resetRun() {
  G.level = 1; G.score = 0; G.hull = 3; G.combo = 0; G.bestCombo = 0;
  G.ringsHit = 0; G.starsGot = 0; G.mail = 0; G.endless = false;
  startLevel(1);
}
function startLevel(n) {
  G.level = n; G.distance = 0; G.goal = 2400 + n * 500;
  G.wind = 0; G.windNext = rr(7, 11); G.windWarn = 0;
  plane.x = 180; plane.y = 270; plane.vx = 0; plane.vy = 0; plane.boost = 1; plane.invuln = 1.2;
  plane.trail = []; rings = []; stars = []; storms = []; geese = []; particles = []; popups = [];
  spawnT = 0.4; starT = 1.6; stormT = 2.6; gooseT = 5;
  say("Leg " + n + " — " + palette().name + ". Deliver the dawn post!");
}
function say(text) { G.msg = text; G.msgT = 3.2; }
function popup(x, y, text, colour) { popups.push({ x, y, text, colour, t: 0 }); }
function burst(x, y, colour, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, s = rr(0.3, 1) * (speed || 130);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rr(0.35, 0.8), colour, r: rr(2, 4.5) });
  }
}

for (let i = 0; i < 26; i++) clouds.push({ x: rnd() * W, y: rr(24, 430), s: rr(0.5, 1.5), v: rr(0.25, 0.8) });

/* ---------- input ---------- */
const keys = {};
const pointer = { x: 0, y: 0, down: false, active: false, seen: 0 };
addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true; Sound.ensure();
  if (e.key === "Enter" || e.key === " ") press();
  if (e.key.toLowerCase() === "p" || e.key === "Escape") { if (G.state === "play") G.paused = !G.paused; }
  if (e.key.toLowerCase() === "m") Sound.muted = !Sound.muted;
  if (e.key.toLowerCase() === "r" && G.state !== "title") { resetRun(); G.state = "play"; G.paused = false; }
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  pointer.x = (e.clientX - r.left) / r.width * W;
  pointer.y = (e.clientY - r.top) / r.height * H;
  pointer.active = true; pointer.seen = G.time;
}
canvas.addEventListener("pointermove", toGame);
canvas.addEventListener("pointerdown", (e) => { toGame(e); pointer.down = true; Sound.ensure(); press(); });
addEventListener("pointerup", () => { pointer.down = false; });
function press() {
  if (G.state === "title") { resetRun(); G.state = "play"; }
  else if (G.state === "clear") { startLevel(G.level + 1); G.state = "play"; }
  else if (G.state === "over" || G.state === "win") { resetRun(); G.state = "play"; }
  G.paused = false;
}

/* ---------- update ---------- */
function hurt(why) {
  if (plane.invuln > 0) return;
  G.hull -= 1; G.combo = 0; plane.invuln = 1.6; G.shake = 9; G.flash = 0.35;
  burst(plane.x, plane.y, "#e4572e", 22, 170); Sound.hurt();
  popup(plane.x, plane.y - 34, why, "#e4572e");
  if (G.hull <= 0) {
    G.state = "over"; Sound.over();
    if (G.score > G.best) { G.best = G.score; try { localStorage.setItem("sky-courier-best", String(G.best)); } catch (e) { /* private mode */ } }
  } else say("Hull " + G.hull + " — mind the weather, courier!");
}

function update(dt) {
  G.time += dt;
  for (const c of clouds) { c.x -= (18 + levelSpeed() * 0.22) * c.v * dt; if (c.x < -160) { c.x = W + 60; c.y = rr(24, 430); } }
  for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; }
  particles = particles.filter((p) => p.t < p.life);
  for (const p of popups) { p.t += dt; p.y -= 42 * dt; }
  popups = popups.filter((p) => p.t < 1.1);
  if (G.msgT > 0) G.msgT -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
  if (G.flash > 0) G.flash -= dt;
  if (G.state !== "play" || G.paused) return;

  /* steering: keys give thrust, the pointer is a gentle magnet */
  let ax = 0, ay = 0;
  if (keys["arrowleft"] || keys["a"]) ax -= 1500;
  if (keys["arrowright"] || keys["d"]) ax += 1500;
  if (keys["arrowup"] || keys["w"]) ay -= 1700;
  if (keys["arrowdown"] || keys["s"]) ay += 1700;
  if (pointer.active && G.time - pointer.seen < 4 && !ax && !ay) {
    ax = clamp((pointer.x - plane.x) * 7, -1500, 1500);
    ay = clamp((pointer.y - plane.y) * 8, -1750, 1750);
  }
  const boosting = (keys[" "] || pointer.down) && plane.boost > 0.02;
  if (boosting) { plane.boost = Math.max(0, plane.boost - dt * 0.42); ax += 900; burst(plane.x - 26, plane.y + 4, "#ffd166", 1, 60); }
  else plane.boost = Math.min(1, plane.boost + dt * 0.16);

  /* wind gusts, always telegraphed */
  G.windNext -= dt;
  if (G.windNext < 1.4 && G.windNext > 0 && G.windWarn <= 0) { G.windWarn = 1.4; say("Wind rising… hold your line!"); Sound.gust(); }
  if (G.windWarn > 0) G.windWarn -= dt;
  if (G.windNext <= 0) { G.wind = rr(-1, 1) * (150 + G.level * 36); G.windNext = rr(6.5, 11); setTimeout(() => { G.wind = 0; }, 2600); }

  plane.vx += ax * dt; plane.vy += (ay + G.wind) * dt;
  plane.vx *= Math.pow(0.12, dt); plane.vy *= Math.pow(0.10, dt);
  plane.x = clamp(plane.x + plane.vx * dt, 44, W - 120);
  plane.y = clamp(plane.y + plane.vy * dt, 46, H - 64);
  plane.tilt = lerp(plane.tilt, clamp(plane.vy / 620, -0.55, 0.55), 1 - Math.pow(0.001, dt));
  if (plane.invuln > 0) plane.invuln -= dt;
  plane.trail.push({ x: plane.x - 24, y: plane.y + 6, t: 0 });
  for (const t of plane.trail) { t.t += dt; t.x -= levelSpeed() * 0.55 * dt; }
  plane.trail = plane.trail.filter((t) => t.t < 0.55);

  const scroll = levelSpeed() * (boosting ? 1.45 : 1);
  G.distance += scroll * dt;
  G.score += Math.round(scroll * dt * 0.06);
  if (G.distance >= G.goal) {
    G.mail += 1; G.score += 250 + G.hull * 50; Sound.clear();
    if (G.level >= 5 && !G.endless) { G.state = "win"; }
    else G.state = "clear";
    if (G.score > G.best) { G.best = G.score; try { localStorage.setItem("sky-courier-best", String(G.best)); } catch (e) { /* private mode */ } }
    return;
  }

  /* spawns */
  spawnT -= dt; starT -= dt; stormT -= dt; gooseT -= dt;
  if (spawnT <= 0) { rings.push({ x: W + 70, y: rr(90, H - 120), r: Math.max(34, 52 - G.level * 3), done: false, spin: rnd() * 6 }); spawnT = rr(1.5, 2.3) - Math.min(0.5, G.level * 0.07); }
  if (starT <= 0) { const y = rr(80, H - 110); for (let i = 0; i < 4; i++) stars.push({ x: W + 60 + i * 46, y: y + Math.sin(i * 1.2) * 22, got: false }); starT = rr(2.6, 4.2); }
  if (stormT <= 0) { storms.push({ x: W + 90, y: rr(80, H - 110), r: rr(38, 58), seed: rnd() * 10 }); stormT = Math.max(1.5, rr(2.8, 4.4) - G.level * 0.32); }
  if (gooseT <= 0 && G.level >= 2) { const y = rr(90, H - 130); for (let i = 0; i < 3; i++) geese.push({ x: W + 70 + i * 52, y: y + i * 26, ph: rnd() * 6 }); gooseT = rr(5, 8); }

  for (const r of rings) {
    r.x -= scroll * dt; r.spin += dt * 2.2;
    if (!r.done && Math.abs(r.x - plane.x) < 16) {
      r.done = true;
      const off = Math.abs(r.y - plane.y);
      if (off < r.r * 0.72) {
        G.combo += 1; G.bestCombo = Math.max(G.bestCombo, G.combo); G.ringsHit += 1;
        const pts = 100 + (G.combo - 1) * 40 + (off < r.r * 0.3 ? 50 : 0);
        G.score += pts; plane.boost = Math.min(1, plane.boost + 0.18);
        popup(r.x, r.y - r.r - 8, "+" + pts + (off < r.r * 0.3 ? " dead centre!" : ""), "#f7b801");
        burst(r.x, r.y, "#ffd166", 18, 150); Sound.ring(G.combo);
      } else if (off < r.r + 22) { popup(r.x, r.y - r.r - 8, "clipped it!", "#f4e9d4"); G.combo = 0; }
      else { popup(r.x, r.y - r.r - 8, "missed", "#c9d4e4"); G.combo = 0; }
    }
  }
  rings = rings.filter((r) => r.x > -90);
  for (const s of stars) {
    s.x -= scroll * dt;
    if (!s.got && Math.hypot(s.x - plane.x, s.y - plane.y) < 34) {
      s.got = true; G.starsGot += 1; G.score += 25; plane.boost = Math.min(1, plane.boost + 0.12);
      popup(s.x, s.y - 18, "+25", "#ffe9a8"); burst(s.x, s.y, "#ffe9a8", 8, 90); Sound.star();
    }
  }
  stars = stars.filter((s) => !s.got && s.x > -40);
  for (const s of storms) {
    s.x -= scroll * 0.92 * dt;
    if (Math.hypot(s.x - plane.x, s.y - plane.y) < s.r * 0.82) hurt("Storm hit!");
  }
  storms = storms.filter((s) => s.x > -110);
  for (const g of geese) {
    g.x -= (scroll + 55) * dt; g.ph += dt * 7;
    if (Math.hypot(g.x - plane.x, g.y + Math.sin(g.ph) * 8 - plane.y) < 30) hurt("Goose strike!");
  }
  geese = geese.filter((g) => g.x > -60);
}

/* ---------- drawing ---------- */
function ridge(base, amp, speed, colour, phase) {
  ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 24) {
    const t = (x + G.distance * speed + phase) * 0.008;
    ctx.lineTo(x, base - Math.abs(Math.sin(t)) * amp - Math.sin(t * 2.7) * amp * 0.3);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function drawCloud(x, y, s, dark, seedv) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = dark ? "#46506e" : "rgba(255,255,255,0.88)";
  for (const [cx, cy, r] of [[-34, 6, 24], [-8, -8, 32], [22, -4, 27], [44, 8, 20], [4, 10, 28]]) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  if (dark) {
    ctx.fillStyle = "#ffd166";
    const flick = Math.sin(G.time * 9 + (seedv || 0)) > 0.55;
    if (flick) { ctx.beginPath(); ctx.moveTo(-2, 22); ctx.lineTo(10, 22); ctx.lineTo(2, 40); ctx.lineTo(14, 40); ctx.lineTo(-8, 66); ctx.lineTo(-2, 44); ctx.lineTo(-12, 44); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = "rgba(160,190,230,0.55)"; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 18, 30); ctx.lineTo(i * 18 - 7, 52); ctx.stroke(); }
  }
  ctx.restore();
}
function drawPlane() {
  ctx.save(); ctx.translate(plane.x, plane.y); ctx.rotate(plane.tilt);
  if (plane.invuln > 0 && G.state === "play" && Math.sin(G.time * 18) > 0.3) ctx.globalAlpha = 0.45;
  /* wings */
  ctx.fillStyle = "#c0392b";
  ctx.beginPath(); ctx.moveTo(-6, 2); ctx.lineTo(-30, -26); ctx.lineTo(-12, -28); ctx.lineTo(8, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, 8); ctx.lineTo(-28, 30); ctx.lineTo(-10, 30); ctx.lineTo(8, 10); ctx.closePath(); ctx.fill();
  /* fuselage */
  const body = ctx.createLinearGradient(0, -12, 0, 14);
  body.addColorStop(0, "#fdf6e3"); body.addColorStop(1, "#e8d5ae");
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(38, 2); ctx.quadraticCurveTo(20, -11, -14, -8);
  ctx.lineTo(-30, -16); ctx.lineTo(-26, 0); ctx.lineTo(-30, 14); ctx.lineTo(-12, 10);
  ctx.quadraticCurveTo(20, 13, 38, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(90,60,30,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  /* tail + stripe + cockpit + mail sack */
  ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.moveTo(-28, -4); ctx.lineTo(-40, -20); ctx.lineTo(-30, -2); ctx.closePath(); ctx.fill();
  ctx.fillRect(-14, 3, 42, 4);
  ctx.fillStyle = "#7fb2dd"; ctx.beginPath(); ctx.ellipse(12, -6, 10, 6, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a5a2b"; ctx.beginPath(); ctx.ellipse(-4, 13, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fdf6e3"; ctx.font = "bold 8px Georgia"; ctx.textAlign = "center"; ctx.fillText("✉", -4, 16);
  /* propeller */
  ctx.strokeStyle = "rgba(60,40,20,0.75)"; ctx.lineWidth = 3;
  const pa = G.time * 42;
  ctx.beginPath(); ctx.moveTo(39, 2 + Math.sin(pa) * 17); ctx.lineTo(39, 2 - Math.sin(pa) * 17); ctx.stroke();
  ctx.fillStyle = "#5a3d1e"; ctx.beginPath(); ctx.arc(38, 2, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawRing(r) {
  ctx.save(); ctx.translate(r.x, r.y);
  const squash = 0.82 + Math.sin(r.spin) * 0.18;
  ctx.scale(squash, 1);
  ctx.strokeStyle = r.done ? "rgba(247,184,1,0.35)" : "#f7b801"; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(0, 0, r.r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r.r, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = r.spin + i * Math.PI / 4;
    ctx.fillStyle = "#fff3c4"; ctx.beginPath();
    ctx.arc(Math.cos(a) * r.r, Math.sin(a) * r.r, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawStar(s) {
  ctx.save(); ctx.translate(s.x, s.y + Math.sin(G.time * 3 + s.x * 0.02) * 4); ctx.rotate(G.time * 1.6);
  ctx.fillStyle = "#ffd166"; ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? 6 : 14, a = i * Math.PI / 5 - Math.PI / 2;
    ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#c98a00"; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}
function drawGoose(g) {
  const y = g.y + Math.sin(g.ph) * 8, flap = Math.sin(g.ph * 1.7) * 12;
  ctx.save(); ctx.translate(g.x, y);
  ctx.fillStyle = "#fdf6e3";
  ctx.beginPath(); ctx.ellipse(0, 0, 17, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(-16, -16 - flap); ctx.lineTo(6, -6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2, 4); ctx.lineTo(-14, 15 + flap); ctx.lineTo(6, 7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#fdf6e3"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(13, -3); ctx.quadraticCurveTo(24, -10, 27, -5); ctx.stroke();
  ctx.fillStyle = "#f39c12"; ctx.beginPath(); ctx.moveTo(29, -6); ctx.lineTo(38, -3); ctx.lineTo(29, -1); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(16,24,46,0.62)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = "rgba(244,233,212,0.35)"; ctx.lineWidth = 1; ctx.stroke();
}
function text(str, x, y, size, colour, align, bold) {
  ctx.fillStyle = colour || "#f4e9d4"; ctx.textAlign = align || "left";
  ctx.font = (bold ? "bold " : "") + size + "px Georgia, serif";
  ctx.fillText(str, x, y);
}
function drawHUD() {
  panel(14, 12, 300, 64);
  text("SCORE " + G.score, 28, 40, 24, "#ffe9a8", "left", true);
  text("Leg " + G.level + " · " + palette().name, 28, 64, 15, "#cfe0f2");
  panel(W - 246, 12, 232, 64);
  text("Hull " + "♥".repeat(Math.max(0, G.hull)) + "♡".repeat(Math.max(0, 3 - G.hull)), W - 28, 40, 21, "#ff9d8a", "right", true);
  text("Combo ×" + G.combo + "   Rings " + G.ringsHit + "   ★ " + G.starsGot, W - 28, 64, 15, "#cfe0f2", "right");
  /* route progress + boost */
  panel(14, H - 44, W - 28, 32);
  text("✉ next station", 28, H - 22, 14, "#f4e9d4");
  ctx.fillStyle = "rgba(244,233,212,0.25)"; ctx.beginPath(); ctx.roundRect(150, H - 33, 520, 10, 5); ctx.fill();
  ctx.fillStyle = "#ffd166"; ctx.beginPath(); ctx.roundRect(150, H - 33, 520 * clamp(G.distance / G.goal, 0, 1), 10, 5); ctx.fill();
  text("Boost", 700, H - 22, 14, "#f4e9d4");
  ctx.fillStyle = "rgba(244,233,212,0.25)"; ctx.beginPath(); ctx.roundRect(752, H - 33, 170, 10, 5); ctx.fill();
  ctx.fillStyle = "#7fd4c1"; ctx.beginPath(); ctx.roundRect(752, H - 33, 170 * plane.boost, 10, 5); ctx.fill();
  if (G.windWarn > 0) text("⚠ WIND RISING ⚠", W / 2, 104, 22, "#ffd166", "center", true);
  else if (G.wind !== 0) text(G.wind > 0 ? "▼ downdraft ▼" : "▲ updraft ▲", W / 2, 104, 20, "#cfe0f2", "center", true);
  if (G.msgT > 0) text(G.msg, W / 2, 132, 19, "#fdf6e3", "center", true);
  if (Sound.muted) text("muted (M)", W - 28, 96, 14, "#c9d4e4", "right");
}
function bigTitle(lines) {
  panel(W / 2 - 330, 96, 660, 348);
  let y = 168;
  for (const [str, size, colour, bold] of lines) { text(str, W / 2, y, size, colour, "center", bold); y += size + 16; }
}
function draw() {
  const pal = palette();
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-G.shake, G.shake), rr(-G.shake, G.shake));
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, pal.top); sky.addColorStop(0.55, pal.mid); sky.addColorStop(1, pal.low);
  ctx.fillStyle = sky; ctx.fillRect(-12, -12, W + 24, H + 24);
  /* sun / moon + stars on the night leg */
  if (G.level >= 5) { ctx.fillStyle = "rgba(255,255,255,0.85)"; for (let i = 0; i < 70; i++) { const sx = (i * 137) % W, sy = (i * 89) % 300; ctx.fillRect(sx, sy, 2, 2); } }
  const glow = ctx.createRadialGradient(790, 104, 8, 790, 104, 150);
  glow.addColorStop(0, pal.sun); glow.addColorStop(1, "rgba(255,243,196,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(790, 104, 150, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(790, 104, 34, 0, Math.PI * 2); ctx.fill();
  for (const c of clouds) if (c.s < 0.9) drawCloud(c.x, c.y, c.s, false, 0);
  ridge(452, 96, 0.35, pal.far, 400);
  ridge(508, 74, 0.7, pal.near, 1200);
  ctx.fillStyle = pal.sea; ctx.fillRect(-12, H - 26, W + 24, 38);
  for (const r of rings) drawRing(r);
  for (const s of stars) drawStar(s);
  for (const s of storms) drawCloud(s.x, s.y, s.r / 34, true, s.seed);
  for (const g of geese) drawGoose(g);
  for (const t of plane.trail) { ctx.fillStyle = "rgba(255,255,255," + (0.5 * (1 - t.t / 0.55)) + ")"; ctx.beginPath(); ctx.arc(t.x, t.y, 3 + t.t * 9, 0, Math.PI * 2); ctx.fill(); }
  drawPlane();
  for (const c of clouds) if (c.s >= 0.9) { ctx.globalAlpha = 0.75; drawCloud(c.x, c.y, c.s, false, 0); ctx.globalAlpha = 1; }
  for (const p of particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.colour; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const p of popups) text(p.text, p.x, p.y, 19, p.colour, "center", true);
  if (G.flash > 0) { ctx.fillStyle = "rgba(228,87,46," + G.flash * 0.5 + ")"; ctx.fillRect(-12, -12, W + 24, H + 24); }
  ctx.restore();

  if (G.state === "title") {
    bigTitle([
      ["SKY COURIER", 58, "#ffe9a8", true],
      ["— Dawn Post —", 26, "#cfe0f2", false],
      ["Fly the mail through five sky legs. Thread golden rings,", 19, "#f4e9d4", false],
      ["gather star-stamps, dodge storms and geese, ride the wind.", 19, "#f4e9d4", false],
      ["Mouse / touch / WASD / arrows steer · Space boosts", 18, "#cfe0f2", false],
      [G.best ? "Best score " + G.best : "Three hull hearts. Five legs. One dawn.", 18, "#ffd166", false],
      ["Click or press Enter to take off", 23, "#7fd4c1", true],
    ]);
  } else if (G.state === "clear") {
    drawHUD();
    bigTitle([
      ["✉ DELIVERED!", 46, "#7fd4c1", true],
      ["Leg " + G.level + " complete — the station keeper waves you on.", 20, "#f4e9d4", false],
      ["Score " + G.score + "   ·   Rings " + G.ringsHit + "   ·   ★ " + G.starsGot, 21, "#ffe9a8", true],
      ["Next: Leg " + (G.level + 1) + " — " + PALETTES[Math.min(G.level, 4)].name + ", faster weather.", 19, "#cfe0f2", false],
      ["Click or press Enter to fly on", 23, "#7fd4c1", true],
    ]);
  } else if (G.state === "over") {
    drawHUD();
    bigTitle([
      ["DOWN IN THE CLOUDS", 42, "#ff9d8a", true],
      ["The mail is soggy, but the courier swims home.", 20, "#f4e9d4", false],
      ["Score " + G.score + "   ·   Best " + G.best, 23, "#ffe9a8", true],
      ["Leg " + G.level + " · Rings " + G.ringsHit + " · ★ " + G.starsGot + " · Best combo ×" + G.bestCombo, 19, "#cfe0f2", false],
      ["Click, Enter or R to fly again", 23, "#7fd4c1", true],
    ]);
  } else if (G.state === "win") {
    drawHUD();
    bigTitle([
      ["☀ THE WHOLE DAWN DELIVERED ☀", 38, "#ffe9a8", true],
      ["Five legs flown, every letter home before breakfast.", 20, "#f4e9d4", false],
      ["Score " + G.score + "   ·   Best " + G.best, 23, "#ffe9a8", true],
      ["Rings " + G.ringsHit + " · ★ " + G.starsGot + " · Best combo ×" + G.bestCombo, 19, "#cfe0f2", false],
      ["Click or Enter for a fresh route (R restarts any time)", 21, "#7fd4c1", true],
    ]);
  } else {
    drawHUD();
    if (G.paused) bigTitle([["PAUSED", 48, "#ffe9a8", true], ["P or Esc to resume · R to restart · M to mute", 20, "#f4e9d4", false]]);
  }
}

/* ---------- screenshot states (?shot=title|play|clear|over) ---------- */
function stageShot(name) {
  seed = 424242; resetRun();
  if (name === "title") { G.state = "title"; plane.x = 300; plane.y = 400; }
  if (name === "play" || name === "clear" || name === "over") {
    G.state = "play"; G.level = 3; G.score = 2840; G.hull = 2; G.combo = 4; G.ringsHit = 11; G.starsGot = 17;
    G.distance = G.goal * 0.62; plane.x = 250; plane.y = 258; plane.tilt = -0.18; plane.invuln = 0;
    rings = [{ x: 470, y: 240, r: 44, done: false, spin: 1.2 }, { x: 760, y: 330, r: 44, done: false, spin: 3.4 }];
    stars = [0, 1, 2, 3].map((i) => ({ x: 540 + i * 46, y: 150 + Math.sin(i * 1.2) * 22, got: false }));
    storms = [{ x: 660, y: 130, r: 50, seed: 3 }];
    geese = [0, 1, 2].map((i) => ({ x: 600 + i * 54, y: 420 + i * 24, ph: i * 2 }));
    popup(470, 180, "+220 dead centre!", "#f7b801");
    G.msg = "Leg 3 — Rose Cliffs. Deliver the dawn post!"; G.msgT = 3;
    if (name === "clear") G.state = "clear";
    if (name === "over") { G.state = "over"; G.hull = 0; G.best = 3910; }
  }
  for (let i = 0; i < 30; i++) update(1 / 60);
  if (name !== "play") { /* keep the staged state after warm-up */ }
  draw();
}
if (shot) stageShot(shot);
else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    update(dt); draw(); requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
