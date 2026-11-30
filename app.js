"use strict";
/* ============================================================ basics */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const Q = location.search;
const MUTE = /[?&]mute\b/.test(Q);
const FAST = /[?&]fast\b/.test(Q);
const SONG = "7SDrjwtfKMk";
const stage = $("#stage"), book = $("#book"), tv = $("#tv");
const PAGES = $$(".page");
const LAST = PAGES.length - 1;
function el(tag, cls, html){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
const SR = () => stage.getBoundingClientRect();
const later = (ms, f) => setTimeout(f, FAST ? Math.min(ms, 60) : ms);
const NS = "http://www.w3.org/2000/svg";
let uid = 0;

/* ============================================================ in-app browsers → the real browser */
const UA = navigator.userAgent, ANDROID = /Android/i.test(UA);
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|Twitter/i.test(UA) && !/[?&]stay\b/.test(Q);
if (IN_APP){
  const here = location.host + location.pathname + Q, out = $("#eOut");
  out.href = ANDROID
    ? `intent://${here}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${here}${Q ? "&" : "?"}stay`)};end`
    : `x-safari-https://${here}`;
  out.textContent = ANDROID ? "Open in Chrome ›" : "Open in Safari ›";
  $("#eWhere").textContent = ANDROID ? "Chrome" : "Safari";
  $("#eIos").innerHTML = ANDROID
    ? "If nothing happens, tap <b>⋮</b> at the top right, then <b>Open in Chrome</b>."
    : "If nothing happens, tap <b>•••</b> at the top right, then <b>Open in external browser</b>.";
  $("#escape").hidden = false;
  $("#eStay").addEventListener("click", () => { $("#escape").hidden = true; quiet(); });
  setTimeout(() => out.click(), 250);
}

/* ============================================================ taps */
/* right after something opens or closes, ignore taps for a moment, so the second half of a
   double tap can't land on whatever just appeared under the finger */
let quietT = 0, tapT = -1e9;
const quiet = (ms = 450) => { quietT = Math.max(quietT, performance.now() + ms); };
document.addEventListener("click", (e) => {
  const t = performance.now();
  if (t < quietT || (e.isTrusted && t - tapT < 600)){ e.stopImmediatePropagation(); e.preventDefault(); }
}, true);

/* taps are read from the touches, far more forgivingly than the phone's own click (a slipping
   finger or a slow press still counts), and the phone's click is cancelled so nothing fires twice */
const TAP = "button, [data-tap]";
const LAYER = ".layer, #stage";
const NEAR = [[0, -10], [0, 10], [-10, 0], [10, 0], [-9, -9], [9, -9], [-9, 9], [9, 9]];
const fingers = new Map();
function aim(x, y, n){
  if (n.closest(TAP)) return n;
  for (const [dx, dy] of NEAR){
    const m = document.elementFromPoint(x + dx, y + dy);
    if (m && m.closest(TAP)) return m;
  }
  return n;
}
document.addEventListener("touchstart", (e) => {
  if (e.touches.length === e.changedTouches.length) fingers.clear();
  for (const t of e.changedTouches){
    const n = t.target.closest ? t.target : t.target.parentElement;
    if (!n || n.closest("a[href]")) continue;
    const m = aim(t.clientX, t.clientY, n);
    fingers.set(t.identifier, { n: m, a: m.closest(TAP) || m, x: t.clientX, y: t.clientY, t0: performance.now(), far: false, long: false,
      lim: n.closest("#book") ? 16 : 30 });
  }
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    if (f && Math.hypot(t.clientX - f.x, t.clientY - f.y) > f.lim) f.far = true;
  }
}, { passive: true });
document.addEventListener("touchend", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    fingers.delete(t.identifier);
    if (!f || f.far || performance.now() - f.t0 > 2000) continue;
    if (e.cancelable) e.preventDefault();
    tap(f);
  }
}, { passive: false });
document.addEventListener("touchcancel", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    fingers.delete(t.identifier);
    if (f && f.long && !f.far) tap(f);
  }
}, { passive: true });
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  fingers.forEach((f) => (f.long = true));
});
function tap(f){
  tapT = performance.now();
  const a = f.a, n = f.n.isConnected ? f.n : a;
  if (!a.isConnected) return;
  const r = a.getBoundingClientRect();
  const x = Math.min(Math.max(f.x, r.left + 1), r.right - 1), y = Math.min(Math.max(f.y, r.top + 1), r.bottom - 1);
  const top = document.elementFromPoint(x, y);
  if (!top || !(a.contains(top) || (top.contains(a) && top.closest(LAYER) === a.closest(LAYER)))) return;
  n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window, detail: 1, clientX: x, clientY: y }));
}
function holdBack(b, ms = 800){
  if (!b) return b;
  b.classList.add("wait");
  setTimeout(() => b.classList.remove("wait"), FAST ? 60 : ms);
  return b;
}

