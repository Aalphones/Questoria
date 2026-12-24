const b = n => '_oberflaeche-bilder/' + n + '.webp';
const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
const P = {leute:'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.6-4 3-6 6.500-6s5.900 2 6.500 6M16 4.500a3.500 3.500 0 010 6.300M18 14.500c2 .8 3.200 2.600 3.500 5.500',freude:'M12 21a9 9 0 100-18 9 9 0 000 18zM8 14c1 2 2.500 3 4 3s3-1 4-3M9 9v.5M15 9v.5',laut:'M4 10v4h4l5 4V6l-5 4zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11',suche:'M11 17a6 6 0 100-12 6 6 0 000 12zM15.5 15.5L20 20',heim:'M4 12l8-7 8 7M7 10v9h10v-9',menue:'M4 7h16M4 12h16M4 17h16',pause:'M9 5v14M15 5v14',weiter:'M9 5l8 7-8 7z',links:'M15 5l-8 7 8 7z',hoch:'M12 19V6M6 12l6-6 6 6',zurueck:'M19 12H5M11 6l-6 6 6 6',stadt:'M4 20V10l5-4 5 4v10M14 20v-7h6v7M8 20v-4h2v4',karte:'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',bau:'M12 5v14M5 12h14',haken:'M5 13l5 5 9-11',schloss:'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',sammlung:'M7 3h12v16H7zM4 7v14h11',zu:'M6 6l12 12M18 6L6 18',raus:'M10 4H5v16h5M14 8l5 4-5 4M19 12H9'};
const sym = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const S = {geh:'galaxie',welt:'nachtatelier',garn:52,knopf:3,messing:3,tor:0,dialog:0,ding:null,wahl:null,geflickt:null,planet:0,bau:null,art:'Wohnen',haus:null,ideen:new Set(['fachwerk']),vorher:'karte',an:{Ton:1,Musik:1,Vorlesen:0}};
window.S = S;

const menue = (z = 'menue') => `<div class="ecke ol"><button class="rundknopf" data-geh="menue" aria-label="${z === 'pause' ? 'Pause' : 'Menü'}">${sym(z)}</button></div>`;
const laut = () => `<button class="laut" data-laut aria-label="Noch einmal anhören">${sym('laut')}</button>`;
function hinweis(t) { $('.hinweis.kurz')?.remove(); buehne.firstChild.insertAdjacentHTML('beforeend', `<p class="hinweis kurz" role="status">${t}</p>`); setTimeout(() => $('.hinweis.kurz')?.remove(), 2600); }
const vorrat = () => `<div class="ecke or"><div class="vorrat" aria-label="Vorrat"><span><img src="${b('faden')}" alt="Garn"><em id="garn" style="font-style:normal">${S.garn}</em></span><span><img src="${b('knopf')}" alt="Knöpfe">${S.knopf}</span></div></div>`;
const haupt = (t, geh, klein = '') => `<div class="ecke ur"><button class="haupt" data-geh="${geh}"><span>${klein ? `<small>${klein}</small>` : ''}${t}</span>${sym('weiter')}</button></div>`;

