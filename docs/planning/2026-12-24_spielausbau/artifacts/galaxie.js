// Die bestehende endlose Galaxiekarte (ADR-025): gleiche Verteilung, gleiche Gesten, dunkle Farben.
window.ladeGalaxie = () => {
 const cv = document.querySelector('#galaxie');
 if (!cv) return;
 const C = 900, x = cv.getContext('2d'), ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
 const WELT = PLANETEN.map((p, i) => { const w = i * 2.39996 + 3.6, r = 900 * Math.sqrt(i), bild = new Image(); bild.src = b(p[2]); return {name: p[0], x: Math.cos(w) * r, y: Math.sin(w) * r, r: i === S.planet ? 220 : 150, i, bild}; });
 const k = Math.min(2, (window.devicePixelRatio || 1) * 1.5), W = cv.clientWidth, H = cv.clientHeight;
 cv.width = W * k; cv.height = H * k;
 let s = Math.min(.62, Math.max(H, W) / 1600), cx = WELT[S.planet].x, cy = WELT[S.planet].y + 40, vx = 0, vy = 0, flug = null;
 const h = (a, d, e) => { let n = Math.imul(a | 0, 374761393) ^ Math.imul(d | 0, 668265263) ^ Math.imul(e | 0, 2147483647); n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
 const SIL = ['ka','lu','mi','ro','ta','ne','vo','shi','mar','el','ba','zu','dra','fi','or','an','ki','pu','sel','tho'];
 const zelle = (a, d) => {
  const o = {n: {x: (a + h(a, d, 12)) * C, y: (d + h(a, d, 13)) * C, r: 260 + h(a, d, 14) * 320, f: [28,190,220,265,300][Math.floor(h(a, d, 11) * 5)]}};
  if (h(a, d, 1) < .6) {
   const p = {x: (a + .15 + .7 * h(a, d, 2)) * C, y: (d + .15 + .7 * h(a, d, 3)) * C, r: 32 + h(a, d, 4) * 46, f: Math.floor(h(a, d, 5) * 360), ring: h(a, d, 6) > .72};
   p.fern = Math.min(...WELT.map(w => Math.hypot(w.x - p.x, w.y - p.y)));
   let n = ''; for (let i = 0; i < 3; i++) n += SIL[Math.floor(h(a, d, 20 + i) * 20)];
   p.name = n[0].toUpperCase() + n.slice(1);
   if (p.fern > 650) o.p = p;
  }
  return o;
 };
 const X = a => (a - cx) * s + W / 2, Y = a => (a - cy) * s + H / 2;
 const kreis = (a, d, r) => { x.beginPath(); x.arc(a, d, r, 0, 7); };
 const kugel = (a, d, r, f, sat, hell) => { const g = x.createRadialGradient(a - r * .35, d - r * .35, r * .1, a, d, r); g.addColorStop(0, `hsl(${f} ${sat}% ${hell + 16}%)`); g.addColorStop(1, `hsl(${f} ${sat}% ${hell - 16}%)`); x.fillStyle = g; kreis(a, d, r); x.fill(); };
 const schild = (t, a, d, fett) => { x.font = `${fett ? 700 : 500} ${fett ? 17 : 13}px Figtree`; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(t).width + 20, hh = fett ? 28 : 22; x.fillStyle = fett ? '#eef3f6' : '#18212ad9'; x.beginPath(); x.roundRect(a - w / 2, d, w, hh, 8); x.fill(); x.fillStyle = fett ? '#0c1116' : '#aebbc6'; x.fillText(t, a, d + hh / 2 + 1); };
 let treffer = [];
 const sterne = (f, z, al, gr) => { const lx = cx * f, ly = cy * f, a0 = Math.floor((lx - W / 2 / s) / z), a1 = Math.floor((lx + W / 2 / s) / z), d0 = Math.floor((ly - H / 2 / s) / z), d1 = Math.floor((ly + H / 2 / s) / z); for (let a = a0; a <= a1; a++) for (let d = d0; d <= d1; d++) { x.fillStyle = `rgba(230,240,255,${al * (.3 + h(a, d, 50) * .7)})`; kreis(((a + h(a, d, 30)) * z - lx) * s + W / 2, ((d + h(a, d, 40)) * z - ly) * s + H / 2, gr * (.5 + h(a, d, 60))); x.fill(); } };
 function zeichne(t) {
  x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = '#0c1116'; x.fillRect(0, 0, W, H);
  const z = [], a0 = Math.floor((cx - W / 2 / s) / C) - 1, a1 = Math.floor((cx + W / 2 / s) / C) + 1, d0 = Math.floor((cy - H / 2 / s) / C) - 1, d1 = Math.floor((cy + H / 2 / s) / C) + 1;
  for (let a = a0; a <= a1; a++) for (let d = d0; d <= d1; d++) z.push(zelle(a, d));
  for (const {n} of z) { const r = n.r * s * 1.5, g = x.createRadialGradient(X(n.x), Y(n.y), 0, X(n.x), Y(n.y), r); g.addColorStop(0, `hsl(${n.f} 55% 45% / .16)`); g.addColorStop(1, `hsl(${n.f} 55% 45% / 0)`); x.fillStyle = g; x.fillRect(X(n.x) - r, Y(n.y) - r, r * 2, r * 2); }
  sterne(.3, 90, .5, .9); sterne(.6, 80, .7, 1.1); sterne(1, 110, .9, 1.4);
  x.setLineDash([2, 10]); x.strokeStyle = '#f2b63288'; x.lineWidth = 2.5; x.lineCap = 'round';
  WELT.forEach((w, i) => { if (!i) return; x.beginPath(); x.moveTo(X(WELT[i - 1].x), Y(WELT[i - 1].y)); x.lineTo(X(w.x), Y(w.y)); x.stroke(); });
  x.setLineDash([]); treffer = [];
  for (const {p} of z) if (p) {
   const a = X(p.x), d = Y(p.y), r = Math.max(p.r * s, 4);
   if (p.fern < 2300) { kugel(a, d, r, p.f, 24, 38); if (p.ring) { x.strokeStyle = '#8fa0ad88'; x.lineWidth = r * .1; x.beginPath(); x.ellipse(a, d, r * 1.7, r * .45, -.3, 0, 7); x.stroke(); } x.setLineDash([6, 5]); x.strokeStyle = '#7d8e9b'; x.lineWidth = 1.5; kreis(a, d, r * 1.4 + 4); x.stroke(); x.setLineDash([]); if (s > .45) schild(p.name, a, d + r * 1.4 + 10); treffer.push({a, d, r: Math.max(24, r * 1.4), p}); }
   else { x.globalAlpha = Math.max(.3, 1 - p.fern / 11000); x.fillStyle = '#2b3742'; kreis(a, d, r * .62); x.fill(); x.fillStyle = '#aebbc6'; x.font = `800 ${r * .7}px Figtree`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', a, d + 1); x.globalAlpha = 1; }
  }
  for (const w of WELT) {
   const a = X(w.x), d = Y(w.y), r = Math.max(w.r * s, 14), da = w.i === S.planet, puls = ruhig ? .5 : (Math.sin(t / 700) + 1) / 2;
   if (a < -r * 2 || a > W + r * 2 || d < -r * 2 || d > H + r * 2) continue;
   if (da) { x.strokeStyle = `rgba(242,182,50,${.95 - puls * .5})`; x.lineWidth = 4; kreis(a, d, r + 8 + puls * 7); x.stroke(); }
   x.save(); kreis(a, d, r); x.clip();
   if (w.bild.naturalWidth) { const f = Math.max(2 * r / w.bild.naturalWidth, 2 * r / w.bild.naturalHeight), bw = w.bild.naturalWidth * f, bh = w.bild.naturalHeight * f; x.drawImage(w.bild, a - bw / 2, d - bh / 2, bw, bh); }
   const g = x.createRadialGradient(a - r * .3, d - r * .35, r * .1, a, d, r); g.addColorStop(0, '#ffffff30'); g.addColorStop(.45, '#0000'); g.addColorStop(1, '#040810e0'); x.fillStyle = g; x.fillRect(a - r, d - r, 2 * r, 2 * r); x.restore();
   if (!da) schild(w.name, a, d + r + 12, 1);
   treffer.push({a, d, r: Math.max(26, r), w});
  }
 }
 const flieg = (a, d, z = s) => { vx = vy = 0; flug = {t: performance.now(), a: cx, d: cy, z: s, a1: a, d1: d, z1: z}; };
 function bild(t) {
  if (!cv.isConnected) return;
  if (flug) { const u = Math.min(1, (t - flug.t) / (ruhig ? 1 : 700)), e = 1 - (1 - u) ** 3; cx = flug.a + (flug.a1 - flug.a) * e; cy = flug.d + (flug.d1 - flug.d) * e; s = flug.z + (flug.z1 - flug.z) * e; if (u >= 1) flug = null; }
  else if (Math.abs(vx) + Math.abs(vy) > .02) { cx -= vx * 16 / s; cy -= vy * 16 / s; vx *= .94; vy *= .94; }
  zeichne(t);
  const heim = document.querySelector('#heimat'), w = WELT[0], fern = X(w.x) < 0 || X(w.x) > W || Y(w.y) < 0 || Y(w.y) > H;
  if (heim) heim.hidden = !fern;
  requestAnimationFrame(bild);
 }
 const finger = new Map(); let los, weit, letzte = 0, abstand = 0;
 const stelle = e => { const r = cv.getBoundingClientRect(); return {x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height}; };
 cv.onpointerdown = e => { try { cv.setPointerCapture(e.pointerId); } catch {} finger.set(e.pointerId, stelle(e)); los = stelle(e); weit = finger.size > 1; abstand = 0; vx = vy = 0; flug = null; };
 cv.onpointermove = e => {
  if (!finger.has(e.pointerId)) return;
  const p = stelle(e), v = finger.get(e.pointerId); finger.set(e.pointerId, p);
  if (finger.size === 2) { const [a, d] = [...finger.values()], n = Math.hypot(a.x - d.x, a.y - d.y); if (abstand) s = Math.max(.3, Math.min(2.2, s * n / abstand)); abstand = n; return; }
  if (!weit && Math.hypot(p.x - los.x, p.y - los.y) < 6) return;
  weit = true; const t = performance.now(), dt = Math.max(1, t - letzte); letzte = t;
  cx -= (p.x - v.x) / s; cy -= (p.y - v.y) / s; vx = vx * .5 + (p.x - v.x) / dt * .5; vy = vy * .5 + (p.y - v.y) / dt * .5;
 };
 cv.onpointerup = cv.onpointercancel = e => {
  const p = stelle(e); finger.delete(e.pointerId);
  if (weit) { if (performance.now() - letzte > 90) vx = vy = 0; return; }
  const z = treffer.findLast(o => Math.hypot(o.a - p.x, o.d - p.y) < o.r);
  if (z?.p) return hinweis(`${z.p.name} ist noch verschlossen.`);
  if (z?.w) window.waehleWelt(z.w.i);
 };
 cv.onwheel = e => { e.preventDefault(); s = Math.max(.3, Math.min(2.2, s * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); };
 window.GALAXIE = {flieg: i => flieg(WELT[i].x, WELT[i].y + 40)};
 requestAnimationFrame(bild);
};