/* ============================================================ the yellow "tap here" pill */
const coach = $("#coach"), cLbl = $("#coachLbl"), cHand = $("#coachHand");
let coachFor = null, coachSince = 0;
const onScreen = (b, s = SR(), top = 64) => {
  if (!b || !b.isConnected || b.classList.contains("wait")) return false;
  const r = b.getBoundingClientRect();
  return r.height > 0 && r.top > s.top + top && r.bottom < s.bottom - 8;
};
/* what she should tap next: the song first if YouTube needs a tap, then an untried little moment, then "next" */
function cueTarget(){
  if (!$("#escape").hidden) return null;
  if (adNow) return tv.classList.contains("show") && onScreen(tv, SR(), 4) ? [tv, "Tap Skip on the video when it shows", "above"] : null;
  if (blocked) return onScreen(bSong, SR(), -100) ? [bSong, "Tap here to start the song", "below"] : null;
  const p = PAGES[PAGE];
  if (!p) return null;
  const s = SR();
  for (const b of $$("[data-act]:not(.used)", p)) if (onScreen(b, s) && b.closest(".in")) return [b, b.dataset.act];
  const t = p.querySelector(".turnBtn");
  if (t && onScreen(t, s) && t.getBoundingClientRect().bottom + coach.offsetHeight + 12 < s.bottom)
    return [t, PAGE === 0 ? "Tap for the first line" : PAGE === LAST - 1 ? "Tap for the last page" : "Tap for the next line"];
  return null;
}
function coachLoop(){
  requestAnimationFrame(coachLoop);
  if (PAGE < 0) return;
  const hit = cueTarget(), now = performance.now();
  if (!hit){ coachFor = null; coach.classList.remove("on"); return; }
  const [b, text, want] = hit;
  if (b !== coachFor){ coachFor = b; coachSince = now; }
  if (now - coachSince < (FAST ? 50 : 700)){ coach.classList.remove("on"); return; }
  if (cLbl.textContent !== text) cLbl.textContent = text;
  const s = SR(), r = b.getBoundingClientRect(), w = coach.offsetWidth, h = coach.offsetHeight;
  let place = want || "below";
  if (place === "below" && r.bottom - s.top + h + 6 > s.height - 8) place = "above";
  if (place === "above" && r.top - s.top - h - 6 < 8) place = "below";
  let y = place === "below" ? r.bottom - s.top + 4 : r.top - s.top - h - 4;
  y = clamp(y, 8, s.height - h - 8);
  const x = clamp(r.left + r.width / 2 - s.left - w / 2, 8, s.width - w - 8);
  coach.classList.toggle("above", place === "above");
  cHand.textContent = place === "above" ? "👇" : "👆";
  coach.style.transform = `translate(${x}px, ${y}px)`;
  coach.classList.add("on");
}
requestAnimationFrame(coachLoop);

let toastT = 0;
function toast(msg, ms = 2600){
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms);
}

/* ============================================================ Android: back goes to the previous page */
let guard = 0, leaveT = 0;
document.addEventListener("click", () => {
  if (guard >= 2) return;
  try { history.pushState({ g: guard + 1 }, ""); guard++; } catch (e) {}
}, true);
addEventListener("popstate", () => {
  guard = Math.max(0, guard - 1);
  if (PAGE > 0){ quiet(); go(PAGE - 1); return; }
  if (performance.now() - leaveT < 2500) return history.go(-(guard + 1));
  leaveT = performance.now();
  toast("Press back again to leave", 2400);
});