const PLANETEN = [['Nachtatelier','nachtatelier','karte-b','Kapitel 1. Als Nächstes: Dächer'],['Signalhafen','signalhafen','signalhafen','2 von 5 Orten gespielt'],['Wolkengarten','signalhafen','wolkengarten','Noch nicht gespielt']];
const ORTE = {
 nachtatelier: [['Opas Werkstatt',21,38,'fertig'],['Waschsalon',55,29,'fertig'],['Theater',85,32,'fertig'],['Dächer',62,53,'naechster'],['Fadengasse',47,74,'zu']],
 signalhafen: [['Hafen',30,60,'fertig'],['Leuchtturm',68,34,'naechster'],['Riff',62,76,'zu']]
};
const DIALOG = [['Jaro','romy','Lieferung für das Dach! Eine Portion Verwirrung?',1],['Romy','romy-sorge','Wie kommst du hier hoch?',0],['Jaro','romy','Ich kenne jede Abkürzung. Diese geht leider nur nach oben.',1]];
// Ideen schalten Häuser und Stufen frei: Schlüssel, Name, Preis in Knöpfen, Bild, braucht
const IDEEN = [['fachwerk','Fachwerkhaus',1,'haus-2',null],['kanalhaus','Kanalhaus',2,'kanalhaus','fachwerk'],['markt','Markt',2,'markt','fachwerk'],['faerberei','Färberei',3,'faerberei','fachwerk'],['stadthaus','Stadthaus',4,'haus-3','markt']];
const ARTEN = ['Wohnen','Werkstatt','Kultur','Schmuck'];
function ideen() {
 return `<div class="ecke ol"><button class="rundknopf" data-geh="bauen" aria-label="Zurück">${sym('zurueck')}</button><h2 style="font-size:26px">Ideen</h2></div>${vorrat()}<div class="karten baum">${IDEEN.map(([k, n, preis, bild, vor]) => { const da = S.ideen.has(k), offen = !vor || S.ideen.has(vor), kap = k === 'theater'; return `<button class="idee" data-ideekauf="${k}" data-stand="${da ? 'da' : offen && !kap ? 'offen' : 'zu'}"><img src="${b('stadt-' + bild)}" alt=""><span>${n}<small>${da ? 'Kannst du bauen' : kap ? 'nach der Fadengasse' : offen ? `<img src="${b('knopf')}" alt="Knöpfe">${preis}` : 'braucht ' + IDEEN.find(x => x[0] === vor)[1]}</small></span></button>`; }).join('')}</div>`;
}
function regal() {
 return `<div class="arten" role="tablist">${ARTEN.map(a => `<button role="tab" aria-selected="${S.art === a}" data-art="${a}">${a}</button>`).join('')}<button data-bau="weg" aria-pressed="${S.bau === 'weg'}">Weg</button><button data-geh="ideen">Ideen</button></div><div class="waren">${Object.entries(HAUS).filter(([, v]) => v.art === S.art).map(([k, v]) => { const zu = v.idee && !S.ideen.has(k); return `<button ${zu ? 'data-geh="ideen"' : `data-bau="${k}"`} class="${zu ? 'zu' : ''}" aria-pressed="${S.bau === k}"><img src="${b('stadt-' + v.b[0])}" alt=""><span>${v.n[0]}<small>${zu ? 'Idee fehlt' : `<img src="${b('faden')}" alt="Garn">${v.p[0]}`}</small></span></button>`; }).join('')}</div>`;
}
const leute = () => `<div class="vorrat leute"><span title="Freie Bewohner">${sym('leute')}<em id="bewohner"></em></span><span title="Freude">${sym('freude')}<em id="freude"></em></span></div>`;

