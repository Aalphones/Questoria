// Stadt in fester Schrägansicht aus gemalten Bildern (Vorbild Forge of Empires), reines 2D-Canvas.
{
const q = s => document.querySelector(s), N = 36, TW = 64, TH = 32, K = (x, y) => x + ',' + y;
// Name, Größe in Feldern, Bilder je Stufe, Preise je Stufe, Bewohner (+ gibt, - braucht), Freude, Ertrag, Text
const HAUS = window.HAUS = {
 wohnhaus: {n: ['Kleines Haus','Fachwerkhaus','Stadthaus'], g: 2, b: ['haus-1','haus-2','haus-3'], p: [10,30,80], bew: [2,4,8], ertrag: [3,6,12], x: 'Hier wohnen Leute. Sie arbeiten in deinen Werkstätten.', art: 'Wohnen'},
 gartenhaus: {n: ['Gartenhaus'], g: 2, b: ['gartenhaus'], p: [25], bew: [3], freude: 2, ertrag: [4], x: 'Leute mit grünem Daumen. Der Garten freut die Nachbarn.', art: 'Wohnen'},
 kanalhaus: {n: ['Kanalhaus'], g: 2, b: ['kanalhaus'], p: [45], bew: [6], ertrag: [8], x: 'Zwei Familien unter zwei Giebeln.', art: 'Wohnen', idee: 1},
 waschsalon: {n: ['Waschsalon'], g: 2, b: ['waschsalon'], p: [25], bew: [-6], ertrag: [8], x: 'Wäscht graue Wolle zu buntem Garn.', art: 'Werkstatt', laenge: 1},
 baeckerei: {n: ['Bäckerei'], g: 2, b: ['baeckerei'], p: [20], bew: [-5], ertrag: [5], x: 'Im Spiel wirken Nähkästchen zwei Sekunden länger.', art: 'Werkstatt'},
 knopfmacher: {n: ['Knopfmacherei'], g: 2, b: ['knopfmacher'], p: [35], bew: [-8], ertrag: [6], x: 'Im Spiel liegt in jeder Mission ein Knopf mehr.', art: 'Werkstatt'},
 faerberei: {n: ['Färberei'], g: 3, b: ['faerberei'], p: [45], bew: [-10], ertrag: [10], x: 'Im Spiel färbt ein Faden eine Kachel weiter.', art: 'Werkstatt', idee: 1},
 cafe: {n: ['Café'], g: 2, b: ['cafe'], p: [30], freude: 6, x: 'Hier trifft sich die ganze Straße.', art: 'Kultur'},
 uhrturm: {n: ['Uhrturm'], g: 2, b: ['uhrturm'], p: [50], freude: 9, x: 'Man sieht ihn von jedem Dach.', art: 'Kultur'},
 markt: {n: ['Markt'], g: 3, b: ['markt'], p: [40], freude: 8, x: 'Alle Häuser in der Nähe geben mehr Garn.', art: 'Kultur', idee: 1},
 park: {n: ['Park'], g: 2, b: ['park'], p: [15], freude: 4, x: 'Macht die Bewohner froh.', art: 'Schmuck'},
 brunnen: {n: ['Brunnen'], g: 1, b: ['brunnen'], p: [8], freude: 2, x: 'Plätschert Tag und Nacht.', art: 'Schmuck'},
 blumen: {n: ['Blumenbeet'], g: 1, b: ['blumen'], p: [4], freude: 1, x: 'Bunt, ganz ohne Garn.', art: 'Schmuck'},
 baum: {n: ['Baum'], g: 1, b: ['baum'], p: [3], freude: 1, x: 'Macht die Straße schöner.', art: 'Schmuck'},
 atelier: {n: ['Atelier'], g: 3, b: ['atelier'], p: [0], x: 'Hier flickst du Dinge. Jedes gibt Romy eine Kraft.', art: ''},
 theater: {n: ['Ruine des Theaters','Theater'], g: 4, b: ['ruine-theater','theater'], p: [0,5], ruine: 1, freude: 20, x: 'Hier hat ganz Belmira gelacht.', art: ''},
 sternwarte: {n: ['Ruine der Sternwarte','Sternwarte'], g: 3, b: ['ruine-sternwarte','sternwarte'], p: [0,3], ruine: 1, freude: 15, x: ['Der Turm steht noch. Mit Zahnrädern lässt er sich retten.','Im Spiel leuchtet die Laterne drei Sekunden länger.'], art: ''},
 baustelle: {n: ['Baustelle'], g: 2, b: ['baustelle'], p: [0], x: 'Hier wird gebaut.', art: ''}
};
const nass = (x, y) => x >= 26 && x < 30, eigen = (x, y) => x > 4 && x < 26 && y > 4 && y < 26;
const wege = new Set();
for (let i = 0; i < N; i++) for (const r of [5, 10, 15, 20, 25, 30]) { if (r !== 30 && r !== 25) wege.add(K(r, i)); if (r === 30) wege.add(K(30, i)); if (r === 10 || r === 20 || !nass(i, r)) wege.add(K(i, r)); }
for (let i = 0; i < N; i++) wege.add(K(25, i));
for (const k of ['16,20', '17,20', '18,20', '19,20', '20,16', '20,17', '20,18', '20,19']) wege.delete(k);
const stadt = [];
const RAD = '<svg viewBox="0 0 24 24" width="20" height="20" role="img" aria-label="Zahnräder" style="vertical-align:-4px;margin-left:4px"><g fill="#c98a1b" stroke="#6b4308">' + [0, 45, 90, 135].map(w => `<rect x="10" y="1" width="4" height="22" rx="1" transform="rotate(${w} 12 12)"/>`).join('') + '<circle cx="12" cy="12" r="7.5"/></g><circle cx="12" cy="12" r="3" fill="#6b4308"/></svg>';
const setz = (t, x, y, st = 0, voll = 0) => stadt.push({t, x, y, st, voll, g: HAUS[t].g});
[['atelier',11,11],['wohnhaus',6,6,1,1],['wohnhaus',8,6],['gartenhaus',6,8],['wohnhaus',8,8,1],['wohnhaus',11,6,1],['kanalhaus',13,6,0,1],['wohnhaus',11,8,1],['wohnhaus',13,8],['gartenhaus',16,6],['wohnhaus',18,6,1],['wohnhaus',16,8,1,1],['park',18,8],
 ['baeckerei',6,11,0,1],['wohnhaus',8,11,2],['wohnhaus',6,13,1],['park',8,13],['waschsalon',16,11,0,1],['kanalhaus',18,11],['wohnhaus',16,13,1],['cafe',18,13],['park',6,16],['gartenhaus',8,16],['wohnhaus',6,18],['wohnhaus',8,18,1],['kanalhaus',11,16,0,1],['kanalhaus',13,16],['wohnhaus',11,18],['brunnen',13,18],['blumen',14,18],['blumen',13,19],['baum',14,19],
 ['wohnhaus',21,6],['uhrturm',21,11],['blumen',23,11],['blumen',23,12],['baum',24,14],['wohnhaus',6,21],['wohnhaus',8,21,1],['baum',14,11],['blumen',14,12],['baum',14,13],['baum',12,14],['blumen',11,14],['baum',14,14],['baum',23,8],['baum',18,23],['baum',13,23]].forEach(a => setz(...a));
const zufall = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
setz('theater', 31, 11);
function frei2(x, y) { return !stadt.some(h => x >= h.x && x < h.x + h.g && y >= h.y && y < h.y + h.g); }
setz('sternwarte', 21, 21); setz('sternwarte', 1, 11); setz('theater', 11, 1);
for (let x = 1; x < N - 2; x += 5) for (let y = 1; y < N - 2; y += 5) if (!eigen(x, y) && !nass(x, y) && zufall(x, y) > .72 && frei2(x, y)) setz('baum', x, y);
const frei = (x, y, g, ohne) => { for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) if (!eigen(x + i, y + j) || nass(x + i, y + j) || wege.has(K(x + i, y + j))) return false; return !stadt.some(h => h !== ohne && h.x < x + g && h.x + h.g > x && h.y < y + g && h.y + h.g > y); };
const amWeg = (x, y, g) => { for (let i = 0; i < g; i++) if ([[x + i, y - 1], [x + i, y + g], [x - 1, y + i], [x + g, y + i]].some(p => wege.has(K(...p)))) return true; return false; };
const summe = () => { let da = 0, weg = 0, fr = 0; for (const h of stadt) if (eigen(h.x, h.y)) { const v = HAUS[h.t], b2 = v.bew?.[h.st] || 0; if (b2 > 0) da += b2; else weg -= b2; fr += v.ruine && !h.st ? 0 : v.freude || 0; } return {da, frei: da - weg, fr}; };