/* ============================================================ little sounds, kept under the song */
let AC = null, sfxBus = null, noiseBuf = null;
function ac(){
  if (MUTE) return null;
  if (!AC){
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    AC = new C();
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(AC.destination);
    sfxBus = AC.createGain(); sfxBus.gain.value = .55; sfxBus.connect(comp);
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (AC.state === "suspended") AC.resume();
  return AC;
}
const now = () => AC.currentTime;
function tone(f, t, dur, { type = "sine", vol = .1, att = .005 } = {}){
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + .05);
}
function noise(t, dur, { type = "bandpass", f = 1000, to = 0, q = 1, vol = .1, att = .01 } = {}){
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  fl.Q.value = q;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + .05);
}
const bell = (f, t, vol = .05) => [[1, 1, 1.4], [2.76, .3, .6], [5.4, .12, .3]].forEach(([m, a, d]) => tone(f * m, t, d, { vol: vol * a, att: .003 }));
const sfx = {
  page(){ if (!ac()) return; const t = now(); noise(t, .5, { f: 2400, to: 800, q: .6, vol: .025, att: .1 }); },
  /* glass bangles: many short, bright knocks */
  clink(){
    if (!ac()) return;
    const t = now();
    for (let i = 0; i < 9; i++){
      const at = t + i * rnd(.025, .06), f = rnd(2300, 4300);
      tone(f, at, rnd(.18, .35), { vol: .022, att: .001 }); tone(f * 1.51, at, .12, { vol: .01, att: .001 });
    }
  },
  /* the little ankle bells of a dancer */
  ghungroo(){ if (!ac()) return; const t = now(); for (let i = 0; i < 4; i++) tone(rnd(4200, 5600), t + i * .018, .16, { vol: .012, att: .001 }); },
  dip(){ if (!ac()) return; const t = now(); noise(t, .7, { type: "lowpass", f: 900, to: 300, vol: .06, att: .08 }); noise(t + .1, .4, { f: 1800, q: 2, vol: .02 }); },
  drop(){ if (ac()) tone(rnd(900, 1300), now(), .12, { vol: .02, att: .002 }); },
  chime(){ if (!ac()) return; const t = now(); [1046.5, 1318.5, 1568].forEach((f, k) => bell(f, t + k * .1, .02)); },
  twinkle(){ if (!ac()) return; const t = now(); [1568, 2093, 2349.3, 2637, 3136, 3520].forEach((f, k) => bell(f, t + k * .15, .012)); },
};