function karte() {
 const o = ORTE[S.welt], n = o.find(x => x[3] === 'naechster'), img = b(S.welt === 'nachtatelier' ? 'karte-b' : 'signalhafen');
 const farbe = o.filter(x => x[3] === 'fertig').map(x => `radial-gradient(circle at ${x[1]}% ${x[2]}%,#000 0 14%,#0000 26%)`).join(',');
 const punkte = o.map(x => `<button class="ort" data-stand="${x[3]}" data-ort="${x[0]}" style="left:${x[1]}%;top:${x[2]}%" aria-label="${x[0]}"><i>${sym({fertig:'haken',naechster:'weiter',zu:'schloss'}[x[3]])}</i></button>`).join('');
 return `<img class="bild grau" src="${img}" alt=""><img class="bild" src="${img}" alt="" style="mask-image:${farbe}">${punkte}${menue()}${vorrat()}<div class="ecke ul"><button class="neben" data-geh="stadt">${sym('stadt')}Stadt</button></div>${haupt(n[0], 'dialog', 'Weiter')}`;
}
function galaxie() {
 const p = PLANETEN[S.planet];
 return `<canvas id="galaxie" aria-label="Galaxiekarte"></canvas>${menue()}<div class="ecke or"><button class="rundknopf" id="heimat" data-heimat aria-label="Zur Heimatwelt" hidden>${sym('heim')}</button><button class="rundknopf" data-suche aria-label="Welt suchen">${sym('suche')}</button></div>${S.suche ? `<div class="suchblatt"><label>Welt suchen<input type="search" placeholder="Titel"></label><div>${['Alle','Meine','Geteilt','Community'].map((t, i) => `<button class="neben" aria-pressed="${!i}">${t}</button>`).join('')}</div></div>` : ''}<div class="unterzeile"><h2>${p[0]}</h2><p>${p[3]}</p></div>${haupt(S.planet === 2 ? 'Spielen' : 'Weiterspielen', 'karte')}`;
}
function dialog() {
 const d = DIALOG[S.dialog];
 return `<img class="bild" src="${b('himmel')}" alt=""><img class="figur" src="${b(d[1])}" alt="Romy" style="left:4cqw"><img class="figur r" src="${b('jaro')}" alt="Jaro" style="right:3cqw;scale:-1 1"><button class="tippen" data-dialog aria-label="Weiter"></button><div class="blase ${d[3] ? 'r' : 'l'}" style="top:22cqh;${d[3] ? 'right:calc(3cqw + 54cqh)' : 'left:calc(4cqw + 40cqh)'}" aria-live="polite"><b>${d[0]}</b>${d[2]}${laut()}</div>${menue('pause')}`;
}
function klettern() {
 const auf = S.tor === 1;
 return `<img class="bild" src="${b('himmel')}" alt=""><img class="haus" src="${b('haus2')}" alt="" style="left:-1cqw;height:58cqh"><img class="haus" src="${b('haus5')}" alt="" style="left:21cqw;height:50cqh"><img class="haus" src="${b('reihe')}" alt="" style="left:43cqw;height:46cqh"><img class="haus" src="${b('haus3')}" alt="" style="right:-2cqw;height:66cqh">
 <img class="frei" src="${b('romy-springt')}" alt="Romy springt" style="left:${auf ? 57 : 30}cqw;bottom:46cqh;height:min(30cqh,32cqw)">${auf ? '' : [38,41.5,45].map(x => `<img class="frei" src="${b('faden')}" alt="" style="left:${x}cqw;bottom:64cqh;height:min(8cqh,7cqw)">`).join('')}
 <div class="frage"><img src="${b('zwirn')}" alt="Zwirn"><span aria-live="polite">${auf ? 'Genau! Das Tor ist offen.' : 'Welche Zahl kommt nach 6?'}</span>${laut()}</div>
 <button class="schild" data-schild="0" style="left:48cqw;bottom:47cqh" ${auf ? 'hidden' : ''}>5</button><button class="schild" data-schild="1" ${auf ? 'data-ok="1"' : ''} style="left:70cqw;bottom:47cqh">7</button>
 ${menue('pause')}${vorrat()}<div class="ecke ul"><button class="rundknopf steuer" aria-label="Nach links">${sym('links')}</button><button class="rundknopf steuer" aria-label="Nach rechts">${sym('weiter')}</button></div>
 ${auf ? haupt('Weiter', 'aufgabe') : `<div class="ecke ur"><button class="rundknopf sprung" aria-label="Springen">${sym('hoch')}</button></div>`}`;
}
function aufgabe() {
 const ok = S.ding === 'schirm';
 const dinge = [['laterne','Laterne',22],['schirm','Schirm',50],['kiste','Kiste',78]].map(([d, n, x]) => `<button class="ding ${S.ding === d && !ok ? 'nein' : ''} ${ok && d !== 'schirm' ? 'matt' : ''}" data-ding="${d}" aria-pressed="${ok && d === 'schirm'}" aria-label="${n}" style="left:${x}%"><img src="${b(d)}" alt=""></button>`).join('');
 return `<img class="bild" src="${b('raum')}" alt=""><div class="frage"><img src="${b('zwirn')}" alt="Zwirn"><span aria-live="polite">${ok ? 'Der Schirm! Damit gleiten wir.' : S.ding ? 'Hm. Probier ein anderes.' : 'Womit kann Romy im Wind gleiten?'}</span>${laut()}</div>${dinge}${menue('pause')}${ok ? haupt('Weiter', 'ergebnis') : ''}`;
}
function atelier() {
 const g = S.geflickt, w = S.wahl;
 const text = g ? [g === 'schirm' ? 'Romy kann gleiten' : 'Romy sieht im Dunkeln', 'Die Tür führt direkt hin.'] : w ? (w === 'schirm' ? ['Schirm', 'Trägt dich durch den Wind am Turm.'] : ['Laterne', 'Leuchtet den dunklen Hof aus.']) : ['Such dir eins aus', 'Das andere kommt später dran.'];
 const dinge = [['schirm',36,'Schirm'],['laterne',66,'Laterne']].map(([d, x, n]) => `<button class="ding ${g && g !== d ? 'matt' : ''}" data-flick="${d}" aria-pressed="${w === d || g === d}" aria-label="${n}" style="left:${x}%"><img src="${b(d)}" alt=""></button>`).join('');
 const knopf = g ? haupt(g === 'schirm' ? 'Zum Turm' : 'Zum Hof', 'klettern') : w ? `<div class="ecke ur"><button class="haupt" data-nah><span><small>40 Garn</small>Flicken</span><img src="${b('faden')}" alt="" height="30"></button></div>` : '';
 return `<img class="bild" src="${b('raum')}" alt="">${dinge}${menue('pause')}${vorrat()}<div class="zettel" aria-live="polite"><div><h3>${text[0]}</h3><p>${text[1]}</p></div>${laut()}</div>${knopf}`;
}