const bilder = {}, grau = {};
const lad = n => bilder[n] ??= (() => { const i = new Image(); i.src = b('stadt-' + n); return i; })();
const grauBild = n => { const i = lad(n); if (!i.naturalWidth) return i; return grau[n] ??= (() => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.filter = 'grayscale(1) brightness(.72)'; x.drawImage(i, 0, 0); return c; })(); };
let kx = 0, ky = 11.5 * 2 * TH / 2, zoom = 0;

window.ladeStadt = () => {
 const c = q('#welt3d');
 if (!c) return;
 const x = c.getContext('2d'), bauen = S.geh === 'bauen';
 let W, H, dpr, muster = {}, geist = null, lauf = true;
 const gross = () => { dpr = Math.min(2, devicePixelRatio * 1.5); W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; if (!zoom) zoom = Math.max(.62, Math.min(1.25, Math.max(W, H * 1.4) / 1100)); };
 gross(); if (bauen) ky = Math.max(ky, 590);
 Object.values(HAUS).forEach(h => h.b.forEach(lad)); lad('gras'); lad('pflaster');
 const sx = (gx, gy) => (gx - gy) * TW / 2, sy = (gx, gy) => (gx + gy) * TH / 2;
 const feld = (px, py) => { const wx = (px - W / 2) / zoom + kx, wy = (py - H / 2) / zoom + ky; return [Math.floor(wx / TW + wy / TH), Math.floor(wy / TH - wx / TW)]; };
 const eben = () => x.setTransform(...[TW / 2, TH / 2, -TW / 2, TH / 2].map(v => v * zoom * dpr), (W / 2 - kx * zoom) * dpr, (H / 2 - ky * zoom) * dpr);
 const schraeg = () => x.setTransform(zoom * dpr, 0, 0, zoom * dpr, (W / 2 - kx * zoom) * dpr, (H / 2 - ky * zoom) * dpr);
 const RAND = (N + 32) * TW / 2;
 // Boden, Wasser, Straßen und graue Viertel: einmal malen, erst nach einer neuen Straße wieder
 const boden = () => {
  const stand = [...wege].length + '|' + [...wege].slice(-2) + bilder.gras.complete + bilder.pflaster.complete;
  if (window.BODEN?.stand === stand) return window.BODEN.c;
  const c2 = window.BODEN?.c || document.createElement('canvas'), Q = 1; c2.width = RAND * 2 * Q; c2.height = (N + 32) * TH * Q;
  const g = c2.getContext('2d'); g.setTransform(TW / 2 * Q, TH / 2 * Q, -TW / 2 * Q, TH / 2 * Q, RAND * Q, 16 * TH * Q); g.imageSmoothingQuality = 'high';
  const flaeche = (n, farbe, r, f) => { const p = bilder[n].naturalWidth ? g.createPattern(bilder[n], 'repeat') : null; if (p) { p.setTransform(new DOMMatrix().scale(f)); g.fillStyle = p; } else g.fillStyle = farbe; for (const [a, d, w, h] of r) g.fillRect(a, d, w, h); };
  const M = N + 32;
  flaeche('gras', '#7d9b5a', [[-16, -16, M, M]], 1 / 110);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b9b78c'; g.fillRect(-16, -16, M, M); g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#1b6470'; g.fillRect(26, -16, 4, M); g.fillStyle = '#0f4650'; g.fillRect(26, -16, .35, M); g.fillStyle = '#cbb893'; g.fillRect(25.86, -16, .16, M); g.fillRect(29.95, -16, .12, M);
  const w = [...wege].map(k => k.split(',').map(Number));
  g.fillStyle = '#6d5a41'; for (const [a, d] of w) g.fillRect(a - .06, d - .06, 1.12, 1.12);
  flaeche('pflaster', '#cdb48a', w.map(([a, d]) => [a, d, 1.01, 1.01]), 1 / 230);
  g.fillStyle = '#e2d2ae'; for (const d of [10, 20]) for (const o of [-.1, 1]) g.fillRect(25.9, d + o, 4.2, .12);
  g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; const rand = [[-16, -16, M, 21], [-16, 26, M, 26], [-16, 5, 21, 21], [30, 5, 22, 21]]; for (const r of rand) g.fillRect(...r);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#8d959c'; for (const r of rand) g.fillRect(...r);
  g.globalCompositeOperation = 'source-over'; window.BODEN = {c: c2, stand}; return c2;
 };
 const maler = (h, name, tot, al = 1) => {
  const i = tot ? grauBild(name) : lad(name), bw = i.naturalWidth || i.width; if (!bw) return;
  const breit = h.g * TW * (h.t === 'baum' ? 1.15 : 1), hoch = breit * (i.naturalHeight || i.height) / bw, X = sx(h.x + h.g, h.y + h.g), Y = sy(h.x + h.g, h.y + h.g) + (h.t === 'baum' ? -5 : 1);
  x.globalAlpha = al; if (h.g < 3 && (h.x * 7 + h.y * 3) % 4 > 1) { x.save(); x.translate(X, 0); x.scale(-1, 1); x.drawImage(i, -breit / 2, Y - hoch, breit, hoch); x.restore(); } else x.drawImage(i, X - breit / 2, Y - hoch, breit, hoch); x.globalAlpha = 1;
  h.oben = [X, Y - hoch];
 };
 function zeichne(t) {
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#4d5553'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high'; schraeg(); x.drawImage(boden(), -RAND, -16 * TH, RAND * 2, (N + 32) * TH); eben();
  x.strokeStyle = '#7cc3c455'; x.lineWidth = .05; for (let i = 5; i < 26; i += 1.3) if (Math.abs(i % 10 - .5) > 1) { const o = zufall(i, 3) * 2.6 + Math.sin(t / 1500 + i) * .15; x.beginPath(); x.moveTo(26.6 + o, i); x.lineTo(27.2 + o, i + .1); x.stroke(); }
  if (bauen) { x.strokeStyle = '#fff6'; x.lineWidth = .025; x.beginPath(); for (let i = 5; i <= 26; i++) { x.moveTo(i, 5); x.lineTo(i, 26); x.moveTo(5, i); x.lineTo(26, i); } x.stroke(); }
  if (geist) { const ok = passt(); x.fillStyle = ok ? '#5fd35fb0' : '#e2523fb0'; x.fillRect(geist.x, geist.y, geist.g, geist.g); }
  const w2 = S.haus; if (w2 && !bauen && stadt.includes(w2)) { x.fillStyle = '#ffe08a90'; x.fillRect(w2.x, w2.y, w2.g, w2.g); }
  schraeg();
  const mitte = h => h.x + h.y + h.g, alle = [...stadt]; if (geist) alle.push(geist);
  alle.sort((a, d) => mitte(a) - mitte(d));
  for (const h of alle) { const X = (sx(h.x + h.g, h.y + h.g) - kx) * zoom + W / 2, Y = (sy(h.x + h.g, h.y + h.g) - ky) * zoom + H / 2; if (X < -200 || X > W + 200 || Y < -10 || Y > H + 420) continue; const bau = h.bau && t - h.bau < 1600; maler(h, bau && h.g === 2 ? 'baustelle' : HAUS[h.t].b[h.st], !eigen(h.x, h.y), h === geist ? .75 : 1); }
  // Fertiges Garn wartet über dem Haus
  if (!bauen) for (const h of stadt) if (h.voll && h.oben) { const [X, Y] = h.oben, y2 = Y + 6 + Math.sin(t / 400 + h.x) * 3, r = 15 / Math.sqrt(zoom); x.fillStyle = '#f6ead4'; x.strokeStyle = '#14232b'; x.lineWidth = 2; x.beginPath(); x.arc(X, y2, r, 0, 7); x.fill(); x.stroke(); const f = fadenBild; if (f.naturalWidth) x.drawImage(f, X - r * .6, y2 - r * .75, r * 1.2, r * 1.5); }
  if (geist) knopfLage();
 }
 const fadenBild = new Image(); fadenBild.src = b('faden');
 const passt = () => frei(geist.x, geist.y, geist.g) && (HAUS[geist.t].art === 'Schmuck' || amWeg(geist.x, geist.y, geist.g));
 const knopfLage = () => { const e = q('#setzen'); if (!e) return; const ox = (sx(geist.x + geist.g / 2, geist.y + geist.g / 2) - kx) * zoom + W / 2, oy = ((geist.oben?.[1] ?? 0) - ky) * zoom + H / 2; e.style.left = Math.max(80, Math.min(W - 80, ox)) + 'px'; e.style.top = Math.max(70, oy - 34) + 'px'; q('#setzen [data-ja]').disabled = !passt(); };
 const bild = t => { if (!lauf || !c.isConnected) return; zeichne(t); requestAnimationFrame(bild); };
 requestAnimationFrame(bild);

 const sage = t => { const h = q('#bauhinweis'); if (h) { h.textContent = t; h.hidden = !t; } };
 const zahlen = () => { const s = summe(); if (q('#garn')) q('#garn').textContent = S.garn; if (q('#bewohner')) q('#bewohner').textContent = s.frei; if (q('#freude')) q('#freude').textContent = s.fr; };
 const flug = (px, py, t) => { const e = document.createElement('b'); e.className = 'flug'; e.textContent = t; e.style.cssText = `left:${px}px;top:${py}px`; c.parentElement.append(e); setTimeout(() => e.remove(), 900); };
 const finger = new Map(); let los, weit, greif, abst;
 const ortP = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
 const legeWeg = p => { const [a, d] = feld(...p); if (frei(a, d, 1)) wege.add(K(a, d)); };
 c.onpointerdown = e => { try { c.setPointerCapture(e.pointerId); } catch {} const p = ortP(e); finger.set(e.pointerId, p); los = p; weit = finger.size > 1; abst = 0; const [a, d] = feld(...p); greif = geist && a >= geist.x - 1 && a <= geist.x + geist.g && d >= geist.y - 1 && d <= geist.y + geist.g ? [a - geist.x, d - geist.y] : null; };
 c.onpointermove = e => {
  if (!finger.has(e.pointerId)) return;
  const p = ortP(e), v = finger.get(e.pointerId); finger.set(e.pointerId, p);
  if (finger.size === 2) { const [a, d] = [...finger.values()], n = Math.hypot(a[0] - d[0], a[1] - d[1]); if (abst) zoom = Math.max(.45, Math.min(1.9, zoom * n / abst)); abst = n; return; }
  if (!weit && Math.hypot(p[0] - los[0], p[1] - los[1]) < 6) return;
  weit = true;
  if (greif) { const [a, d] = feld(...p); geist.x = a - greif[0]; geist.y = d - greif[1]; return; }
  if (bauen && S.bau === 'weg') return legeWeg(p);
  kx -= (p[0] - v[0]) / zoom; ky -= (p[1] - v[1]) / zoom; kx = Math.max(-420, Math.min(420, kx)); ky = Math.max(300, Math.min(780, ky));
 };
 c.onpointerup = c.onpointercancel = e => {
  finger.delete(e.pointerId); if (weit) return;
  const p = ortP(e), [a, d] = feld(...p);
  if (bauen) {
   if (geist) { geist.x = a - (geist.g >> 1); geist.y = d - (geist.g >> 1); return; }
   if (S.bau === 'weg') { const k = K(a, d); if (wege.has(k) && eigen(a, d)) wege.delete(k); else legeWeg(p); return; }
   return sage('Wähle unten etwas aus.');
  }
  const wx = (p[0] - W / 2) / zoom + kx, wy = (p[1] - H / 2) / zoom + ky;
  const reif = stadt.find(h => h.voll && h.oben && Math.hypot(h.oben[0] - wx, h.oben[1] + 6 - wy) < 26 / zoom);
  const h = reif || stadt.find(o => a >= o.x && a < o.x + o.g && d >= o.y && d < o.y + o.g);
  if (h?.voll) { const n = HAUS[h.t].ertrag[h.st]; h.voll = 0; S.garn += n; zahlen(); flug(p[0], p[1], '+' + n); }
  if (reif) return;
  S.haus = h && eigen(h.x, h.y) ? h : null; zettel(!eigen(a, d) && !nass(a, d), h && HAUS[h.t].ruine);
 };
 c.onwheel = e => { e.preventDefault(); zoom = Math.max(.45, Math.min(1.9, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); };
 function zettel(graues, ruine) {
  const z = q('#stadtzettel'), h = S.haus; if (!z) return;
  if (!h) { z.innerHTML = graues ? `<div class="zettel"><div><h3>${ruine ? 'Ruine im grauen Viertel' : 'Graues Viertel'}</h3><p>Noch leer. Hol die Fadengasse zurück, dann kannst du hier ${ruine ? 'bauen und die Ruine retten' : 'bauen'}.</p></div>${laut()}</div>` : ''; return; }
  const v = HAUS[h.t], mehr = v.n[h.st + 1], preis = v.p[h.st + 1], offen = h.st < 1 || S.ideen.has('stadthaus'), wirk = [v.bew ? (v.bew[h.st] > 0 ? `${v.bew[h.st]} Bewohner` : `braucht ${-v.bew[h.st]} Bewohner`) : '', v.ertrag ? `${v.ertrag[h.st]} Garn je Stunde` : '', v.freude ? `${v.ruine && !h.st ? 'danach ' : ''}+${v.freude} Freude` : ''].filter(Boolean).join(', ');
  z.innerHTML = `<div class="zettel haus"><div><h3>${v.n[h.st]}</h3><p>${Array.isArray(v.x) ? v.x[h.st] : v.x}</p>${wirk ? `<p><b>${wirk}</b></p>` : ''}${v.laenge ? `<div class="dauer">${[['5 Min.', 2], ['1 Std.', 8], ['Nacht', 30]].map(([t, n]) => `<button class="neben" data-dauer="${n}">${t}<small>${n} Garn</small></button>`).join('')}</div>` : ''}${h.t === 'atelier' ? '<button class="neben" data-geh="atelier">Hineingehen</button>' : ''}</div>${laut()}${mehr ? `<button class="stufe" data-ausbau ${offen ? '' : 'data-idee'}><img src="${b('stadt-' + v.b[h.st + 1])}" alt=""><span><small>${v.ruine ? 'Aufbauen' : offen ? 'Ausbauen' : 'Idee fehlt'}</small>${mehr}</span><em>${v.ruine ? `${S.messing} von ${preis}${RAD}` : `${preis}<img src="${b('faden')}" alt="Garn">`}</em></button>` : ''}</div>`;
 }
 zettel();
 window.STADT = {
  weg() { lauf = false; window.STADT = null; }, gross,
  waehle() { geist = null; const t = S.bau; q('#setzen').hidden = true; if (t === 'weg') return sage('Zieh den Weg mit dem Finger.'); sage(''); const g = HAUS[t].g, [a, d] = feld(W / 2, H * .42); let best; for (let x1 = 5; x1 < 26; x1++) for (let y1 = 5; y1 < 26; y1++) if (frei(x1, y1, g) && (HAUS[t].art === 'Schmuck' || amWeg(x1, y1, g))) { const f = Math.hypot(x1 - a, y1 - d); if (!best || f < best[0]) best = [f, x1, y1]; } geist = {t, g, st: 0, x: best ? best[1] : a, y: best ? best[2] : d}; q('#setzen').hidden = false; },
  ja() { const v = HAUS[geist.t]; if (S.garn < v.p[0]) return sage(`Dir fehlen ${v.p[0] - S.garn} Garn. Auf den Dächern liegt welches.`); if (v.bew?.[0] < 0 && summe().frei + v.bew[0] < 0) return sage('Dafür fehlen Bewohner. Bau zuerst ein Haus.'); S.garn -= v.p[0]; stadt.push({t: geist.t, x: geist.x, y: geist.y, g: geist.g, st: 0, voll: 0, bau: performance.now()}); zahlen(); this.waehle(); },
  nein() { geist = null; S.bau = null; q('#setzen').hidden = true; sage(''); document.querySelectorAll('[data-bau]').forEach(e => e.setAttribute('aria-pressed', false)); },
  ausbau(knopf) { const h = S.haus, v = HAUS[h.t], p = v.p[h.st + 1]; if ('idee' in knopf.dataset) return geh('ideen'); if (v.ruine) { if (S.messing < p) return hinweis(`Dir fehlen ${p - S.messing} Zahnräder. In den Gassen liegen welche.`); S.messing -= p; h.st++; h.bau = performance.now(); zahlen(); return zettel(); } if (S.garn < p) return hinweis(`Dir fehlen ${p - S.garn} Garn. Auf den Dächern liegt welches.`); S.garn -= p; h.st++; h.bau = performance.now(); zahlen(); zettel(); },
  dauer(n) { S.haus.voll = 0; hinweis(`Der Waschsalon wäscht jetzt ${n} Garn.`); }, zahlen
 };
 zahlen();
};
}