/* ============================================================ petals, sparks, motes of gold */
const fx = (() => {
  const cv = $("#fx"), c = cv.getContext("2d");
  let W = 0, H = 0, last = 0;
  const want = { petals: 0, motes: 0, sparks: 0 };
  const P = [], M = [], S = [];
  const PET = ["#f39ab4", "#f7b7c8", "#f5a33b", "#f8c46b", "#e8798f"];
  function size(){
    const r = SR(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener("resize", size);
  const petal = (top) => ({ x: rnd(-10, W + 10), y: top ? rnd(-40, -8) : rnd(0, H), r: rnd(4, 7), rot: rnd(0, 6.3), vr: rnd(-1.2, 1.2),
    vy: rnd(14, 28), ph: rnd(0, 6.3), sw: rnd(12, 26), col: pick(PET), fl: rnd(0, 6.3) });
  const mote = (any, hot) => ({ x: rnd(0, W), y: any ? rnd(0, H) : H + rnd(0, 30), r: rnd(.9, 2.3), vy: hot ? rnd(-46, -20) : rnd(-20, -8), ph: rnd(0, 6.3), vx: rnd(-5, 5), hot });
  function set(o = {}){
    Object.assign(want, { petals: 0, motes: 0, sparks: 0 }, o);
    while (P.length < want.petals * .5) P.push(petal(false));
    while (M.length < (want.motes + want.sparks) * .5) M.push(mote(true, want.sparks > 0));
  }
  function burst(x, y, n = 30, cols = ["#fff1c9", "#f3d48f", "#f39ab4", "#ffffff"]){
    for (let i = 0; i < n; i++){
      const a = rnd(0, 6.3), v = rnd(40, 200);
      S.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, ttl: rnd(.8, 1.6), r: rnd(1, 2.6), col: pick(cols) });
    }
  }
  function frame(t){
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    if (!W) size();
    const wantM = want.motes + want.sparks;
    if (!P.length && !M.length && !S.length && !want.petals && !wantM){ if (cv.dataset.clean !== "1"){ c.clearRect(0, 0, W, H); cv.dataset.clean = "1"; } return; }
    cv.dataset.clean = "0";
    c.clearRect(0, 0, W, H);
    if (P.length < want.petals && Math.random() < dt * 2.5) P.push(petal(true));
    for (let i = P.length - 1; i >= 0; i--){
      const p = P[i];
      p.ph += dt; p.fl += dt * 2; p.rot += p.vr * dt;
      p.x += Math.sin(p.ph) * p.sw * .02; p.y += p.vy * dt;
      if (p.y > H + 20){ if (P.length > want.petals) P.splice(i, 1); else Object.assign(p, petal(true)); continue; }
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, .5 + .5 * Math.abs(Math.sin(p.fl)));
      c.globalAlpha = .78; c.fillStyle = p.col;
      c.beginPath(); c.ellipse(0, 0, p.r, p.r * .62, 0, 0, 6.3); c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "lighter";
    if (M.length < wantM && Math.random() < dt * 5) M.push(mote(false, want.sparks > 0));
    for (let i = M.length - 1; i >= 0; i--){
      const p = M[i];
      p.ph += dt * 2; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.ph) * 6) * dt;
      if (p.y < -10){ if (M.length > wantM) M.splice(i, 1); else Object.assign(p, mote(false, want.sparks > 0)); continue; }
      const a = .45 + .4 * Math.sin(p.ph * 1.3), col = p.hot ? "255,150,70" : "255,206,130";
      c.fillStyle = `rgba(${col},${a * .25})`; c.beginPath(); c.arc(p.x, p.y, p.r * 3.4, 0, 6.3); c.fill();
      c.fillStyle = p.hot ? `rgba(255,200,140,${a})` : `rgba(255,236,190,${a})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill();
    }
    for (let i = S.length - 1; i >= 0; i--){
      const p = S[i];
      p.life += dt; if (p.life > p.ttl){ S.splice(i, 1); continue; }
      p.vx *= 1 - dt * 1.2; p.vy = p.vy * (1 - dt * 1.2) + 26 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      c.globalAlpha = 1 - p.life / p.ttl; c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  requestAnimationFrame(frame);
  return { set, burst, size };
})();
const ptIn = (n) => { const r = n.getBoundingClientRect(), s = SR(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 }; };

/* ============================================================ little moments inside the lines */
/* the eight glances of Bharatanatyam (drishti bheda), as the Abhinaya Darpana lists them */
const GLANCES = [
  ["Sama", "straight ahead, still", () => [0, 0, 0, 0]],
  ["Alokita", "a full circle", (u) => { const k = Math.sin(Math.PI * u); return [Math.cos(u * 6.283 - 1.57) * k, Math.sin(u * 6.283 - 1.57) * .8 * k, 0, 0]; }],
  ["Sachi", "from the corner of the eye", () => [1, .05, .16, 0]],
  ["Pralokita", "side to side", (u) => [Math.sin(u * 9.42), 0, 0, 0]],
  ["Nimilita", "half closed", () => [0, .25, .55, 0]],
  ["Ullokita", "looking up", () => [0, -1, 0, 1]],
  ["Anuvritta", "up and down, quickly", (u) => [0, Math.sin(u * 18.85) * .9, 0, .3]],
  ["Avalokita", "looking down", () => [0, 1, .32, 0]],
];
const W = {
  eyes: {
    build(box){
      const id = `e${++uid}`;
      const eye = (cx, flip) => {
        const s = flip ? -1 : 1, x0 = cx - 56 * s, x1 = cx + 56 * s;
        const d = `M${x0} 70 Q${cx - 6 * s} 26 ${x1} 66 Q${cx + 4 * s} 100 ${x0} 70 Z`;
        return { d, wing: `M${x1 - 4 * s} 66 Q${x1 + 12 * s} 58 ${x1 + 20 * s} 50`, brow: `M${x0 + 4 * s} 34 Q${cx} 6 ${x1 + 8 * s} 30` };
      };
      const L = eye(88, true), R = eye(212, false);
      box.innerHTML = `<div class="card eyes"><svg viewBox="0 0 300 130" aria-hidden="true">
        <defs><clipPath id="${id}L"><path d="${L.d}"/></clipPath><clipPath id="${id}R"><path d="${R.d}"/></clipPath>
          <radialGradient id="${id}i"><stop offset="0" stop-color="#6b3f1e"/><stop offset=".7" stop-color="#3a2212"/><stop offset="1" stop-color="#1c0f07"/></radialGradient>
          <radialGradient id="${id}s" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#d19870"/><stop offset=".62" stop-color="#bf8458"/><stop offset="1" stop-color="#bf8458" stop-opacity="0"/></radialGradient></defs>
        <ellipse cx="150" cy="66" rx="175" ry="78" fill="url(#${id}s)"/>
        ${[["L", L, 88], ["R", R, 212]].map(([k, e, cx]) => `
          <g clip-path="url(#${id}${k})"><rect x="${cx - 70}" y="20" width="140" height="90" fill="#f7efe2"/>
            <g class="iris" data-cx="${cx}"><circle r="19" fill="url(#${id}i)"/><circle r="8" fill="#0c0705"/><circle cx="-6" cy="-7" r="4" fill="#fff" opacity=".9"/></g>
            <g class="lid"><rect x="${cx - 70}" y="-40" width="140" height="80" fill="#c48a5e"/><rect x="${cx - 70}" y="37" width="140" height="4" fill="#140c0a"/></g></g>
          <path d="${e.d}" fill="none" stroke="#140c0a" stroke-width="5" stroke-linejoin="round"/>
          <path d="${e.wing}" fill="none" stroke="#140c0a" stroke-width="5" stroke-linecap="round"/>
          <path class="brow" d="${e.brow}" fill="none" stroke="#2a1810" stroke-width="6" stroke-linecap="round"/>`).join("")}
        <circle cx="150" cy="22" r="4.5" fill="#c4283c"/>
      </svg>
      <div class="dname"><b>Eight glances</b><small>the eyes of Bharatanatyam</small></div>
      <div class="count">${GLANCES.map(() => "<i></i>").join("")}</div>
      <button class="pbtn" type="button" data-act="Tap to see the eyes dance">Watch the eyes dance</button></div>`;
      const irises = $$(".iris", box), lids = $$(".lid", box), brows = $$(".brow", box), name = $(".dname", box), dots = $$(".count i", box);
      const cur = [0, 0, 0, 0];
      let seq = -1, t0 = 0, last = 0, running = false;
      const STEP = FAST ? 80 : 1700;
      const draw = (v) => {
        irises.forEach((g) => g.setAttribute("transform", `translate(${+g.dataset.cx + v[0] * 20} ${66 + v[1] * 11})`));
        lids.forEach((l) => l.setAttribute("transform", `translate(0 ${v[2] * 50})`));
        brows.forEach((b) => b.setAttribute("transform", `translate(0 ${-v[3] * 7})`));
      };
      draw(cur);
      const say = (n, sub) => {
        name.classList.add("fade");
        setTimeout(() => { name.innerHTML = `<b>${n}</b><small>${sub}</small>`; name.classList.remove("fade"); }, FAST ? 0 : 220);
      };
      const step = (t) => {
        if (!box.isConnected) return;
        const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
        let target = [0, 0, 0, 0];
        if (running){
          const k = Math.floor((t - t0) / STEP);
          if (k >= GLANCES.length){
            running = false; seq = -1;
            say("Eight glances", "the eyes of Bharatanatyam");
            dots.forEach((d) => d.classList.remove("on"));
            btn.textContent = "Watch them again"; btn.classList.remove("wait");
            sfx.chime();
          } else {
            if (k !== seq){ seq = k; say(GLANCES[k][0], GLANCES[k][1]); dots.forEach((d, j) => d.classList.toggle("on", j <= k)); sfx.ghungroo(); buzz(6); }
            target = GLANCES[k][2](((t - t0) % STEP) / STEP);
          }
        }
        const kk = Math.min(1, dt * 9);
        for (let j = 0; j < 4; j++) cur[j] += (target[j] - cur[j]) * kk;
        draw(cur);
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      const btn = $("button", box);
      btn.addEventListener("click", () => {
        btn.classList.add("used", "wait");
        running = true; t0 = performance.now(); seq = -1;
      });
    },
  },
  bangles: {
    build(box){
      const id = `b${++uid}`, n = 12;
      const rings = Array.from({ length: n }, (_, i) => {
        const x = 62 + i * 16, gold = i === 0 || i === n - 1 || i === 5, d = i % 2 ? 1 : -1;
        const col = gold ? `url(#${id}g)` : `url(#${id}e)`;
        return `<g class="bg" style="--i:${i};--d:${d}"><ellipse cx="${x}" cy="60" rx="8" ry="44" fill="none" stroke="${col}" stroke-width="${gold ? 6 : 7}"/>
          <path d="M${x - 3} 24 Q${x - 7} 60 ${x - 3} 96" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/></g>`;
      }).join("");
      box.innerHTML = `<div class="card"><button class="bangles" type="button" aria-label="Green glass bangles" data-act="Tap the bangles">
        <svg viewBox="0 0 300 120" aria-hidden="true"><defs>
          <linearGradient id="${id}e" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7fd08c"/><stop offset=".5" stop-color="#2c8a47"/><stop offset="1" stop-color="#145c2a"/></linearGradient>
          <linearGradient id="${id}g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe7a6"/><stop offset=".5" stop-color="#d9a44c"/><stop offset="1" stop-color="#8f6420"/></linearGradient></defs>
          <path d="M40 46 Q150 40 260 46 L260 74 Q150 80 40 74 Z" fill="#c88b5c" opacity=".9"/>
          <path d="M40 50 Q150 45 260 50" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="2"/>
          ${rings}</svg>
        <span class="hint">Green glass, like the song says</span></button></div>`;
      const b = $("button", box);
      b.addEventListener("click", () => {
        b.classList.add("used");
        b.classList.remove("ring"); void b.offsetWidth; b.classList.add("ring");
        sfx.clink(); buzz([8, 30, 8]);
        const p = ptIn($("svg", b)); fx.burst(p.x, p.y, 18, ["#bff2c4", "#7fd08c", "#ffe7a6", "#ffffff"]);
      });
    },
  },
  dye: {
    build(box){
      const id = `d${++uid}`;
      const cloth = "M104 24 L196 24 L196 120 Q188 132 178 124 Q168 136 156 126 Q146 138 134 127 Q122 136 114 125 Q106 131 104 121 Z";
      box.innerHTML = `<div class="card dye"><svg viewBox="0 0 300 220" aria-hidden="true"><defs>
          <clipPath id="${id}c"><path d="${cloth}"/></clipPath>
          <linearGradient id="${id}r" x1="0" x2="0" y1="1" y2="0"><stop offset="0" stop-color="#d9406a"/><stop offset=".55" stop-color="#f39ab4"/><stop offset="1" stop-color="#f5a33b"/></linearGradient>
          <radialGradient id="${id}v" cy=".35"><stop offset="0" stop-color="#f06a8e"/><stop offset="1" stop-color="#a3234a"/></radialGradient></defs>
        <rect x="60" y="15" width="180" height="8" rx="4" fill="#b98a4a"/>
        <g class="cloth">
          <path d="${cloth}" fill="#f7efe2"/>
          <g clip-path="url(#${id}c)"><rect class="ink" x="100" y="140" width="100" height="0" fill="url(#${id}r)"/></g>
          <path d="${cloth}" fill="none" stroke="rgba(0,0,0,.15)" stroke-width="1.5"/>
          <path d="M126 26 Q124 80 128 124 M150 26 Q152 84 148 128 M174 26 Q172 80 176 124" fill="none" stroke="rgba(0,0,0,.07)" stroke-width="3"/>
        </g>
        <ellipse cx="150" cy="200" rx="100" ry="15" fill="#5b3a22"/>
        <ellipse cx="150" cy="196" rx="92" ry="12" fill="url(#${id}v)"/>
        <ellipse class="ripple" cx="150" cy="196" rx="0" ry="0" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
        <g class="drops"></g>
      </svg>
      <p class="stays">It stays.</p>
      <button class="pbtn" type="button" data-act="Tap to dip the cloth">Dip the cloth</button></div>`;
      const card = $(".dye", box), ink = $(".ink", box), rip = $(".ripple", box), drops = $(".drops", box), btn = $("button", box);
      const anim = (dur, f) => new Promise((res) => {
        const t0 = performance.now();
        const st = () => { const u = Math.min(1, (performance.now() - t0) / dur); f(u); if (u < 1) requestAnimationFrame(st); else res(); };
        requestAnimationFrame(st);
      });
      btn.addEventListener("click", async () => {
        btn.classList.add("used", "wait");
        card.classList.add("dip"); buzz(10);
        await new Promise((r) => later(900, r));
        sfx.dip();
        await anim(FAST ? 60 : 1500, (u) => {
          const h = 120 * ease(u);
          ink.setAttribute("y", 140 - h); ink.setAttribute("height", h);
          rip.setAttribute("rx", 20 + u * 70); rip.setAttribute("ry", 3 + u * 9); rip.setAttribute("opacity", 1 - u);
        });
        card.classList.remove("dip");
        await new Promise((r) => later(1000, r));
        for (let i = 0; i < 6; i++) later(i * 260, () => {
          const c = document.createElementNS(NS, "circle"), x = rnd(110, 190);
          c.setAttribute("cx", x); c.setAttribute("r", 2.6); c.setAttribute("fill", "#e0567c");
          drops.append(c);
          anim(700, (u) => c.setAttribute("cy", 130 + u * u * 62)).then(() => { c.remove(); sfx.drop(); });
        });
        card.classList.add("done");
        sfx.chime();
        const d = $("#thread .drop"); if (d){ const p = ptIn(d); fx.burst(p.x, p.y, 16, ["#f39ab4", "#f5a33b", "#ffffff"]); }
      });
    },
  },
};
function buildWidgets(p){ $$(".w", p).forEach((b) => W[b.dataset.w].build(b)); }