// Name, Aufgabe des Bildschirms, Inhalt, neutraler Rahmen statt Weltkleid
const SCHIRME = {
 anmeldung: ['Anmeldung','Sich mit Name und Passwort anmelden.', () => `<div class="formular sterne"><form onsubmit="return false"><h2>Questoria</h2><label>Name oder E-Mail<input type="text" value="romy"></label><label>Passwort<input type="password" value="beispiel"></label><button class="haupt" data-geh="galaxie">Anmelden</button><p style="color:var(--leise)">Passwort vergessen? Frag den Admin.</p></form></div>`, 1],
 galaxie: ['Galaxie','Mit einem Tipp weiterspielen. Ziehen und zoomen erkundet die endlose Karte wie bisher.', galaxie, 1],
 start: ['Erster Besuch','Einmal wählen, wie schwer die Aufgaben sind.', () => `<img class="bild" src="${b('himmel')}" alt=""><div class="schleier"></div><div class="mitte" style="padding-bottom:16px"><h2>Wie möchtest du spielen?</h2><div class="wahl"><button class="neben" data-geh="dialog">Lehrling<small>Kurze Texte, alles wird vorgelesen</small></button><button class="neben" data-geh="dialog">Meister<small>Mehr zu lesen, größere Zahlen</small></button></div></div>`],
 karte: ['Karte','Direkt in die nächste Mission. Jeder andere Ort ist einen Tipp entfernt.', karte],
 dialog: ['Dialog','Zuhören und mit einem Tipp irgendwo weiter.', dialog],
 klettern: ['Klettern mit Fragentor','Laufen, springen, Garn sammeln. Am Tor auf die richtige Antwort springen (hier: antippen).', klettern],
 aufgabe: ['Aufgabe in der Szene','Das Ding antippen, das passt. Kein Formular vor dem Bild.', aufgabe],
 ergebnis: ['Geschafft','Sehen, was man mitbringt, und sofort etwas damit tun.', () => `<img class="bild" src="${b('hof')}" alt=""><div class="schleier"></div><div class="mitte"><h2>Die Dächer sind wieder bunt!</h2><div class="beute"><span><img src="${b('faden')}" alt="">+45 Garn</span><span><img src="${b('knopf')}" alt="">+2 Knöpfe</span></div><p style="font-size:19px">Jetzt reicht das Garn für den Schirm. ${laut()}</p></div><div class="ecke ul"><button class="neben" data-geh="karte">${sym('karte')}Karte</button></div>${haupt('Ins Atelier', 'atelier')}`],
 atelier: ['Atelier','Ein kaputtes Ding flicken und mit der neuen Kraft direkt los.', atelier],
 stadt: ['Stadt','Garn einsammeln, sehen, was gewachsen ist, Häuser ausbauen.', () => `<canvas id="welt3d" aria-label="Deine Stadt"></canvas><div class="ecke ol"><button class="rundknopf" data-geh="menue" aria-label="Menü">${sym('menue')}</button>${leute()}</div>${vorrat()}<div id="stadtzettel" aria-live="polite"></div><div class="ecke ur"><button class="neben" data-geh="karte">${sym('karte')}Karte</button><button class="haupt" data-geh="bauen">Bauen ${sym('bau')}</button></div>`],
 bauen: ['Bauen','Unten ein Haus wählen, auf den Platz schieben, Haken antippen. Wege zieht man mit dem Finger.', () => `<canvas id="welt3d" aria-label="Deine Stadt"></canvas><div class="ecke ol"><button class="rundknopf" data-geh="stadt" aria-label="Fertig">${sym('zurueck')}</button>${leute()}</div>${vorrat()}<div id="setzen" hidden><button data-ja aria-label="Hier bauen">${sym('haken')}</button><button data-nein aria-label="Doch nicht">${sym('zu')}</button></div><p class="hinweis" id="bauhinweis" role="status" hidden></p><div class="regal">${regal()}</div>`],
 ideen: ['Ideen','Mit Knöpfen aus den Missionen neue Häuser und Stufen freischalten.', ideen],
 sammlung: ['Sammlung','Karten durchwischen: quer nach links und rechts, hochkant nach oben und unten.', () => `<div class="ecke ol"><button class="rundknopf" data-geh="menue" aria-label="Zurück">${sym('zurueck')}</button><h2 style="font-size:26px">Sammlung</h2></div><div class="karten">${[['romy','Romy'],['tilda','Tilda'],['elian','Elian'],['jaro','Jaro'],['august','Opa August'],['zwirn','Zwirn']].map(x => `<button class="sammel"><img src="${b(x[0])}" alt=""><span>${x[1]}</span></button>`).join('')}<div class="sammel leer">Fadengasse</div></div>`],
 menue: ['Menü','Überall gleich: vier Wege, drei Schalter. Alles Seltene steht hier.', () => `<div class="menue"><div class="ecke ol"><button class="rundknopf" data-geh="${S.vorher}" aria-label="Schließen">${sym('zu')}</button></div><div class="wege"><button class="neben" data-geh="karte">${sym('karte')}Karte</button><button class="neben" data-geh="stadt">${sym('stadt')}Stadt</button><button class="neben" data-geh="sammlung">${sym('sammlung')}Sammlung</button><button class="neben" data-geh="galaxie">${sym('raus')}Andere Welt</button></div><div class="schalter">${Object.entries(S.an).map(([k, v]) => `<button role="switch" aria-checked="${!!v}" data-an="${k}">${k}</button>`).join('')}<button data-geh="profil">Mein Profil${sym('weiter')}</button></div></div>`],
 profil: ['Mein Profil','Name, E-Mail und Passwort ändern. Neutraler Rahmen statt Weltfarben.', () => `<div class="ecke ol"><button class="rundknopf" data-geh="galaxie" aria-label="Zurück">${sym('zurueck')}</button></div><div class="formular"><form onsubmit="return false"><h2 style="font-size:28px">Mein Profil</h2><label>Anzeigename<input type="text" value="Romy"></label><label>E-Mail (freiwillig)<input type="email"></label><button class="neben" style="justify-content:center">Passwort ändern</button><button class="haupt" data-geh="galaxie">Speichern</button></form></div>`, 1]
};