/* ============================================================ pages */
let PAGE = -1, shownAt = 0, lastScroll = 0, idleT = 0, busy = false, doneDyed = false;
const io = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) reveal(e.target); },
  { root: book, threshold: 0, rootMargin: "0px 0px -9% 0px" });
let revealAt = 0;
function reveal(n){
  io.unobserve(n);
  const t = Math.max(performance.now(), revealAt);
  revealAt = t + (FAST ? 0 : 160);
  setTimeout(() => { if (n.closest(".page.on")) n.classList.add("in"); }, t - performance.now());
}

const V = "?v=1";
PAGES.forEach((p, i) => {
  if (p.dataset.img){
    const f = el("figure", "art"), im = el("img");
    im.alt = ""; im.decoding = "async";
    f.append(im); p.prepend(f);
  }
  if (i < LAST){
    const t = el("div", "turn");
    if (p.dataset.next) t.append(el("p", "tease", p.dataset.next));
    const b = el("button", "pbtn turnBtn", p.dataset.turn || "Next line ›");
    b.type = "button";
    b.addEventListener("click", () => next());
    t.append(b);
    p.append(t);
  }
});
$("#bAgain").addEventListener("click", () => go(1));
$("#jess").addEventListener("click", (e) => { const s = SR(); fx.burst(e.clientX - s.left, e.clientY - s.top, 26); sfx.twinkle(); });
$("#jess").setAttribute("data-tap", "");

function loadArt(p){
  const im = $(".art img", p);
  if (!im) return;
  if (!im.getAttribute("src")){
    im.onload = () => { if (p.classList.contains("on")) im.classList.add("ok"); };
    im.src = `img/${p.dataset.img}.webp${V}`;
  }
  im.classList.remove("ok");
  if (im.complete && im.naturalWidth){ void im.offsetWidth; im.classList.add("ok"); }
}
function preloadArt(p){ if (p && p.dataset.img){ const i = new Image(); i.src = `img/${p.dataset.img}.webp${V}`; } }

function go(i){
  i = clamp(i, 0, LAST);
  if (busy) return;
  const old = PAGES[PAGE];
  const show = () => {
    if (old) old.classList.remove("on", "out");
    PAGE = i;
    const p = PAGES[i];
    $$(".txt > *, .tease", p).forEach((n) => n.classList.remove("in"));
    buildWidgets(p);
    p.classList.add("on");
    book.scrollTop = 0;
    loadArt(p);
    preloadArt(PAGES[i + 1]);
    $("#top").classList.toggle("clear", i === LAST);
    const f = p.dataset.fx;
    fx.set(f === "petals" ? { petals: 10 } : f === "sparks" ? { sparks: 22 } : f === "motes" ? { motes: 26 } : { motes: 8 });
    io.disconnect(); revealAt = 0;
    $$(".txt > *, .tease", p).forEach((n) => io.observe(n));
    holdBack($(".turnBtn", p), 900);
    if (i === LAST) holdBack($("#bAgain"), 5600);
    shownAt = idleT = performance.now();
    progress();
    setTimeout(progress, 900);
    busy = false;
  };
  quiet(500);
  uncue();
  if (old && i !== PAGE){
    busy = true;
    sfx.page();
    old.classList.add("out");
    setTimeout(show, FAST ? 30 : 360);
  } else show();
}
function uncue(){ coachFor = null; coach.classList.remove("on"); }
function next(){ if (!busy && PAGE < LAST) go(PAGE + 1); }