const buehne = $('#buehne');
function zeig() {
 const s = SCHIRME[S.geh];
 window.STADT?.weg();
 buehne.dataset.welt = s[3] ? '' : S.welt;
 buehne.innerHTML = `<section class="schirm">${s[2]()}</section>`;
 $('#aufgabe').textContent = s[1];
 $('#wSchirm').value = S.geh;
 try { history.replaceState(0, '', '#' + S.geh); } catch {}
 if ($('#welt3d')) window.ladeStadt();
 if ($('#galaxie')) window.ladeGalaxie();
 if ($('.karten')) wischen($('.karten'));
}
function wischen(k) {
 // Mit der Maus ziehen wie mit dem Finger; Finger wischt der Browser selbst
 let a = null; k.ondragstart = e => e.preventDefault();
 k.onpointerdown = e => { if (e.pointerType === 'mouse') { a = [e.clientX, e.clientY, k.scrollLeft, k.scrollTop]; k.style.scrollSnapType = 'none'; k.setPointerCapture(e.pointerId); } };
 k.onpointermove = e => { if (a) { k.scrollLeft = a[2] - (e.clientX - a[0]); k.scrollTop = a[3] - (e.clientY - a[1]); } };
 k.onpointerup = k.onpointercancel = () => { a = null; k.style.scrollSnapType = ''; };
 k.onwheel = e => { if (k.scrollWidth > k.clientWidth) { e.preventDefault(); k.scrollLeft += e.deltaY; } };
}
window.waehleWelt = i => { if (i === S.planet) return geh('karte'); S.planet = i; S.welt = PLANETEN[i][1]; $('#wWelt').value = S.welt; const p = PLANETEN[i], u = $('.unterzeile'); u.firstChild.textContent = p[0]; u.lastChild.textContent = p[3]; window.GALAXIE.flieg(i); };
function geh(z) {
 if (z === 'menue' && !['sammlung','menue'].includes(S.geh)) S.vorher = S.geh;
 if (z === 'klettern') S.tor = 0;
 if (z === 'aufgabe') S.ding = null;
 if (z === 'dialog') S.dialog = 0;
 if (z === 'atelier') S.wahl = S.geflickt = null;
 if (z === 'ergebnis') { S.garn += 45; S.knopf += 2; }
 if (z !== 'bauen') S.bau = null;
 if (z !== 'stadt') S.haus = null;
 S.geh = z;
 zeig();
}
buehne.addEventListener('click', e => {
 const t = e.target.closest('button');
 if (!t) return;
 const d = t.dataset;
 if (d.geh) return geh(d.geh);
 if ('laut' in d) {
  const text = [...t.parentElement.childNodes].filter(n => n !== t && n.tagName !== 'B').map(n => n.textContent).join(' ');
  t.classList.add('spricht'); const aus = () => t.classList.remove('spricht'); setTimeout(aus, 2600);
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.speak(u); } catch {}
  return;
 }
 if ('heimat' in d) return S.planet ? window.waehleWelt(0) : window.GALAXIE.flieg(0);
 if ('suche' in d) { S.suche = !S.suche; return zeig(); }
 if ('dialog' in d) return ++S.dialog >= DIALOG.length ? geh('klettern') : zeig();
 if (d.schild === '1') { S.tor = 1; return zeig(); }
 if (d.schild === '0') { delete d.ok; requestAnimationFrame(() => d.ok = '0'); return; }
 if (d.ding) { S.ding = d.ding; return zeig(); }
 if (d.flick) { if (!S.geflickt) { S.wahl = d.flick; zeig(); } return; }
 if ('nah' in d) { S.garn = Math.max(0, S.garn - 40); S.geflickt = S.wahl; return zeig(); }
 if (d.ort) {
  if (d.stand !== 'zu') return geh('dialog');
  return hinweis('Dieser Ort öffnet sich nach dem leuchtenden.');
 }
 if (d.an) { S.an[d.an] ^= 1; return zeig(); }
 if (d.art) { S.art = d.art; S.bau = null; window.STADT?.nein(); $('.regal').innerHTML = regal(); return; }
 if (d.bau) { S.bau = d.bau; $$('[data-bau]').forEach(x => x.setAttribute('aria-pressed', x === t)); return window.STADT?.waehle(); }
 if ('ja' in d) return window.STADT.ja();
 if ('nein' in d) return window.STADT.nein();
 if ('ausbau' in d) return window.STADT.ausbau(t);
 if (d.dauer) return window.STADT.dauer(d.dauer);
 if (d.ideekauf) {
  const i = IDEEN.find(x => x[0] === d.ideekauf);
  if (d.stand === 'da') return geh('bauen');
  if (d.stand === 'zu') return hinweis(i[0] === 'theater' ? 'Hol zuerst die Fadengasse zurück.' : 'Dafür fehlt noch die Idee davor.');
  if (S.knopf < i[2]) return hinweis(`Dir fehlen ${i[2] - S.knopf} Knöpfe. In jeder Mission liegen welche.`);
  S.knopf -= i[2]; S.ideen.add(i[0]); return zeig();
 }
});

function mass() {
 const [w, h] = $('#wGeraet').value.split('x').map(Number), t = $('.tisch').getBoundingClientRect(), k = Math.min((t.width - 24) / w, (t.height - 24) / h, 1.6);
 Object.assign(buehne.style, {width: w + 'px', height: h + 'px', transform: `scale(${k})`});
 window.STADT?.gross();
}
$('#wSchirm').innerHTML = Object.entries(SCHIRME).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
$('#wSchirm').onchange = e => geh(e.target.value);
$('#wWelt').onchange = e => { S.welt = e.target.value; zeig(); };
$('#wGeraet').onchange = mass;
addEventListener('resize', mass);
addEventListener('DOMContentLoaded', () => {
 const q = new URLSearchParams(location.search), z = q.get('schirm') || location.hash.slice(1);
 if (q.get('geraet')) $('#wGeraet').value = q.get('geraet');
 if (q.get('welt')) $('#wWelt').value = S.welt = q.get('welt');
 if (SCHIRME[z]) S.geh = z;
 mass();
 zeig();
});