/* the thread across the top takes the dye as she reads */
const t1 = $("#thread .t1"), drop = $("#thread .drop"), thread = $("#thread");
function progress(){
  const max = book.scrollHeight - book.clientHeight;
  const f = max > 4 ? clamp(book.scrollTop / max, 0, 1) : 1;
  const prog = clamp((PAGE + f) / LAST, 0, 1);
  const w = thread.clientWidth;
  t1.style.width = `${prog * w}px`;
  drop.style.left = `${prog * w}px`;
  if (PAGE === LAST && !doneDyed){
    doneDyed = true;
    later(700, () => { const p = ptIn(drop); fx.burst(p.x, p.y, 22, ["#f39ab4", "#f5a33b", "#fff1c9"]); sfx.chime(); });
  }
}
const atBottom = () => book.scrollTop + book.clientHeight >= book.scrollHeight - 10;
book.addEventListener("scroll", () => { lastScroll = idleT = performance.now(); more.classList.remove("on"); progress(); }, { passive: true });
book.addEventListener("touchstart", () => { idleT = performance.now(); more.classList.remove("on"); }, { passive: true });

/* a tap on the words reads on: down the page, and over to the next page once she's at the end.
   If YouTube is still waiting for a tap to start the song, any tap starts it. */
book.addEventListener("click", (e) => {
  if (e.target.closest(TAP) || busy) return;
  if (blocked && ytReady){ play(); return; }
  const t = performance.now();
  if (t - lastScroll < 300) return;
  idleT = t; more.classList.remove("on");
  if (PAGE === LAST) return;
  if (atBottom()){
    if (t - shownAt > 2500) next();
    return;
  }
  book.scrollBy({ top: book.clientHeight * .66, behavior: "smooth" });
});

/* if she pauses with more below and nothing to tap, a gentle nudge */
const more = $("#more");
setInterval(() => {
  if (PAGE < 0 || busy || PAGE === LAST){ more.classList.remove("on"); return; }
  const wait = PAGE <= 1 ? 2800 : 6000;
  const tb = $(".turnBtn", PAGES[PAGE]);
  const near = tb && tb.getBoundingClientRect().top < SR().bottom - 20;
  const show = !atBottom() && !cueTarget() && !near && performance.now() - idleT > wait;
  more.classList.toggle("on", show);
}, 400);
addEventListener("resize", progress);

/* ============================================================ the song: the official upload, through YouTube's own player */
let player = null, ytReady = false, want = false, ytErr = false, playing = false, everPlayed = false;
let blocked = false, adNow = false, blockT = 0;
const bSong = $("#bSong");
window.onYouTubeIframeAPIReady = () => {
  player = new YT.Player("yt", {
    width: 300, height: 200, videoId: SONG,
    playerVars: { playsinline: 1, rel: 0, controls: 1, modestbranding: 1 },
    events: {
      onReady: () => { ytReady = true; if (MUTE) player.mute(); if (want){ want = false; player.playVideo(); watchStart(); } },
      onStateChange: (e) => {
        const S = YT.PlayerState;
        if (e.data === S.PLAYING){
          playing = true; blocked = adNow = false; $("#ytOut").classList.remove("on"); showTv(false); adNote(false);
          if (!everPlayed){ everPlayed = true; toast("♪ Chaap Tilak · Abida Parveen & Rahat Fateh Ali Khan", 3400); }
        }
        else if (e.data === S.PAUSED || e.data === S.CUED) playing = false;
        else if (e.data === S.ENDED){ player.seekTo(0, true); player.playVideo(); }
        bSong.classList.toggle("on", playing);
      },
      onError: (e) => {
        ytErr = true; blocked = adNow = false; clearInterval(blockT);
        playing = false; bSong.classList.remove("on");
        showTv(false); adNote(false);
        $("#ytOut").classList.add("on");
        toast(`YouTube couldn’t play the song here (error ${e.data}).`, 3200);
      },
    },
  });
};
(() => {
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  tag.onerror = () => { ytErr = true; };
  document.head.appendChild(tag);
})();

/* the video never shows on its own. When YouTube runs an ad first, a small note says so and the song
   follows by itself; the player comes forward only if she taps "Show the ad" to skip it. During an ad
   the player reports "unstarted" while its clock runs. If the phone won't start the song from our
   button, the next tap anywhere tries again. */
function showTv(on){
  if (tv.classList.contains("show") === on) return;
  tv.classList.toggle("show", on);
  if (on) quiet(600);
}
function adNote(on){
  const n = $("#adNote");
  if (n.classList.contains("on") === on) return;
  n.classList.toggle("on", on);
  if (on) holdBack($("#bAd"), 800);
}
$("#bAd").addEventListener("click", () => { showTv(true); adNote(false); });
function watchStart(){
  clearInterval(blockT);
  const t0 = performance.now();
  let last = -1;
  blockT = setInterval(() => {
    const age = performance.now() - t0;
    if (ytErr || age > 120000){ clearInterval(blockT); return; }
    if (!ytReady){ if (age > 3500){ $("#ytOut").classList.add("on"); clearInterval(blockT); } return; }
    const S = YT.PlayerState, st = player.getPlayerState(), ct = player.getCurrentTime() || 0;
    if (st === S.PLAYING){ adNow = blocked = false; showTv(false); adNote(false); clearInterval(blockT); return; }
    if (st === S.UNSTARTED && last >= 0 && ct > last + .05){ if (!adNow) adNote(!tv.classList.contains("show")); adNow = true; blocked = false; }
    else if (!adNow && age > 3500 && st !== S.BUFFERING){ blocked = true; if (age > 9000) $("#ytOut").classList.add("on"); }
    last = ct;
  }, 400);
}
function play(){
  if (ytErr){ $("#ytOut").classList.add("on"); toast("YouTube won’t play it here. Use the button at the top.", 2800); return; }
  if (!ytReady){ want = true; watchStart(); return; }
  if (!MUTE){ player.unMute(); player.setVolume(100); }
  player.playVideo();
  watchStart();
}
function pause(){ clearInterval(blockT); blocked = adNow = false; showTv(false); adNote(false); if (ytReady) player.pauseVideo(); }
bSong.addEventListener("click", () => {
  if (playing){ pause(); toast("Song paused", 1400); }
  else { play(); if (!ytErr) toast("♪ Song on", 1400); }
  bSong.classList.toggle("on", !playing && !ytErr);
});

/* ============================================================ start */
(function start(){
  const open = $("#bOpen");
  const m = Q.match(/[?&]at=(\d+)/), at = m ? clamp(+m[1], 0, LAST) : 0;
  let shown = false;
  const cueOpen = () => {
    if (shown || !$("#escape").hidden) return;
    const s = SR(), r = open.getBoundingClientRect(), w = coach.offsetWidth, h = coach.offsetHeight;
    cLbl.textContent = "Tap to begin";
    coach.classList.remove("above"); cHand.textContent = "👆";
    coach.style.transform = `translate(${clamp(r.left + r.width / 2 - s.left - w / 2, 8, s.width - w - 8)}px, ${Math.min(r.bottom - s.top + 2, s.height - h - 6)}px)`;
    coach.classList.add("on");
  };
  const ct = setInterval(cueOpen, 300);
  fx.set({ petals: 8 });
  open.addEventListener("click", () => {
    shown = true; clearInterval(ct); uncue();
    ac(); play(); buzz(15);
    $("#start").classList.add("gone");
    $("#top").classList.add("on");
    setTimeout(() => $("#start").remove(), 1300);
    go(at);
  }, { once: true });
  PAGES.slice(1, 3).forEach(preloadArt);
})();
